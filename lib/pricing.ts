import { and, desc, eq, gt, lt, lte } from "drizzle-orm";
import type { Db } from "@/db";
import {
  products,
  gradePrices,
  specialPrices,
  priceChangeLogs,
  accounts,
  settings,
} from "@/db/schema";

export class PriceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PriceError";
  }
}

// ── 캐시 (데모: 인프로세스 TTL Map — 운영은 Redis 어댑터로 교체) ─────────────

const cache = new Map<string, { value: ResolvedPrice; exp: number }>();
const PRICE_TTL_MS = 30_000;

function cacheGet(key: string): ResolvedPrice | null {
  const hit = cache.get(key);
  if (!hit) return null;
  if (hit.exp < Date.now()) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}
function cacheSet(key: string, v: ResolvedPrice) {
  cache.set(key, { value: v, exp: Date.now() + PRICE_TTL_MS });
}
export function invalidatePrice(accountId: string, productId: string) {
  cache.delete(`${accountId}:${productId}`);
}
export function invalidateProductPrices(productId: string) {
  for (const k of [...cache.keys()]) if (k.endsWith(`:${productId}`)) cache.delete(k);
}

// ── 단가 해결 (RULE-P1~P3) ────────────────────────────────────────────────────

export interface ResolvedPrice {
  price: number;
  source: "SPECIAL" | "GRADE" | "BASE";
}

export async function resolvePrice(
  db: Db,
  accountId: string | null,
  productId: string,
  at = new Date(),
): Promise<ResolvedPrice> {
  // 특단가 행이 존재하는 거래처×상품은 유효기간(`at`)에 민감해 캐시하지 않는다 (RULE-P2)
  // 특단가가 전혀 없는 조합의 BASE/GRADE만 캐시 — 특단가 등록 시 invalidatePrice로 무효화됨
  if (!accountId) return resolvePriceDb(db, accountId, productId, at);
  const key = `${accountId}:${productId}`;
  const cached = cacheGet(key);
  if (cached) return cached;
  const resolved = await resolvePriceDb(db, accountId, productId, at);
  if (resolved.cacheable) cacheSet(key, resolved);
  return resolved;
}

async function resolvePriceDb(
  db: Db,
  accountId: string | null,
  productId: string,
  at: Date,
): Promise<ResolvedPrice & { cacheable: boolean }> {
  let cacheable = true;
  if (accountId) {
    // 특단가: 유효기간 내 valid_from 최신 (RULE-P2/P3)
    const sp = await db.query.specialPrices.findFirst({
      where: and(
        eq(specialPrices.accountId, accountId),
        eq(specialPrices.productId, productId),
        lte(specialPrices.validFrom, at),
        gt(specialPrices.validUntil, at),
      ),
      orderBy: [desc(specialPrices.validFrom), desc(specialPrices.createdAt)],
    });
    if (sp) return { price: sp.price, source: "SPECIAL", cacheable: false };

    // 미래/만료 특단가가 있으면 경계 전환 때문에 캐시 불가
    const anySp = await db.query.specialPrices.findFirst({
      where: and(
        eq(specialPrices.accountId, accountId),
        eq(specialPrices.productId, productId),
      ),
      columns: { id: true },
    });
    cacheable = !anySp;

    // 등급단가: 거래처 등급 × 상품
    const acc = await db.query.accounts.findFirst({
      where: eq(accounts.id, accountId),
      columns: { gradeId: true },
    });
    if (acc?.gradeId) {
      const gp = await db.query.gradePrices.findFirst({
        where: and(eq(gradePrices.gradeId, acc.gradeId), eq(gradePrices.productId, productId)),
      });
      if (gp) return { price: gp.price, source: "GRADE", cacheable };
    }
  }
  const p = await db.query.products.findFirst({
    where: eq(products.id, productId),
    columns: { basePrice: true },
  });
  if (!p) throw new PriceError("상품을 찾을 수 없습니다");
  return { price: p.basePrice, source: "BASE", cacheable };
}

// ── 부가세·금액 (RULE-V) ─────────────────────────────────────────────────────

export function calcVat(supplyAmount: number, taxType: "TAXABLE" | "EXEMPT"): number {
  return taxType === "TAXABLE" ? Math.round(supplyAmount * 0.1) : 0;
}

/** RULE-V4: 배송비는 공급가 기준 별도 과세 10% — 합계에 shippingFee + 이 값을 함께 더한다 */
export function calcShippingVat(shippingFee: number): number {
  return Math.round(shippingFee * 0.1);
}

export interface LineInput {
  unitPrice: number;
  qty: number;
  taxType: "TAXABLE" | "EXEMPT";
}
export interface LineAmount {
  supplyAmount: number;
  vatAmount: number;
}

export function calcLineAmounts(lines: LineInput[]): LineAmount[] {
  return lines.map((l) => {
    const supplyAmount = l.unitPrice * l.qty;
    return { supplyAmount, vatAmount: calcVat(supplyAmount, l.taxType) };
  });
}

// ── 배송비 (RULE-S) ──────────────────────────────────────────────────────────

async function setting(db: Db, key: string, fallback: number): Promise<number> {
  const row = await db.query.settings.findFirst({ where: eq(settings.key, key) });
  return typeof row?.value === "number" ? row.value : fallback;
}

export async function calcShippingFee(
  db: Db,
  accountId: string | null,
  supplyTotal: number,
): Promise<number> {
  let fee = await setting(db, "shipping.fee", 3000);
  let threshold = await setting(db, "shipping.free_threshold", 100000);
  if (accountId) {
    const acc = await db.query.accounts.findFirst({
      where: eq(accounts.id, accountId),
      columns: { shippingFee: true, freeShippingThreshold: true },
    });
    if (acc?.shippingFee != null) fee = acc.shippingFee;
    if (acc?.freeShippingThreshold != null) threshold = acc.freeShippingThreshold;
  }
  return supplyTotal >= threshold ? 0 : fee;
}

// ── 단가 설정 + 이력 (RULE-P8) ────────────────────────────────────────────────

export async function setGradePrice(
  db: Db,
  gradeId: string,
  productId: string,
  price: number,
  opts: { changedBy?: string; reason?: string } = {},
) {
  return db.transaction(async (tx) => {
    const existing = await tx.query.gradePrices.findFirst({
      where: and(eq(gradePrices.gradeId, gradeId), eq(gradePrices.productId, productId)),
    });
    if (existing) {
      await tx
        .update(gradePrices)
        .set({ price, updatedAt: new Date() })
        .where(eq(gradePrices.id, existing.id));
    } else {
      await tx.insert(gradePrices).values({ gradeId, productId, price });
    }
    await tx.insert(priceChangeLogs).values({
      scope: "GRADE",
      productId,
      gradeId,
      beforePrice: existing?.price ?? null,
      afterPrice: price,
      changedBy: opts.changedBy ?? null,
      reason: opts.reason ?? null,
    });
    invalidateProductPrices(productId);
  });
}

export async function setSpecialPrice(
  db: Db,
  accountId: string,
  productId: string,
  price: number,
  validFrom: Date,
  validUntil: Date,
  opts: { changedBy?: string; reason?: string } = {},
) {
  if (validUntil <= validFrom) throw new PriceError("유효기간이 올바르지 않습니다");
  return db.transaction(async (tx) => {
    await tx.insert(specialPrices).values({
      accountId,
      productId,
      price,
      validFrom,
      validUntil,
      reason: opts.reason ?? null,
      createdBy: opts.changedBy ?? null,
    });
    await tx.insert(priceChangeLogs).values({
      scope: "SPECIAL",
      productId,
      accountId,
      beforePrice: null,
      afterPrice: price,
      changedBy: opts.changedBy ?? null,
      reason: opts.reason ?? null,
    });
    invalidatePrice(accountId, productId);
  });
}
