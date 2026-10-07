import { and, eq, lt, sql } from "drizzle-orm";
import type { Db } from "@/db";
import {
  orders,
  payments,
  orderStatusHistories,
  emailOutbox,
  members,
  accounts,
} from "@/db/schema";
import { canTransitionOrder } from "@/lib/state-machine";
import { enqueueEmail } from "@/lib/services/notify";

export class PaymentServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentServiceError";
  }
}

/** 관리자 무통장 입금 확인 — PAYMENT_PENDING → PAID (조건부 UPDATE로 동시성 방어) */
export async function confirmBankTransfer(
  db: Db,
  orderId: string,
  adminId: string,
  opts: { depositorName?: string } = {},
) {
  return db.transaction(async (tx) => {
    const o = await tx.query.orders.findFirst({ where: eq(orders.id, orderId) });
    if (!o) throw new PaymentServiceError("주문을 찾을 수 없습니다");
    if (!canTransitionOrder(o.status, "PAID"))
      throw new PaymentServiceError(`입금 확인 불가 상태입니다 (${o.status})`);

    const [updated] = await tx
      .update(orders)
      .set({ status: "PAID", updatedAt: new Date() })
      .where(and(eq(orders.id, orderId), eq(orders.status, "PAYMENT_PENDING")))
      .returning();
    if (!updated) throw new PaymentServiceError("동시 처리 충돌 — 상태가 변경되었습니다");

    await tx
      .update(payments)
      .set({
        status: "PAID",
        paidAmount: o.grandTotal,
        depositorName: opts.depositorName ?? null,
        confirmedBy: adminId,
        paidAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(payments.orderId, orderId), eq(payments.status, "PENDING")));

    await tx.insert(orderStatusHistories).values({
      orderId,
      fromStatus: "PAYMENT_PENDING",
      toStatus: "PAID",
      actorId: adminId,
      reason: opts.depositorName ? `무통장 입금확인 (${opts.depositorName})` : "무통장 입금확인",
    });
    await enqueueEmail(tx, {
      memberId: o.memberId,
      eventType: "ORDER_PAID",
      refId: orderId,
      subject: `[B2B] 주문 ${o.orderNo} 결제 확인`,
      body: `주문 ${o.orderNo}의 입금이 확인되었습니다. 상품 준비를 시작합니다.`,
    });
    return updated;
  });
}

/** RULE-Q3·AC-18: payment_due_at 경과 PAYMENT_PENDING 주문 자동 취소. 처리 건수 반환 */
export async function sweepExpiredPayments(db: Db): Promise<number> {
  const expired = await db
    .select({ id: orders.id, memberId: orders.memberId, orderNo: orders.orderNo })
    .from(orders)
    .where(and(eq(orders.status, "PAYMENT_PENDING"), lt(orders.paymentDueAt, new Date())));

  let done = 0;
  for (const o of expired) {
    const cancelled = await db.transaction(async (tx) => {
      const [u] = await tx
        .update(orders)
        .set({ status: "CANCELLED", updatedAt: new Date() })
        .where(
          and(
            eq(orders.id, o.id),
            eq(orders.status, "PAYMENT_PENDING"),
            lt(orders.paymentDueAt, new Date()),
          ),
        )
        .returning();
      if (!u) return false; // 동시 처리됨
      await tx
        .update(payments)
        .set({ status: "CANCELLED", cancelledAt: new Date(), updatedAt: new Date() })
        .where(and(eq(payments.orderId, o.id), eq(payments.status, "PENDING")));
      await tx.insert(orderStatusHistories).values({
        orderId: o.id,
        fromStatus: "PAYMENT_PENDING",
        toStatus: "CANCELLED",
        reason: "입금기한 초과 자동취소",
      });
      // 알림 이벤트 파이프라인 (M3-4 email_outbox)
      const mem = await tx.query.members.findFirst({ where: eq(members.id, o.memberId) });
      const acc = mem?.accountId
        ? await tx.query.accounts.findFirst({ where: eq(accounts.id, mem.accountId) })
        : null;
      if (mem) {
        await tx.insert(emailOutbox).values({
          toEmail: mem.email,
          subject: `[B2B] 주문 ${o.orderNo} 자동 취소 안내`,
          body: `${acc?.name ?? ""} 주문 ${o.orderNo}가 입금기한 초과로 자동 취소되었습니다.`,
          eventType: "ORDER_AUTO_CANCELLED",
          refId: o.id,
        });
      }
      return true;
    });
    if (cancelled) done++;
  }
  return done;
}
