import { and, eq, gte, sql } from "drizzle-orm";
import type { Db } from "@/db";
import {
  orders,
  orderItems,
  orderStatusHistories,
  quotes,
  quoteItems,
  quoteStatusHistories,
  cartItems,
  carts,
  members,
  products,
  payments,
  settings,
} from "@/db/schema";
import { getCartDetail } from "@/lib/services/cart";
import { canTransitionOrder, canTransitionQuote } from "@/lib/state-machine";
import { nextDocNo } from "@/lib/docno";
import { enqueueEmail } from "@/lib/services/notify";
import { assertCreditAvailable, CreditError } from "@/lib/services/credit";
import { formatKSTDateTime } from "@/lib/format-date";

export class OrderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OrderError";
  }
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

function todayCompact(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10).replace(/-/g, "");
}


/** 멱등 조회 — RULE-Q4: 동일 키 재요청은 기존 주문 반환. 타 거래처 키는 노출 금지 (RULE-Q5) */
async function findByIdempotency(db: Db, key: string | null | undefined, accountId: string) {
  if (!key) return null;
  const found = await db.query.orders.findFirst({ where: eq(orders.idempotencyKey, key) });
  if (found && found.accountId !== accountId)
    throw new OrderError("이미 사용된 멱등키입니다");
  return found;
}

/** 동시 요청으로 idempotency_key 유니크 충돌 시, 커밋된 기존 주문 재조회 (RULE-Q4) */
function isIdempotencyConflict(e: unknown): boolean {
  const cause = (e as { cause?: { code?: string; constraint_name?: string } })?.cause;
  const code = cause?.code ?? (e as { code?: string })?.code;
  const constraint = cause?.constraint_name ?? (e as { constraint_name?: string })?.constraint_name;
  return code === "23505" && (constraint ?? "").includes("idempotency");
}

async function bankTransferHours(tx: Tx): Promise<number> {
  const row = await tx.query.settings.findFirst({
    where: eq(settings.key, "payment.bank_transfer_hours"),
  });
  return typeof row?.value === "number" ? row.value : 48;
}

interface ItemSnapshot {
  productId: string;
  sku: string;
  productName: string;
  unit: string;
  qty: number;
  unitPrice: number;
  taxType: "TAXABLE" | "EXEMPT";
  supplyAmount: number;
  vatAmount: number;
}

async function insertOrderItems(tx: Tx, orderId: string, items: ItemSnapshot[]) {
  for (const it of items) {
    const p = await tx.query.products.findFirst({ where: eq(products.id, it.productId) });
    if (!p) throw new OrderError("상품을 찾을 수 없습니다");
    await tx.insert(orderItems).values({
      orderId,
      productId: it.productId,
      sku: it.sku,
      productName: it.productName,
      unit: it.unit,
      qty: it.qty,
      unitPrice: it.unitPrice,
      taxType: it.taxType,
      supplyAmount: it.supplyAmount,
      vatAmount: it.vatAmount,
      moq: p.moq,
      orderMultiple: p.orderMultiple,
      stockCheckFlag: it.qty > p.stockQty, // RULE-M5
    });
  }
}

export interface CreateOrderOptions {
  paymentMethod?: "BANK_TRANSFER" | "CARD" | "VIRTUAL_ACCOUNT" | "NET_TERMS";
  idempotencyKey?: string;
  recipientName?: string;
  recipientPhone?: string;
  shippingAddress?: string;
  deliveryMemo?: string;
}

/** 장바구니 → 주문 (불변 스냅샷 생성) */
export async function createOrderFromCart(
  db: Db,
  memberId: string,
  accountId: string | null,
  opts: CreateOrderOptions = {},
) {
  if (!accountId) throw new OrderError("거래처 계정이 필요합니다");
  const existing = await findByIdempotency(db, opts.idempotencyKey, accountId);
  if (existing) return existing;

  const detail = await getCartDetail(db, memberId, accountId);
  if (detail.items.length === 0) throw new OrderError("장바구니가 비어 있습니다");

  const method = opts.paymentMethod ?? "BANK_TRANSFER";
  const pending = method === "BANK_TRANSFER" || method === "VIRTUAL_ACCOUNT";

  try {
    return await db.transaction(async (tx) => {
    // M3-6: 후불 — TX 안에서 계정 행 락 후 여신 한도 재검사 (동시 주문 초과 방지)
    let termDays: number | null = null;
    if (method === "NET_TERMS") {
      try {
        termDays = (await assertCreditAvailable(tx as unknown as Db, accountId, detail.grandTotal)).termDays;
      } catch (e) {
        if (e instanceof CreditError) throw new OrderError(e.message);
        throw e;
      }
    }
    const dueHours = await bankTransferHours(tx);
    const orderNo = await nextDocNo(tx, "order");
    const [o] = await tx
      .insert(orders)
      .values({
        orderNo,
        accountId,
        memberId,
        status: pending ? "PAYMENT_PENDING" : "CREATED",
        paymentMethod: method,
        idempotencyKey: opts.idempotencyKey ?? null,
        supplyTotal: detail.supplyTotal,
        vatTotal: detail.vatTotal,
        shippingFee: detail.shippingFee,
        shippingVat: detail.shippingVat,
        grandTotal: detail.grandTotal,
        paymentDueAt: pending
          ? new Date(Date.now() + dueHours * 3600_000)
          : termDays != null
            ? new Date(Date.now() + termDays * 86400_000)
            : null,
        recipientName: opts.recipientName ?? null,
        recipientPhone: opts.recipientPhone ?? null,
        shippingAddress: opts.shippingAddress ?? null,
        deliveryMemo: opts.deliveryMemo ?? null,
      })
      .returning();

    await insertOrderItems(
      tx,
      o.id,
      detail.items.map((it) => ({ ...it, productName: it.name })),
    );
    await tx.insert(orderStatusHistories).values({
      orderId: o.id,
      fromStatus: null,
      toStatus: o.status,
      actorId: memberId,
    });
    await tx.insert(payments).values({
      orderId: o.id,
      method,
      status: "PENDING",
      amount: o.grandTotal,
    });

    const cart = await tx.query.carts.findFirst({ where: eq(carts.memberId, memberId) });
    if (cart) await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));
    await enqueueEmail(tx, {
      memberId,
      eventType: "ORDER_CREATED",
      refId: o.id,
      subject: `[B2B] 주문 ${o.orderNo} 접수`,
      body: `주문 ${o.orderNo}가 접수되었습니다. 합계 ${o.grandTotal.toLocaleString("ko-KR")}원.${
        pending && o.paymentDueAt ? ` 입금기한(KST): ${formatKSTDateTime(o.paymentDueAt)}` : ""
      }`,
    });
    return o;
    });
  } catch (e) {
    // 동시 요청 유니크 충돌 → 커밋된 기존 주문 반환 (RULE-Q4)
    if (isIdempotencyConflict(e) && opts.idempotencyKey) {
      const found = await findByIdempotency(db, opts.idempotencyKey, accountId);
      if (found) return found;
    }
    throw e;
  }
}

/** 확정 견적 → 주문 전환 (SM-C6: 견적당 1회, 조건부 UPDATE) */
export async function createOrderFromQuote(
  db: Db,
  quoteId: string,
  memberId: string,
  opts: { idempotencyKey?: string; paymentMethod?: CreateOrderOptions["paymentMethod"] } = {},
) {
  const mem = await db.query.members.findFirst({ where: eq(members.id, memberId) });
  if (!mem?.accountId) throw new OrderError("거래처 계정이 필요합니다");
  const existing = await findByIdempotency(db, opts.idempotencyKey, mem.accountId);
  if (existing) return existing;

  const q0 = await db.query.quotes.findFirst({ where: eq(quotes.id, quoteId) });
  if (!q0) throw new OrderError("견적을 찾을 수 없습니다");
  if (q0.accountId !== mem.accountId) throw new OrderError("권한이 없습니다"); // RULE-Q5

  // AC-17: 유효기간 경과 — 만료 전이를 별도 커밋으로 남긴다
  if (q0.status === "ISSUED" && q0.validUntil) {
    const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
    if (q0.validUntil < today) {
      const expired = await db.transaction(async (tx) => {
        const [updated] = await tx
          .update(quotes)
          .set({ status: "EXPIRED", updatedAt: new Date() })
          .where(and(eq(quotes.id, quoteId), eq(quotes.status, "ISSUED")))
          .returning();
        if (!updated) return false;
        await tx.insert(quoteStatusHistories).values({
          quoteId,
          fromStatus: "ISSUED",
          toStatus: "EXPIRED",
          reason: "유효기간 경과 — 전환 시도 시점 만료",
        });
        return true;
      });
      if (!expired) throw new OrderError("견적 상태가 변경되었습니다. 다시 조회해 주세요");
      throw new OrderError("견적 유효기간이 만료되었습니다");
    }
  }

  const method = opts.paymentMethod ?? "BANK_TRANSFER";
  const pending = method === "BANK_TRANSFER" || method === "VIRTUAL_ACCOUNT";

  try {
    return await db.transaction(async (tx) => {
    const q = await tx.query.quotes.findFirst({ where: eq(quotes.id, quoteId) });
    if (!q) throw new OrderError("견적을 찾을 수 없습니다");
    if (q.status !== "ISSUED") throw new OrderError(`전환 불가 상태입니다 (${q.status})`);

    const items = await tx.query.quoteItems.findMany({ where: eq(quoteItems.quoteId, quoteId) });
    if (items.length === 0) throw new OrderError("견적 라인이 없습니다");

    let termDays: number | null = null;
    if (method === "NET_TERMS") {
      try {
        termDays = (await assertCreditAvailable(tx as unknown as Db, q.accountId, q.grandTotal)).termDays;
      } catch (e) {
        if (e instanceof CreditError) throw new OrderError(e.message);
        throw e;
      }
    }
    const dueHours = await bankTransferHours(tx);
    const orderNo = await nextDocNo(tx, "order");
    const [o] = await tx
      .insert(orders)
      .values({
        orderNo,
        accountId: q.accountId,
        memberId,
        quoteId,
        status: pending ? "PAYMENT_PENDING" : "CREATED",
        paymentMethod: method,
        paymentDueAt: pending
          ? new Date(Date.now() + dueHours * 3600_000)
          : termDays != null ? new Date(Date.now() + termDays * 86400_000) : null,
        idempotencyKey: opts.idempotencyKey ?? null,
        supplyTotal: q.supplyTotal,
        vatTotal: q.vatTotal,
        shippingFee: q.shippingFee ?? 0,
        shippingVat: q.shippingVat,
        grandTotal: q.grandTotal,
      })
      .returning();

    await insertOrderItems(tx, o.id, items);
    await tx.insert(payments).values({ orderId: o.id, method, status: "PENDING", amount: o.grandTotal });

    // SM-C6: ISSUED→CONVERTED 조건부 갱신 — 이미 전환됐으면 0행
    const [conv] = await tx
      .update(quotes)
      .set({ status: "CONVERTED", updatedAt: new Date() })
      .where(and(eq(quotes.id, quoteId), eq(quotes.status, "ISSUED")))
      .returning();
    if (!conv) throw new OrderError("이미 전환된 견적입니다");

    await tx.insert(quoteStatusHistories).values({
      quoteId,
      fromStatus: "ISSUED",
      toStatus: "CONVERTED",
      actorId: memberId,
      reason: `주문 ${o.orderNo} 전환`,
    });
    await tx.insert(orderStatusHistories).values({
      orderId: o.id,
      fromStatus: null,
      toStatus: o.status,
      actorId: memberId,
      reason: `견적 ${q.quoteNo} 전환`,
    });
    return o;
    });
  } catch (e) {
    if (isIdempotencyConflict(e) && opts.idempotencyKey) {
      const found = await findByIdempotency(db, opts.idempotencyKey, mem.accountId);
      if (found) return found;
    }
    throw e;
  }
}

export { canTransitionOrder, canTransitionQuote };
