import { describe, it, expect, beforeAll } from "vitest";
import { eq, sql } from "drizzle-orm";
import { createDb } from "@/db";
import { members, products, orders, payments, orderStatusHistories } from "@/db/schema";
import { registerCompany, approveMember } from "@/lib/services/registration";
import { addToCart } from "@/lib/services/cart";
import { createOrderFromCart } from "@/lib/services/orders";
import {
  confirmBankTransfer,
  sweepExpiredPayments,
  PaymentServiceError,
} from "@/lib/services/payments";
import { hashPassword } from "@/lib/auth";

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 8);

let memberId: string;
let accountId: string;
let adminId: string;
let productA: string;

async function makeOrder() {
  await addToCart(db, memberId, productA, 1);
  return createOrderFromCart(db, memberId, accountId, {
    paymentMethod: "BANK_TRANSFER",
    idempotencyKey: `pay-${uniq()}`,
  });
}

beforeAll(async () => {
  const u = uniq();
  const r = await registerCompany(db, {
    companyName: `결제사-${u}`,
    businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
    representative: "대표",
    memberName: "담당",
    email: `pay-${u}@test.com`,
    password: "password123",
  });
  const [admin] = await db
    .insert(members)
    .values({
      email: `adm-pay-${u}@test.com`,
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
    .values({ sku: `PAY-${u}`, name: "결제상품", basePrice: 10000, moq: 1, orderMultiple: 1 })
    .returning();
  productA = a.id;
});

describe("무통장 입금 확인 (M3-1)", () => {
  it("관리자 입금확인 → PAYMENT_PENDING→PAID + payments 반영 + 이력", async () => {
    const o = await makeOrder();
    expect(o.status).toBe("PAYMENT_PENDING");
    await confirmBankTransfer(db, o.id, adminId, { depositorName: "테스트상사" });

    const after = await db.query.orders.findFirst({ where: eq(orders.id, o.id) });
    expect(after?.status).toBe("PAID");
    const pay = await db.query.payments.findFirst({ where: eq(payments.orderId, o.id) });
    expect(pay?.status).toBe("PAID");
    expect(pay?.paidAmount).toBe(o.grandTotal);
    expect(pay?.depositorName).toBe("테스트상사");
    expect(pay?.confirmedBy).toBe(adminId);

    const hist = await db.query.orderStatusHistories.findMany({
      where: eq(orderStatusHistories.orderId, o.id),
    });
    expect(hist.some((h) => h.fromStatus === "PAYMENT_PENDING" && h.toStatus === "PAID")).toBe(true);
  });

  it("PAYMENT_PENDING이 아니면 확인 불가", async () => {
    const o = await makeOrder();
    await confirmBankTransfer(db, o.id, adminId, {});
    await expect(confirmBankTransfer(db, o.id, adminId, {})).rejects.toThrow(PaymentServiceError);
  });
});

describe("48시간 미입금 자동취소 배치 (RULE-Q3, AC-18)", () => {
  it("기한 경과 주문만 CANCELLED + 알림 이벤트 적재", async () => {
    const overdue = await makeOrder();
    const fresh = await makeOrder();
    // overdue의 기한을 과거로 강제
    await db.execute(
      sql`update orders set payment_due_at = now() - interval '1 hour' where id = ${overdue.id}::uuid`,
    );
    const n = await sweepExpiredPayments(db);
    expect(n).toBe(1);

    const a1 = await db.query.orders.findFirst({ where: eq(orders.id, overdue.id) });
    const a2 = await db.query.orders.findFirst({ where: eq(orders.id, fresh.id) });
    expect(a1?.status).toBe("CANCELLED");
    expect(a2?.status).toBe("PAYMENT_PENDING");

    const emails = await db.execute(
      sql`select * from email_outbox where ref_id = ${overdue.id}::uuid and event_type = 'ORDER_AUTO_CANCELLED'`,
    );
    expect((emails as unknown[]).length).toBe(1); // 취소 알림 적재
  });
});
