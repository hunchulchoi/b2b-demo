import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { members, products, quotes, orders, orderItems, payments } from "@/db/schema";
import { registerCompany, approveMember } from "@/lib/services/registration";
import { addToCart } from "@/lib/services/cart";
import { submitQuoteFromCart, issueQuote } from "@/lib/services/quotes";
import {
  createOrderFromQuote,
  createOrderFromCart,
  OrderError,
} from "@/lib/services/orders";
import { hashPassword } from "@/lib/auth";
import { setSpecialPrice } from "@/lib/pricing";
import { sql } from "drizzle-orm";

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 8);

let memberId: string;
let accountId: string;
let adminId: string;
let productA: string;

async function newQuote() {
  await addToCart(db, memberId, productA, 2);
  const q = await submitQuoteFromCart(db, memberId, accountId);
  const lines = await db.query.quoteItems.findMany({ where: eq(quoteItemsCols.quoteId, q.id) });
  return { q, lines };
}
import { quoteItems as quoteItemsCols } from "@/db/schema";

beforeAll(async () => {
  const u = uniq();
  const r = await registerCompany(db, {
    companyName: `주문사-${u}`,
    businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
    representative: "대표",
    memberName: "담당",
    email: `o-${u}@test.com`,
    password: "password123",
  });
  const [admin] = await db
    .insert(members)
    .values({
      email: `adm-o-${u}@test.com`,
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
    .values({ sku: `O-A-${u}`, name: "주문상품A", basePrice: 10000, moq: 1, orderMultiple: 1 })
    .returning();
  productA = a.id;
});

describe("견적 → 주문 전환 + 불변 스냅샷 (M2-5)", () => {
  it("ISSUED 견적 전환: 주문 생성 + 라인 스냅샷 복제 + 견적 CONVERTED", async () => {
    const { q, lines } = await newQuote();
    await issueQuote(db, q.id, adminId, {
      lines: [{ quoteItemId: lines[0].id, unitPrice: 9000 }],
      shippingFee: 0,
    });
    const o = await createOrderFromQuote(db, q.id, memberId, { idempotencyKey: `ik-${uniq()}` });
    expect(o.status).toBe("PAYMENT_PENDING"); // 견적전환도 결제흐름 진입 (payments 행 + 기한)
    expect(o.paymentMethod).toBe("BANK_TRANSFER");
    expect(o.paymentDueAt).toBeTruthy();
    const pay = await db.query.payments.findFirst({ where: eq(payments.orderId, o.id) });
    expect(pay?.amount).toBe(o.grandTotal);
    expect(o.orderNo).toMatch(/^PO-\d{8}-\d{4}$/);
    expect(o.quoteId).toBe(q.id);

    const items = await db.query.orderItems.findMany({ where: eq(orderItems.orderId, o.id) });
    expect(items.length).toBe(1);
    expect(items[0].unitPrice).toBe(9000); // 견적 확정가
    expect(items[0].productName).toBe("주문상품A");

    const qAfter = await db.query.quotes.findFirst({ where: eq(quotes.id, q.id) });
    expect(qAfter?.status).toBe("CONVERTED");
  });

  it("AC-06: 주문 후 단가 변경해도 스냅샷 불변", async () => {
    const { q, lines } = await newQuote();
    await issueQuote(db, q.id, adminId, { lines: [], shippingFee: 0 });
    const o = await createOrderFromQuote(db, q.id, memberId, {});
    await db
      .update(products)
      .set({ basePrice: 99999 })
      .where(eq(products.id, productA));
    // 특단가 등록해도 스냅샷 불변 (RULE-P6)
    await setSpecialPrice(db, accountId, productA, 1234,
      new Date(Date.now() - 86400_000), new Date(Date.now() + 86400_000));
    const items = await db.query.orderItems.findMany({ where: eq(orderItems.orderId, o.id) });
    expect(items[0].unitPrice).toBe(10000); // 변경 전 가격 유지
    await db.update(products).set({ basePrice: 10000 }).where(eq(products.id, productA));
  });

  it("견적 전환 동일 멱등키 재시도 → 같은 주문 (RULE-Q4)", async () => {
    const { q } = await newQuote();
    await issueQuote(db, q.id, adminId, { lines: [], shippingFee: 0 });
    const key = `ikq-${uniq()}`;
    const o1 = await createOrderFromQuote(db, q.id, memberId, { idempotencyKey: key });
    // 이미 CONVERTED라 두 번째는 같은 멱등키로 조회 → 같은 주문
    const o2 = await createOrderFromQuote(db, q.id, memberId, { idempotencyKey: key });
    expect(o2.id).toBe(o1.id);
  });

  it("AC-17: 유효기간 경과 견적은 전환 불가 → EXPIRED", async () => {
    const { q } = await newQuote();
    await issueQuote(db, q.id, adminId, { lines: [], shippingFee: 0, validDays: 0 });
    // validUntil이 오늘 — 어제로 강제 조정해 만료 시뮬레이션
    await db.execute(
      sql`update quotes set valid_until = current_date - 1 where id = ${q.id}::uuid`,
    );
    await expect(createOrderFromQuote(db, q.id, memberId, {})).rejects.toThrow(OrderError);
    const after = await db.query.quotes.findFirst({ where: eq(quotes.id, q.id) });
    expect(after?.status).toBe("EXPIRED");
  });

  it("SM-C6: 견적당 1회만 전환 — 재전환 거부", async () => {
    const { q } = await newQuote();
    await issueQuote(db, q.id, adminId, { lines: [], shippingFee: 0 });
    await createOrderFromQuote(db, q.id, memberId, {});
    await expect(createOrderFromQuote(db, q.id, memberId, {})).rejects.toThrow(OrderError);
  });
});

describe("장바구니 직접 주문 + 멱등키 (RULE-Q4, AC-19)", () => {
  it("동일 멱등키 재요청은 기존 주문 반환", async () => {
    await addToCart(db, memberId, productA, 1);
    const key = `idem-${uniq()}`;
    const o1 = await createOrderFromCart(db, memberId, accountId, {
      paymentMethod: "BANK_TRANSFER",
      idempotencyKey: key,
    });
    const o2 = await createOrderFromCart(db, memberId, accountId, {
      paymentMethod: "BANK_TRANSFER",
      idempotencyKey: key,
    });
    expect(o2.id).toBe(o1.id);
    const count = await db
      .select({ c: sql<number>`count(*)::int` })
      .from(orders)
      .where(eq(orders.idempotencyKey, key));
    expect(count[0].c).toBe(1);
  });

  it("무통장 주문은 PAYMENT_PENDING + 48h 기한 (RULE-Q3)", async () => {
    await addToCart(db, memberId, productA, 1);
    const o = await createOrderFromCart(db, memberId, accountId, {
      paymentMethod: "BANK_TRANSFER",
      idempotencyKey: `bt-${uniq()}`,
    });
    expect(o.status).toBe("PAYMENT_PENDING");
    expect(o.paymentDueAt).toBeTruthy();
    const dueMs = new Date(o.paymentDueAt!).getTime() - new Date(o.createdAt).getTime();
    expect(Math.round(dueMs / 3600_000)).toBe(48);
  });

  it("타 거래처 멱등키로는 주문 조회 불가 (RULE-Q5)", async () => {
    const key = `idem-x-${uniq()}`;
    await addToCart(db, memberId, productA, 1);
    await createOrderFromCart(db, memberId, accountId, {
      paymentMethod: "CARD",
      idempotencyKey: key,
    });
    // 다른 거래처 회원이 같은 키로 조회 시도 → 정보 노출 없이 거부
    const r2 = await registerCompany(db, {
      companyName: `타사-${uniq()}`,
      businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
      representative: "대표",
      memberName: "담당",
      email: `x-${uniq()}@test.com`,
      password: "password123",
    });
    await expect(
      createOrderFromCart(db, r2.memberId, r2.accountId, {
        paymentMethod: "CARD",
        idempotencyKey: key,
      }),
    ).rejects.toThrow(/멱등키/);
  });

  it("타 거래처 견적으로 주문 전환 불가 (AC-20 데이터 격리)", async () => {
    // 다른 거래처 생성
    const r2 = await registerCompany(db, {
      companyName: `타사-${uniq()}`,
      businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
      representative: "대표",
      memberName: "담당",
      email: `other-${uniq()}@test.com`,
      password: "password123",
    });
    await approveMember(db, r2.memberId, adminId);
    const { q } = await newQuote(); // memberId 소유 견적
    await issueQuote(db, q.id, adminId, { lines: [], shippingFee: 0 });
    await expect(createOrderFromQuote(db, q.id, r2.memberId, {})).rejects.toThrow(OrderError);
  });
});
