import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { accounts, members, products, quotes, quoteItems } from "@/db/schema";
import { registerCompany, approveMember } from "@/lib/services/registration";
import { addToCart } from "@/lib/services/cart";
import { submitQuoteFromCart, issueQuote, QuoteError } from "@/lib/services/quotes";
import { hashPassword } from "@/lib/auth";

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 8);

let memberId: string;
let accountId: string;
let adminId: string;
let productA: string;
let productB: string;

beforeAll(async () => {
  const u = uniq();
  const r = await registerCompany(db, {
    companyName: `견적사-${u}`,
    businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
    representative: "대표",
    memberName: "담당",
    email: `q-${u}@test.com`,
    password: "password123",
  });
  const [admin] = await db
    .insert(members)
    .values({
      email: `adm-${u}@test.com`,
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

  const [a] = await db
    .insert(products)
    .values({ sku: `Q-A-${u}`, name: "견적상품A", basePrice: 10000, moq: 1, orderMultiple: 1 })
    .returning();
  const [b] = await db
    .insert(products)
    .values({ sku: `Q-B-${u}`, name: "견적상품B(면세)", basePrice: 5000, moq: 2, orderMultiple: 2, taxType: "EXEMPT" })
    .returning();
  productA = a.id;
  productB = b.id;
});

describe("RFQ 견적 요청 (M2-4)", () => {
  it("장바구니 기반 견적 요청 — REQUESTED + 라인 스냅샷(요청시점 단가)", async () => {
    await addToCart(db, memberId, productA, 3);
    await addToCart(db, memberId, productB, 4);
    const q = await submitQuoteFromCart(db, memberId, accountId, "납기 문의 포함");
    expect(q.status).toBe("REQUESTED");
    expect(q.quoteNo).toMatch(/^Q-\d{8}-\d{4}$/);

    const items = await db.query.quoteItems.findMany({ where: eq(quoteItems.quoteId, q.id) });
    expect(items.length).toBe(2);
    expect(items[0].productName).toBeTruthy();
    expect(items[0].unitPrice).toBeGreaterThan(0);
  });

  it("빈 장바구니로는 견적 요청 불가", async () => {
    // 이전 테스트에서 카트가 비워졌는지 확인 — 제출 후 카트 비움
    await expect(submitQuoteFromCart(db, memberId, accountId)).rejects.toThrow(QuoteError);
  });
});

describe("관리자 견적 작성기 — ISSUED (M2-4)", () => {
  it("관리자가 단가 조정·배송비 입력 후 발행하면 스냅샷과 합계가 확정된다", async () => {
    await addToCart(db, memberId, productA, 2);
    const q = await submitQuoteFromCart(db, memberId, accountId);
    const lines = await db.query.quoteItems.findMany({ where: eq(quoteItems.quoteId, q.id) });

    const issued = await issueQuote(db, q.id, adminId, {
      lines: [{ quoteItemId: lines[0].id, unitPrice: 9500 }],
      shippingFee: 5000,
      shippingFeeReason: "중량물",
      validDays: 14,
    });

    expect(issued.status).toBe("ISSUED");
    expect(issued.validUntil).toBeTruthy();
    expect(issued.issuedBy).toBe(adminId);
    expect(issued.supplyTotal).toBe(19000);
    expect(issued.vatTotal).toBe(1900);
    expect(issued.shippingVat).toBe(500);
    expect(issued.grandTotal).toBe(19000 + 1900 + 5000 + 500); // RULE-V4 배송비 부가세

    const after = await db.query.quoteItems.findMany({ where: eq(quoteItems.quoteId, q.id) });
    expect(after[0].unitPrice).toBe(9500); // 확정 단가 스냅샷
  });

  it("REQUESTED가 아닌 견적은 발행 불가", async () => {
    const q = await db.query.quotes.findFirst({ where: eq(quotes.status, "ISSUED") });
    await expect(issueQuote(db, q!.id, adminId, { lines: [] })).rejects.toThrow(QuoteError);
  });
});
