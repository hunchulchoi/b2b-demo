import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { members, products, categories, specialPrices, accounts } from "@/db/schema";
import { registerCompany, approveMember } from "@/lib/services/registration";
import {
  parseProductCsv,
  bulkUpsertProducts,
  parseSpecialPriceCsv,
  bulkUpsertSpecialPrices,
  exportSpecialPriceMatrix,
} from "@/lib/services/bulk";
import { resolvePrice } from "@/lib/pricing";
import { hashPassword } from "@/lib/auth";

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 8);

let memberId: string;
let accountId: string;
let adminId: string;
let categoryId: string;

beforeAll(async () => {
  const u = uniq();
  const r = await registerCompany(db, {
    companyName: `벌크사-${u}`,
    businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
    representative: "대표",
    memberName: "담당",
    email: `bk-${u}@test.com`,
    password: "password123",
  });
  const [admin] = await db
    .insert(members)
    .values({
      email: `adm-bk-${u}@test.com`,
      passwordHash: hashPassword("admin1234"),
      name: "관리자",
      role: "SUPER_ADMIN",
      status: "APPROVED",
    })
    .returning();
  adminId = admin.id;
  await approveMember(db, r.memberId, adminId);
  memberId = r.memberId;
  accountId = r.accountId;
  const [c] = await db.insert(categories).values({ name: `벌크-${u}` }).returning();
  categoryId = c.id;
});

describe("상품 대량 업로드 (M4-1)", () => {
  it("CSV 파싱 + upsert — 신규 등록·기존 SKU 갱신", async () => {
    const u = uniq();
    const { rows, errors } = parseProductCsv(
      `sku,name,base_price,moq,order_multiple,stock_qty,status
BULK-A-${u},벌크상품A,1000,5,5,100,ACTIVE
BULK-B-${u},벌크상품B,2000,1,1,0,ACTIVE
BULK-BAD,이름없음,,1,1,0,ACTIVE`,
    );
    expect(rows.length).toBe(2);
    expect(errors.length).toBe(1); // base_price 누락 행 오류

    const r = await bulkUpsertProducts(db, adminId, rows, categoryId);
    expect(r.upserted).toBe(2);

    const p = await db.query.products.findFirst({ where: eq(products.sku, `BULK-A-${u}`) });
    expect(p?.basePrice).toBe(1000);

    // 재업로드 갱신
    await bulkUpsertProducts(
      db,
      adminId,
      [{ sku: `BULK-A-${u}`, name: "갱신A", basePrice: 1500, moq: 10, orderMultiple: 5, stockQty: 50, status: "ACTIVE" }],
      categoryId,
    );
    const p2 = await db.query.products.findFirst({ where: eq(products.sku, `BULK-A-${u}`) });
    expect(p2?.basePrice).toBe(1500);
    expect(p2?.name).toBe("갱신A");
  });
});

describe("특단가 매트릭스 업로드·다운로드 (M4-1)", () => {
  it("CSV 업로드 → 거래처×SKU 특단가 반영 (우선순위 1순위)", async () => {
    const u = uniq();
    const [p] = await db
      .insert(products)
      .values({ sku: `SP-${u}`, name: "특단가상품", basePrice: 10000, moq: 1, orderMultiple: 1 })
      .returning();

    const acc = await db.query.accounts.findFirst({ where: eq(accounts.id, accountId) });
    const { rows, errors } = parseSpecialPriceCsv(
      `business_number,sku,price,valid_from,valid_until
${acc!.businessNumber},SP-${u},8500,2026-01-01,2027-12-31`,
    );
    expect(errors).toEqual([]);
    const r = await bulkUpsertSpecialPrices(db, adminId, rows);
    expect(r.inserted).toBe(1);

    const price = await resolvePrice(db, accountId, p.id);
    expect(price.price).toBe(8500);
    expect(price.source).toBe("SPECIAL");
  });

  it("존재하지 않는 사업자번호/SKU는 행 오류", async () => {
    const { rows } = parseSpecialPriceCsv(
      `business_number,sku,price,valid_from,valid_until
0000000000,NO-SKU,100,2026-01-01,2027-12-31`,
    );
    const r = await bulkUpsertSpecialPrices(db, adminId, rows);
    expect(r.errors.length).toBe(1);
  });

  it("매트릭스보내기 — 거래처×SKU 그리드", async () => {
    const csv = await exportSpecialPriceMatrix(db);
    expect(csv.split("\n")[0]).toContain("sku");
    expect(csv).toContain("SP-");
  });
});
