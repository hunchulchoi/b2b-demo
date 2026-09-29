import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { members, products, orders, payments, notices, faqs, inquiries } from "@/db/schema";
import { registerCompany, approveMember } from "@/lib/services/registration";
import { addToCart } from "@/lib/services/cart";
import { createOrderFromCart } from "@/lib/services/orders";
import { confirmBankTransfer } from "@/lib/services/payments";
import {
  createNotice,
  createFaq,
  createInquiry,
  answerInquiry,
  requestCancel,
  requestReturn,
  manualRefund,
  SupportError,
} from "@/lib/services/support";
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
    idempotencyKey: `sup-${uniq()}`,
  });
}

beforeAll(async () => {
  const u = uniq();
  const r = await registerCompany(db, {
    companyName: `CS사-${u}`,
    businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
    representative: "대표",
    memberName: "담당",
    email: `cs-${u}@test.com`,
    password: "password123",
  });
  const [admin] = await db
    .insert(members)
    .values({
      email: `adm-cs-${u}@test.com`,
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
    .values({ sku: `CS-${u}`, name: "CS상품", basePrice: 10000, moq: 1, orderMultiple: 1 })
    .returning();
  productA = a.id;
});

describe("공지/FAQ/1:1 문의 (M3-5)", () => {
  it("공지·FAQ 생성", async () => {
    const n = await createNotice(db, adminId, { title: "설 연휴 배송 안내", body: "..." });
    expect(n.id).toBeTruthy();
    const f = await createFaq(db, {
      category: "결제",
      question: "세금계산서는?",
      answer: "배송완료 후 발행",
    });
    expect(f.id).toBeTruthy();
  });

  it("1:1 문의 작성 → 관리자 답변 → ANSWERED", async () => {
    const iq = await createInquiry(db, memberId, accountId, {
      title: "납기 문의",
      body: "다음주까지 가능한가요",
    });
    expect(iq.status).toBe("OPEN");
    const a = await answerInquiry(db, iq.id, adminId, "가능합니다");
    expect(a.status).toBe("ANSWERED");
    expect(a.answer).toBe("가능합니다");
  });
});

describe("취소/반품/수동환불 (M3-5)", () => {
  it("PAYMENT_PENDING 주문 본인 취소 → CANCELLED", async () => {
    const o = await makeOrder();
    const r = await requestCancel(db, o.id, memberId, "착오 주문");
    expect(r.status).toBe("CANCELLED");
    const pay = await db.query.payments.findFirst({ where: eq(payments.orderId, o.id) });
    expect(pay?.status).toBe("CANCELLED");
  });

  it("PAID 주문은 고객 직접취소 불가", async () => {
    const o = await makeOrder();
    await confirmBankTransfer(db, o.id, adminId, {});
    await expect(requestCancel(db, o.id, memberId)).rejects.toThrow(SupportError);
  });

  it("DELIVERED → 반품 → 수동환불 REFUNDED", async () => {
    const o = await makeOrder();
    await confirmBankTransfer(db, o.id, adminId, {});
    await db.update(orders).set({ status: "DELIVERED" }).where(eq(orders.id, o.id));

    const r = await requestReturn(db, o.id, memberId, "불량");
    expect(r.status).toBe("RETURNED");

    const m = await manualRefund(db, o.id, adminId, { reason: "반품 환불" });
    expect(m.refundAmount).toBe(o.grandTotal);
    const pay = await db.query.payments.findFirst({ where: eq(payments.orderId, o.id) });
    expect(pay?.status).toBe("REFUNDED");
    const after = await db.query.orders.findFirst({ where: eq(orders.id, o.id) });
    expect(after?.status).toBe("REFUNDED");
  });

  it("타인 주문 취소 불가", async () => {
    const o = await makeOrder();
    await expect(requestCancel(db, o.id, adminId)).rejects.toThrow(SupportError); // adminId는 해당 주문 회원 아님
  });
});
