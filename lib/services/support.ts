import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import {
  notices,
  faqs,
  inquiries,
  orders,
  payments,
  orderStatusHistories,
  members,
} from "@/db/schema";
import { canTransitionOrder } from "@/lib/state-machine";
import { enqueueEmail } from "@/lib/services/notify";

export class SupportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SupportError";
  }
}

// ── 공지 / FAQ (관리자 작성) ──────────────────────────────────────────────────

export async function createNotice(
  db: Db,
  adminId: string,
  data: { title: string; body: string; isPinned?: boolean },
) {
  const [r] = await db
    .insert(notices)
    .values({ title: data.title, body: data.body, createdBy: adminId, isPinned: data.isPinned ?? false })
    .returning();
  return r;
}

export async function createFaq(
  db: Db,
  data: { category: string; question: string; answer: string; sortOrder?: number },
) {
  const [r] = await db
    .insert(faqs)
    .values({ ...data, sortOrder: data.sortOrder ?? 0 })
    .returning();
  return r;
}

// ── 1:1 문의 ─────────────────────────────────────────────────────────────────

export async function createInquiry(
  db: Db,
  memberId: string,
  accountId: string,
  data: { title: string; body: string; orderId?: string },
) {
  const [r] = await db
    .insert(inquiries)
    .values({
      memberId,
      accountId,
      title: data.title,
      body: data.body,
      orderId: data.orderId ?? null,
    })
    .returning();
  return r;
}

export async function answerInquiry(db: Db, inquiryId: string, adminId: string, answer: string) {
  const [r] = await db
    .update(inquiries)
    .set({ status: "ANSWERED", answer, answeredBy: adminId, answeredAt: new Date() })
    .where(and(eq(inquiries.id, inquiryId), eq(inquiries.status, "OPEN")))
    .returning();
  if (!r) throw new SupportError("답변 불가 상태입니다");
  return r;
}

// ── 주문 취소/반품 (고객) ────────────────────────────────────────────────────

/** 미결제 주문 본인 취소 */
export async function requestCancel(db: Db, orderId: string, memberId: string, reason = "") {
  return db.transaction(async (tx) => {
    const o = await tx.query.orders.findFirst({ where: eq(orders.id, orderId) });
    if (!o) throw new SupportError("주문을 찾을 수 없습니다");
    const mem = await tx.query.members.findFirst({ where: eq(members.id, memberId) });
    if (!mem?.accountId || mem.accountId !== o.accountId)
      throw new SupportError("본인 주문만 취소할 수 있습니다");
    // 고객 직접취소는 미결제 상태만 — 결제완료 이후는 관리자 취소/환불 절차
    if (o.status !== "CREATED" && o.status !== "PAYMENT_PENDING")
      throw new SupportError(`취소 불가 상태입니다 (${o.status}) — 문의로 요청하세요`);

    const [u] = await tx
      .update(orders)
      .set({ status: "CANCELLED", updatedAt: new Date() })
      .where(and(eq(orders.id, orderId), eq(orders.status, o.status)))
      .returning();
    if (!u) throw new SupportError("동시 처리 충돌");
    await tx
      .update(payments)
      .set({ status: "CANCELLED", cancelledAt: new Date(), updatedAt: new Date() })
      .where(and(eq(payments.orderId, orderId), eq(payments.status, "PENDING")));
    await tx.insert(orderStatusHistories).values({
      orderId,
      fromStatus: o.status,
      toStatus: "CANCELLED",
      actorId: memberId,
      reason: reason || "고객 취소",
    });
    await enqueueEmail(tx, {
      memberId,
      eventType: "ORDER_CANCELLED",
      refId: orderId,
      subject: `[B2B] 주문 ${o.orderNo} 취소 완료`,
      body: `주문 ${o.orderNo}가 취소되었습니다.`,
    });
    return u;
  });
}

/** 배송완료 주문 반품 요청 — DELIVERED → RETURNED */
export async function requestReturn(db: Db, orderId: string, memberId: string, reason: string) {
  return db.transaction(async (tx) => {
    const o = await tx.query.orders.findFirst({ where: eq(orders.id, orderId) });
    if (!o) throw new SupportError("주문을 찾을 수 없습니다");
    const mem = await tx.query.members.findFirst({ where: eq(members.id, memberId) });
    if (!mem?.accountId || mem.accountId !== o.accountId)
      throw new SupportError("본인 주문만 반품할 수 있습니다");
    if (!canTransitionOrder(o.status, "RETURNED"))
      throw new SupportError(`반품 불가 상태입니다 (${o.status})`);

    const [u] = await tx
      .update(orders)
      .set({ status: "RETURNED", updatedAt: new Date() })
      .where(and(eq(orders.id, orderId), eq(orders.status, "DELIVERED")))
      .returning();
    if (!u) throw new SupportError("동시 처리 충돌");
    await tx.insert(orderStatusHistories).values({
      orderId,
      fromStatus: "DELIVERED",
      toStatus: "RETURNED",
      actorId: memberId,
      reason: `반품: ${reason}`,
    });
    return u;
  });
}

// ── 수동 환불 (관리자 — 무통장/오프라인 환불, M3-5 끝단) ──────────────────────

/** RETURNED(또는 CANCELLED된 유료) 주문의 수동 환불 확정 — payments REFUNDED + 주문 REFUNDED */
export async function manualRefund(
  db: Db,
  orderId: string,
  adminId: string,
  opts: { reason: string },
) {
  return db.transaction(async (tx) => {
    const o = await tx.query.orders.findFirst({ where: eq(orders.id, orderId) });
    if (!o) throw new SupportError("주문을 찾을 수 없습니다");
    if (o.status !== "RETURNED" && o.status !== "CANCELLED")
      throw new SupportError(`환불 불가 상태입니다 (${o.status})`);
    const pay = await tx.query.payments.findFirst({ where: eq(payments.orderId, orderId) });
    if (!pay || pay.paidAmount <= 0) throw new SupportError("환불 대상 결제가 없습니다");

    const refundAmount = pay.paidAmount;
    await tx
      .update(payments)
      .set({ status: "REFUNDED", updatedAt: new Date() })
      .where(eq(payments.id, pay.id));
    await tx
      .update(orders)
      .set({ status: "REFUNDED", updatedAt: new Date() })
      .where(and(eq(orders.id, orderId), eq(orders.status, o.status)));
    await tx.insert(orderStatusHistories).values({
      orderId,
      fromStatus: o.status,
      toStatus: "REFUNDED",
      actorId: adminId,
      reason: `수동환불: ${opts.reason}`,
    });
    await enqueueEmail(tx, {
      memberId: o.memberId,
      eventType: "ORDER_REFUNDED",
      refId: orderId,
      subject: `[B2B] 주문 ${o.orderNo} 환불 완료`,
      body: `주문 ${o.orderNo}의 ${refundAmount.toLocaleString("ko-KR")}원 환불이 처리되었습니다.`,
    });
    return { refundAmount };
  });
}
