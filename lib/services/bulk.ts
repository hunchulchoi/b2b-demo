import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { products, accounts, specialPrices, priceChangeLogs } from "@/db/schema";
import { enqueueOutbox } from "@/lib/outbox";
import { invalidatePrice, invalidateProductPrices } from "@/lib/pricing";

export class BulkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BulkError";
  }
}

function parseCsvRows(csv: string): string[][] {
  return csv
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split(",").map((c) => c.trim()));
}

// ── 상품 대량 업로드 ──────────────────────────────────────────────────────────

export interface ProductRow {
  sku: string;
  name: string;
  basePrice: number;
  moq: number;
  orderMultiple: number;
  stockQty: number;
  status: "ACTIVE" | "INACTIVE" | "DISCONTINUED";
}

export function parseProductCsv(csv: string): {
  rows: ProductRow[];
  errors: { row: number; reason: string }[];
} {
  const lines = parseCsvRows(csv);
  const header = lines[0];
  const rows: ProductRow[] = [];
  const errors: { row: number; reason: string }[] = [];

  const col = (h: string[]) => (r: string[], name: string) => r[h.indexOf(name)];

  for (let i = 1; i < lines.length; i++) {
    const c = lines[i];
    const get = col(header);
    const sku = get(c, "sku");
    const name = get(c, "name");
    const rawPrice = get(c, "base_price");
    const basePrice = rawPrice === "" || rawPrice === undefined ? NaN : Number(rawPrice);
    const moq = Number(get(c, "moq") || "1");
    const orderMultiple = Number(get(c, "order_multiple") || "1");
    const stockQty = Number(get(c, "stock_qty") || "0");
    const status = (get(c, "status") || "ACTIVE") as ProductRow["status"];

    if (!sku || !name) errors.push({ row: i + 1, reason: "sku/name 누락" });
    else if (!Number.isInteger(basePrice) || basePrice < 0)
      errors.push({ row: i + 1, reason: "base_price 오류" });
    else if (!Number.isInteger(moq) || moq < 1)
      errors.push({ row: i + 1, reason: "moq 오류" });
    else if (!Number.isInteger(orderMultiple) || orderMultiple < 1)
      errors.push({ row: i + 1, reason: "order_multiple 오류" });
    else if (!["ACTIVE", "INACTIVE", "DISCONTINUED"].includes(status))
      errors.push({ row: i + 1, reason: "status 오류" });
    else rows.push({ sku, name, basePrice, moq, orderMultiple, stockQty, status });
  }
  return { rows, errors };
}

/** SKU 기준 upsert — 존재하면 갱신, 없으면 신규. 갱신 시 검색 outbox 이벤트 적재 */
export async function bulkUpsertProducts(
  db: Db,
  adminId: string,
  rows: ProductRow[],
  categoryId?: string | null,
) {
  let upserted = 0;
  await db.transaction(async (tx) => {
    for (const r of rows) {
      const existing = await tx.query.products.findFirst({
        where: eq(products.sku, r.sku),
      });
      if (existing) {
        if (existing.basePrice !== r.basePrice) {
          await tx.insert(priceChangeLogs).values({
            scope: "BASE",
            productId: existing.id,
            beforePrice: existing.basePrice,
            afterPrice: r.basePrice,
            changedBy: adminId,
            reason: "대량 업로드",
          });
        }
        await tx
          .update(products)
          .set({
            name: r.name,
            basePrice: r.basePrice,
            moq: r.moq,
            orderMultiple: r.orderMultiple,
            stockQty: r.stockQty,
            status: r.status,
            updatedAt: new Date(),
          })
          .where(eq(products.id, existing.id));
        await enqueueOutbox(tx, {
          aggregateType: "PRODUCT",
          aggregateId: existing.id,
          eventType: "UPSERT",
          payload: { sku: r.sku, name: r.name },
        });
        invalidateProductPrices(existing.id); // RULE-P8: 단가 변경 후 캐시 무효화
      } else {
        const [p] = await tx
          .insert(products)
          .values({ ...r, categoryId: categoryId ?? null })
          .returning();
        await enqueueOutbox(tx, {
          aggregateType: "PRODUCT",
          aggregateId: p.id,
          eventType: "UPSERT",
          payload: { sku: r.sku, name: r.name },
        });
      }
      upserted++;
    }
  });
  return { upserted };
}

// ── 거래처별 특단가 매트릭스 ──────────────────────────────────────────────────

export interface SpecialPriceRow {
  businessNumber: string;
  sku: string;
  price: number;
  validFrom: Date;
  validUntil: Date;
}

export function parseSpecialPriceCsv(csv: string): {
  rows: SpecialPriceRow[];
  errors: { row: number; reason: string }[];
} {
  const lines = parseCsvRows(csv);
  const header = lines[0];
  const rows: SpecialPriceRow[] = [];
  const errors: { row: number; reason: string }[] = [];
  const col = (h: string[]) => (r: string[], n: string) => r[h.indexOf(n)];

  for (let i = 1; i < lines.length; i++) {
    const c = lines[i];
    const get = col(header);
    const businessNumber = get(c, "business_number");
    const sku = get(c, "sku");
    const rawPrice = get(c, "price");
    const price = rawPrice === "" || rawPrice === undefined ? NaN : Number(rawPrice);
    const validFrom = new Date(get(c, "valid_from") || "");
    const validUntil = new Date(get(c, "valid_until") || "");
    if (!businessNumber || !sku) errors.push({ row: i + 1, reason: "사업자번호/sku 누락" });
    else if (!Number.isInteger(price) || price < 0)
      errors.push({ row: i + 1, reason: "price 오류" });
    else if (isNaN(validFrom.getTime()) || isNaN(validUntil.getTime()))
      errors.push({ row: i + 1, reason: "유효기간 오류" });
    else rows.push({ businessNumber, sku, price, validFrom, validUntil });
  }
  return { rows, errors };
}

/** 사업자번호→거래처, sku→상품 매핑 후 특단가 적재 (행별 오류 리포트) */
export async function bulkUpsertSpecialPrices(
  db: Db,
  adminId: string,
  rows: SpecialPriceRow[],
) {
  const result = { inserted: 0, errors: [] as { row: number; reason: string }[] };
  for (const [i, r] of rows.entries()) {
    const acc = await db.query.accounts.findFirst({
      where: eq(accounts.businessNumber, r.businessNumber),
    });
    const prod = await db.query.products.findFirst({ where: eq(products.sku, r.sku) });
    if (!acc || !prod) {
      result.errors.push({
        row: i + 1,
        reason: !acc ? "사업자번호 없음" : "SKU 없음",
      });
      continue;
    }
    await db.transaction(async (tx) => {
      await tx.insert(specialPrices).values({
        accountId: acc.id,
        productId: prod.id,
        price: r.price,
        validFrom: r.validFrom,
        validUntil: r.validUntil,
        createdBy: adminId,
      });
      // RULE-P8: 특단가 등록 감사 이력
      await tx.insert(priceChangeLogs).values({
        scope: "SPECIAL",
        productId: prod.id,
        accountId: acc.id,
        beforePrice: null,
        afterPrice: r.price,
        changedBy: adminId,
        reason: "대량 업로드",
      });
    });
    invalidatePrice(acc.id, prod.id);
    result.inserted++;
  }
  return result;
}

/** 특단가보내기 — 업로드 포맷과 동일한 CSV */
export async function exportSpecialPriceMatrix(db: Db): Promise<string> {
  const rows = await db
    .select({
      businessNumber: accounts.businessNumber,
      accountName: accounts.name,
      sku: products.sku,
      name: products.name,
      price: specialPrices.price,
      validFrom: specialPrices.validFrom,
      validUntil: specialPrices.validUntil,
    })
    .from(specialPrices)
    .innerJoin(accounts, eq(accounts.id, specialPrices.accountId))
    .innerJoin(products, eq(products.id, specialPrices.productId));

  const lines = ["business_number,account_name,sku,name,price,valid_from,valid_until"];
  for (const r of rows) {
    lines.push(
      [
        r.businessNumber,
        `"${r.accountName}"`,
        r.sku,
        `"${r.name}"`,
        r.price,
        r.validFrom.toISOString().slice(0, 10),
        r.validUntil.toISOString().slice(0, 10),
      ].join(","),
    );
  }
  return lines.join("\n");
}
