import { describe, it, expect, beforeAll } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createDb } from "@/db";
import { members, products, orders, payments, paymentCancels } from "@/db/schema";
import { registerCompany, approveMember } from "@/lib/services/registration";
import { addToCart } from "@/lib/services/cart";
import { createOrderFromCart } from "@/lib/services/orders";
import {
  payByCard,
  issueVirtualAccount,
  handlePgWebhook,
  cancelPayment,
  PaymentServiceError,
} from "@/lib/services/pg-payments";
import { MockPgAdapter } from "@/lib/pg/mock";
import { signWebhook } from "@/lib/pg/webhook";
import { hashPassword } from "@/lib/auth";

const db = createDb();
const pg = new MockPgAdapter();
const uniq = () => Math.random().toString(36).slice(2, 8);

let memberId: string;
let accountId: string;
let adminId: string;
let productA: string;

async function makeOrder(method: "CARD" | "VIRTUAL_ACCOUNT" = "CARD") {
  await addToCart(db, memberId, productA, 1);
  return createOrderFromCart(db, memberId, accountId, {
    paymentMethod: method,
    idempotencyKey: `pg-${uniq()}`,
  });
}

beforeAll(async () => {
  const u = uniq();
  const r = await registerCompany(db, {
    companyName: `PG사-${u}`,
    businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
    representative: "대표",
    memberName: "담당",
    email: `pg-${u}@test.com`,
    password: "password123",
  });
  const [admin] = await db
    .insert(members)
    .values({
      email: `adm-pg-${u}@test.com`,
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
    .values({ sku: `PG-${u}`, name: "PG상품", basePrice: 50000, moq: 1, orderMultiple: 1 })
    .returning();
  productA = a.id;
});

describe("카드 결제 승인 (M3-2)", () => {
  it("CREATED 주문 카드 승인 → PAID + pg_tid 기록", async () => {
    const o = await makeOrder("CARD");
    expect(o.status).toBe("CREATED");
    const r = await payByCard(db, pg, o.id, { cardToken: "tok_test" });
    expect(r.payment.status).toBe("PAID");
    expect(r.payment.pgTid).toMatch(/^mock_/);
    const after = await db.query.orders.findFirst({ where: eq(orders.id, o.id) });
    expect(after?.status).toBe("PAID");
  });
});

describe("가상계좌 + 웹훅 입금 (M3-2)", () => {
  it("발급 → PAYMENT_PENDING, 입금 콜백 → PAID", async () => {
    const o = await makeOrder("VIRTUAL_ACCOUNT");
    const va = await issueVirtualAccount(db, pg, o.id);
    expect(va.accountNo).toBeTruthy();
    const oNow = await db.query.orders.findFirst({ where: eq(orders.id, o.id) });
    expect(oNow?.status).toBe("PAYMENT_PENDING");

    const pay = await db.query.payments.findFirst({ where: eq(payments.orderId, o.id) });
    const body = JSON.stringify({ tid: pay!.pgTid, status: "DEPOSITED", amount: o.grandTotal });
    await handlePgWebhook(db, pg, body, signWebhook(body));

    const after = await db.query.orders.findFirst({ where: eq(orders.id, o.id) });
    expect(after?.status).toBe("PAID");
  });

  it("위조 서명 콜백은 거부", async () => {
    const o = await makeOrder("VIRTUAL_ACCOUNT");
    await issueVirtualAccount(db, pg, o.id);
    const pay = await db.query.payments.findFirst({ where: eq(payments.orderId, o.id) });
    const body = JSON.stringify({ tid: pay!.pgTid, status: "DEPOSITED", amount: o.grandTotal });
    await expect(handlePgWebhook(db, pg, body, "bad-signature")).rejects.toThrow(
      PaymentServiceError,
    );
    const after = await db.query.orders.findFirst({ where: eq(orders.id, o.id) });
    expect(after?.status).toBe("PAYMENT_PENDING");
  });
});

describe("결제 취소/부분취소 (M3-2)", () => {
  it("전액 취소 → 주문 CANCELLED + payment CANCELLED + cancel 행", async () => {
    const o = await makeOrder("CARD");
    await payByCard(db, pg, o.id, {});
    await cancelPayment(db, pg, o.id, adminId, { reason: "전체 취소" });

    const after = await db.query.orders.findFirst({ where: eq(orders.id, o.id) });
    expect(after?.status).toBe("CANCELLED");
    const pay = await db.query.payments.findFirst({ where: eq(payments.orderId, o.id) });
    expect(pay?.status).toBe("CANCELLED");
    const cancels = await db.query.paymentCancels.findMany({
      where: eq(paymentCancels.paymentId, pay!.id),
    });
    expect(cancels[0].amount).toBe(o.grandTotal);
  });

  it("부분 취소 → PARTIAL_CANCELLED + paidAmount 차감, 주문은 PAID 유지", async () => {
    const o = await makeOrder("CARD");
    await payByCard(db, pg, o.id, {});
    const partial = 10000;
    await cancelPayment(db, pg, o.id, adminId, { amount: partial, reason: "부분 환불" });

    const pay = await db.query.payments.findFirst({ where: eq(payments.orderId, o.id) });
    expect(pay?.status).toBe("PARTIAL_CANCELLED");
    expect(pay?.paidAmount).toBe(o.grandTotal - partial);
    const after = await db.query.orders.findFirst({ where: eq(orders.id, o.id) });
    expect(after?.status).toBe("PAID");
  });

  it("결제되지 않은 주문은 취소 불가", async () => {
    const o = await makeOrder("CARD");
    await expect(cancelPayment(db, pg, o.id, adminId, {})).rejects.toThrow(PaymentServiceError);
  });
});
