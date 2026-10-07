import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { members, products, accounts, orders, quotes, quoteItems } from "@/db/schema";
import { registerCompany, approveMember } from "@/lib/services/registration";
import { addToCart } from "@/lib/services/cart";
import { createOrderFromCart, createOrderFromQuote, OrderError } from "@/lib/services/orders";
import {
  setCreditPolicy,
  accountCreditStatus,
} from "@/lib/services/credit";
import { submitQuoteFromCart, issueQuote } from "@/lib/services/quotes";
import { hashPassword } from "@/lib/auth";

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 8);

let memberId: string;
let accountId: string;
let adminId: string;
let productA: string;

beforeAll(async () => {
  const u = uniq();
  const r = await registerCompany(db, {
    companyName: `여신사-${u}`,
    businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
    representative: "대표",
    memberName: "담당",
    email: `nt-${u}@test.com`,
    password: "password123",
  });
  const [admin] = await db
    .insert(members)
    .values({
      email: `adm-nt-${u}@test.com`,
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
    .values({ sku: `NT-${u}`, name: "여신상품", basePrice: 60000, moq: 1, orderMultiple: 1 })
    .returning();
  productA = a.id;
});

describe("후불/여신 한도 (M3-6)", () => {
  it("여신 정책 미설정 거래처는 NET_TERMS 주문 불가", async () => {
    await addToCart(db, memberId, productA, 1);
    await expect(
      createOrderFromCart(db, memberId, accountId, {
        paymentMethod: "NET_TERMS",
        idempotencyKey: `nt-${uniq()}`,
      }),
    ).rejects.toThrow(OrderError);
  });

  it("여신 한도 설정 → 한도 내 NET_TERMS 주문 성공, 미수금 반영", async () => {
    await setCreditPolicy(db, accountId, { creditLimit: 200000, creditTermDays: 30 });
    const o = await createOrderFromCart(db, memberId, accountId, {
      paymentMethod: "NET_TERMS",
      idempotencyKey: `nt-${uniq()}`,
    });
    expect(o.status).toBe("CREATED"); // 후불은 입금대기 없음 — 월마감 대상
    expect(o.paymentMethod).toBe("NET_TERMS");
    expect(o.paymentDueAt).toBeTruthy(); // 결제 기한 = terms 일수

    const st = await accountCreditStatus(db, accountId);
    expect(st.outstanding).toBe(o.grandTotal); // 공급가+부가세+배송비
    expect(st.available).toBe(200000 - o.grandTotal);
  });

  it("한도 초과 주문은 거부", async () => {
    await addToCart(db, memberId, productA, 3); // 3개 합계 > 잔여 한도
    await expect(
      createOrderFromCart(db, memberId, accountId, {
        paymentMethod: "NET_TERMS",
        idempotencyKey: `nt-${uniq()}`,
      }),
    ).rejects.toThrow(/여신|한도/);
  });
});

async function issuedQuote() {
  await addToCart(db, memberId, productA, 1);
  const quote = await submitQuoteFromCart(db, memberId, accountId);
  const lines = await db.query.quoteItems.findMany({ where: eq(quoteItems.quoteId, quote.id) });
  return issueQuote(db, quote.id, adminId, { lines: lines.map((line) => ({ quoteItemId: line.id, unitPrice: line.unitPrice! })), shippingFee: 0 });
}
describe("견적 전환 후불 여신 검증", () => {
 it("여신 부족이면 견적/주문 전환을 전부 롤백한다", async () => {
  await setCreditPolicy(db, accountId, { creditLimit: 0, creditTermDays: 30 });
  const q = await issuedQuote();
  await expect(createOrderFromQuote(db, q.id, memberId, { paymentMethod: "NET_TERMS", idempotencyKey: `quote-nt-${uniq()}` })).rejects.toThrow(/여신|한도/);
  expect((await db.query.quotes.findFirst({ where: eq(quotes.id, q.id) }))?.status).toBe("ISSUED");
  expect(await db.query.orders.findFirst({ where: eq(orders.quoteId, q.id) })).toBeUndefined();
 });
 it("한도 내 전환은 후불 기한을 저장한다", async () => {
  await setCreditPolicy(db, accountId, { creditLimit: 1000000, creditTermDays: 30 });
  const q = await issuedQuote();
  const before = Date.now();
  const order = await createOrderFromQuote(db, q.id, memberId, { paymentMethod: "NET_TERMS", idempotencyKey: `quote-nt-${uniq()}` });
  expect(order.status).toBe("CREATED");
  expect(order.paymentDueAt?.getTime()).toBeGreaterThanOrEqual(before + 30 * 86400_000);
  expect(order.paymentDueAt?.getTime()).toBeLessThanOrEqual(Date.now() + 30 * 86400_000);
 });
});
