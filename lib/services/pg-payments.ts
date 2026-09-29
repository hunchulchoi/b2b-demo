import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/db";
import {
  orders,
  payments,
  paymentCancels,
  orderStatusHistories,
  members,
  accounts,
  emailOutbox,
  settings,
} from "@/db/schema";
import { canTransitionOrder } from "@/lib/state-machine";
import type { PgAdapter } from "@/lib/pg/types";
import { verifyWebhook } from "@/lib/pg/webhook";

export class PaymentServiceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PaymentServiceError";
  }
}

/** 카드 결제 승인 — CREATED(즉시결제) 또는 PAYMENT_PENDING → PAID */
export async function payByCard(
  db: Db,
  pg: PgAdapter,
  orderId: string,
  opts: { cardToken?: string } = {},
) {
  const o = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
  if (!o) throw new PaymentServiceError("주문을 찾을 수 없습니다");
  if (!canTransitionOrder(o.status, "PAID"))
    throw new PaymentServiceError(`결제 불가 상태입니다 (${o.status})`);

  // 1) 선점 — payments 행에 처리중 마커(pg_tid='processing:*')를 조건부 기록.
  //    동시 승인 요청은 한 건만 PG에 도달해 이중승인을 막는다.
  const marker = `processing:${randomUUID()}`;
  const [claimed] = await db
    .update(payments)
    .set({ pgTid: marker, method: "CARD", updatedAt: new Date() })
    .where(
      and(
        eq(payments.orderId, orderId),
        eq(payments.status, "PENDING"),
        sql`${payments.pgTid} is null`,
      ),
    )
    .returning();
  if (!claimed) throw new PaymentServiceError("이미 결제 처리 중이거나 완료된 주문입니다");

  // 2) PG 승인 호출 — 실패 시 선점 해제
  let res: Awaited<ReturnType<PgAdapter["approveCard"]>>;
  try {
    res = await pg.approveCard({
      orderId: o.id,
      orderNo: o.orderNo,
      amount: o.grandTotal,
      cardToken: opts.cardToken,
    });
    if (res.status !== "PAID") throw new PaymentServiceError("PG 승인 거절");
  } catch (e) {
    await db
      .update(payments)
      .set({ pgTid: null, updatedAt: new Date() })
      .where(and(eq(payments.id, claimed.id), eq(payments.pgTid, marker)));
    throw e instanceof PaymentServiceError ? e : new PaymentServiceError("PG 승인 실패");
  }

  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(orders)
      .set({ status: "PAID", paymentMethod: "CARD", updatedAt: new Date() })
      .where(and(eq(orders.id, orderId), eq(orders.status, o.status)))
      .returning();
    if (!updated) throw new PaymentServiceError("동시 처리 충돌");
    const [pay] = await tx
      .update(payments)
      .set({
        status: "PAID",
        method: "CARD",
        paidAmount: o.grandTotal,
        pgTid: res.tid,
        pgPayload: res.raw ?? {},
        paidAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(payments.orderId, orderId))
      .returning();
    await tx.insert(orderStatusHistories).values({
      orderId,
      fromStatus: o.status,
      toStatus: "PAID",
      reason: `카드승인 ${res.tid}`,
    });
    return { order: updated, payment: pay };
  });
}

/** 가상계좌 발급 — PAYMENT_PENDING 유지 + 입금기한·계좌 기록. 중복 발급은 기존 tid 유지 */
export async function issueVirtualAccount(db: Db, pg: PgAdapter, orderId: string) {
  const o = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
  if (!o) throw new PaymentServiceError("주문을 찾을 수 없습니다");
  if (o.status !== "PAYMENT_PENDING")
    throw new PaymentServiceError(`가상계좌 발급 불가 상태입니다 (${o.status})`);

  const pay = await db.query.payments.findFirst({ where: eq(payments.orderId, orderId) });
  if (pay?.pgTid) throw new PaymentServiceError("이미 발급된 가상계좌가 있습니다"); // 멱등

  const hoursRow = await db.query.settings.findFirst({
    where: eq(settings.key, "payment.bank_transfer_hours"),
  });
  const dueHours = typeof hoursRow?.value === "number" ? hoursRow.value : 48;
  const va = await pg.issueVirtualAccount({
    orderId: o.id,
    orderNo: o.orderNo,
    amount: o.grandTotal,
    dueHours,
  });

  await db.transaction(async (tx) => {
    // tid 미발급 상태일 때만 기록 — 동시 발급 시 첫 건 유지
    const [u] = await tx
      .update(payments)
      .set({
        method: "VIRTUAL_ACCOUNT",
        pgTid: va.tid,
        pgPayload: va.raw ?? {},
        updatedAt: new Date(),
      })
      .where(and(eq(payments.orderId, orderId), sql`${payments.pgTid} is null`))
      .returning();
    if (!u) throw new PaymentServiceError("이미 발급된 가상계좌가 있습니다");
    await tx
      .update(orders)
      .set({ paymentDueAt: new Date(va.dueAt), updatedAt: new Date() })
      .where(eq(orders.id, orderId));
  });
  return va;
}

interface WebhookBody {
  tid?: string;
  status?: string;
  amount?: number;
}

/** PG 입금 콜백 — 서명 검증 후 PAYMENT_PENDING→PAID */
export async function handlePgWebhook(
  db: Db,
  pg: PgAdapter,
  rawBody: string,
  signature: string,
) {
  if (!verifyWebhook(rawBody, signature))
    throw new PaymentServiceError("웹훅 서명 검증 실패");
  const body = JSON.parse(rawBody) as WebhookBody;
  if (!body.tid) throw new PaymentServiceError("tid 누락");
  if (body.status !== "DEPOSITED") return { handled: false, status: body.status };

  return db.transaction(async (tx) => {
    const pay = await tx.query.payments.findFirst({ where: eq(payments.pgTid, body.tid!) });
    if (!pay) throw new PaymentServiceError("결제 건을 찾을 수 없습니다");
    if (pay.status === "PAID") return { handled: false, status: "ALREADY_PAID" }; // 멱등

    const o = await tx.query.orders.findFirst({ where: eq(orders.id, pay.orderId) });
    if (!o) throw new PaymentServiceError("주문을 찾을 수 없습니다");
    if (body.amount != null && body.amount !== pay.amount)
      throw new PaymentServiceError("입금 금액 불일치");

    const [updated] = await tx
      .update(orders)
      .set({ status: "PAID", updatedAt: new Date() })
      .where(and(eq(orders.id, o.id), eq(orders.status, "PAYMENT_PENDING")))
      .returning();
    if (!updated) return { handled: false, status: "STATE_CHANGED" };

    await tx
      .update(payments)
      .set({ status: "PAID", paidAmount: pay.amount, paidAt: new Date(), updatedAt: new Date() })
      .where(eq(payments.id, pay.id));
    await tx.insert(orderStatusHistories).values({
      orderId: o.id,
      fromStatus: "PAYMENT_PENDING",
      toStatus: "PAID",
      reason: `가상계좌 입금 확인 ${body.tid}`,
    });
    return { handled: true, orderId: o.id };
  });
}

/** 결제 취소/부분취소 — 전액이면 주문 CANCELLED, 부분이면 paidAmount 차감 */
export async function cancelPayment(
  db: Db,
  pg: PgAdapter,
  orderId: string,
  actorId: string,
  opts: { amount?: number; reason?: string } = {},
) {
  const o = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
  if (!o) throw new PaymentServiceError("주문을 찾을 수 없습니다");
  const pay = await db.query.payments.findFirst({ where: eq(payments.orderId, orderId) });
  if (!pay || (pay.status !== "PAID" && pay.status !== "PARTIAL_CANCELLED"))
    throw new PaymentServiceError("취소 가능한 결제가 없습니다");
  if (!pay.pgTid && pay.method !== "BANK_TRANSFER")
    throw new PaymentServiceError("PG 거래키가 없습니다");

  const cancelAmount = opts.amount ?? pay.paidAmount;
  if (!Number.isInteger(cancelAmount) || cancelAmount <= 0)
    throw new PaymentServiceError("취소 금액이 올바르지 않습니다");
  if (cancelAmount > pay.paidAmount)
    throw new PaymentServiceError("취소 금액이 결제액을 초과합니다");
  const isFull = cancelAmount === pay.paidAmount;
  // PG 호출 전 상태 전이 가능성 검증 — PG 성공 후 실패 여지 최소화
  if (isFull && !canTransitionOrder(o.status, "CANCELLED"))
    throw new PaymentServiceError(`주문 취소 불가 상태입니다 (${o.status})`);

  // 1) DB 먼저 반영(예약+상태전이) — PG 호출 전에 일관 상태 확정.
  //    동시 부분취소는 paidAmount 조건부 차감으로 과다 환불 방지.
  const [cancelRow] = await db.transaction(async (tx) => {
    const [cr] = await tx
      .insert(paymentCancels)
      .values({ paymentId: pay.id, amount: cancelAmount, reason: opts.reason ?? null, cancelledBy: actorId })
      .returning();
    const [p] = await tx
      .update(payments)
      .set({
        status: isFull ? "CANCELLED" : "PARTIAL_CANCELLED",
        paidAmount: sql`${payments.paidAmount} - ${cancelAmount}`,
        cancelledAt: isFull ? new Date() : pay.cancelledAt,
        updatedAt: new Date(),
      })
      .where(and(eq(payments.id, pay.id), sql`${payments.paidAmount} >= ${cancelAmount}`))
      .returning();
    if (!p) throw new PaymentServiceError("동시 취소 충돌 — 잔액이 변경되었습니다");

    if (isFull) {
      const [u] = await tx
        .update(orders)
        .set({ status: "CANCELLED", updatedAt: new Date() })
        .where(and(eq(orders.id, orderId), eq(orders.status, o.status)))
        .returning();
      if (!u) throw new PaymentServiceError("동시 처리 충돌");
      await tx.insert(orderStatusHistories).values({
        orderId,
        fromStatus: o.status,
        toStatus: "CANCELLED",
        actorId,
        reason: opts.reason ?? "결제 취소",
      });
      // 취소 알림 이벤트
      const mem = await tx.query.members.findFirst({ where: eq(members.id, o.memberId) });
      const acc = mem?.accountId
        ? await tx.query.accounts.findFirst({ where: eq(accounts.id, mem.accountId) })
        : null;
      if (mem) {
        await tx.insert(emailOutbox).values({
          toEmail: mem.email,
          subject: `[B2B] 주문 ${o.orderNo} 취소·환불 안내`,
          body: `${acc?.name ?? ""} 주문 ${o.orderNo} 결제 ${cancelAmount.toLocaleString("ko-KR")}원이 취소되었습니다.`,
          eventType: "ORDER_CANCELLED",
          refId: o.id,
        });
      }
    }
    return [cr];
  });

  // 2) PG 취소 (무통장은 수동 환불 기록으로 완료). 실패 시 보상 트랜잭션으로 원복
  let res: { cancelTid: string; cancelledAmount: number; raw?: Record<string, unknown> };
  try {
    res =
      pay.method === "BANK_TRANSFER"
        ? { cancelTid: `manual_${Date.now()}`, cancelledAmount: cancelAmount, raw: { manual: true } }
        : await pg.cancel({ tid: pay.pgTid!, amount: cancelAmount, reason: opts.reason });
  } catch (e) {
    await db.transaction(async (tx) => {
      await tx.delete(paymentCancels).where(eq(paymentCancels.id, cancelRow.id));
      await tx
        .update(payments)
        .set({
          status: pay.status, // 원래 상태로 복원
          paidAmount: sql`${payments.paidAmount} + ${cancelAmount}`,
          updatedAt: new Date(),
        })
        .where(eq(payments.id, pay.id));
      if (isFull) {
        await tx
          .update(orders)
          .set({ status: o.status, updatedAt: new Date() })
          .where(eq(orders.id, orderId));
        await tx.insert(orderStatusHistories).values({
          orderId,
          fromStatus: "CANCELLED",
          toStatus: o.status,
          actorId,
          reason: `PG 취소 실패 — 상태 복원`,
        });
      }
    });
    throw e instanceof PaymentServiceError ? e : new PaymentServiceError("PG 취소 실패");
  }

  // 3) PG 취소 TID 기록 — 감사 추적 완결
  await db
    .update(paymentCancels)
    .set({ pgCancelTid: res.cancelTid })
    .where(eq(paymentCancels.id, cancelRow.id));
  return { cancelled: cancelAmount, full: isFull };
}
