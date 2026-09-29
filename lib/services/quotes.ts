import { and, eq, gte, sql } from "drizzle-orm";
import type { Db } from "@/db";
import {
  quotes,
  quoteItems,
  quoteStatusHistories,
  cartItems,
  carts,
  settings,
} from "@/db/schema";
import { getCartDetail } from "@/lib/services/cart";
import { calcLineAmounts, calcShippingFee, calcShippingVat } from "@/lib/pricing";
import { canTransitionQuote } from "@/lib/state-machine";
import { nextDocNo } from "@/lib/docno";
import { enqueueEmail } from "@/lib/services/notify";

export class QuoteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QuoteError";
  }
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

function todayCompact(d = new Date()): string {
  const kst = new Date(d.getTime() + 9 * 3600_000);
  return kst.toISOString().slice(0, 10).replace(/-/g, "");
}


/** 장바구니 → 견적 요청(RFQ). 라인은 요청 시점 해결 단가 스냅샷. 제출 후 카트 비움 */
export async function submitQuoteFromCart(
  db: Db,
  memberId: string,
  accountId: string | null,
  note?: string,
) {
  if (!accountId) throw new QuoteError("거래처 계정이 필요합니다");
  const detail = await getCartDetail(db, memberId, accountId);
  if (detail.items.length === 0) throw new QuoteError("장바구니가 비어 있습니다");

  return db.transaction(async (tx) => {
    const quoteNo = await nextDocNo(tx, "quote");
    const [q] = await tx
      .insert(quotes)
      .values({
        quoteNo,
        accountId,
        memberId,
        status: "REQUESTED",
        requestNote: note ?? null,
        supplyTotal: detail.supplyTotal,
        vatTotal: detail.vatTotal,
        shippingVat: detail.shippingVat,
        grandTotal: detail.grandTotal,
        shippingFee: detail.shippingFee,
      })
      .returning();

    for (const it of detail.items) {
      await tx.insert(quoteItems).values({
        quoteId: q.id,
        productId: it.productId,
        sku: it.sku,
        productName: it.name,
        unit: it.unit,
        qty: it.qty,
        unitPrice: it.unitPrice,
        taxType: it.taxType,
        supplyAmount: it.supplyAmount,
        vatAmount: it.vatAmount,
      });
    }
    await tx.insert(quoteStatusHistories).values({
      quoteId: q.id,
      fromStatus: null,
      toStatus: "REQUESTED",
      actorId: memberId,
    });

    const cart = await tx.query.carts.findFirst({ where: eq(carts.memberId, memberId) });
    if (cart) await tx.delete(cartItems).where(eq(cartItems.cartId, cart.id));
    return q;
  });
}

export interface IssueQuoteInput {
  lines: { quoteItemId: string; unitPrice: number }[]; // 관리자 조정 단가
  shippingFee?: number | null; // RULE-S4 수동 override
  shippingFeeReason?: string;
  validDays?: number;
  adminNote?: string;
}

/** 관리자 견적 발행 — REQUESTED→ISSUED, 라인 단가 확정 스냅샷·합계·유효기간 */
export async function issueQuote(
  db: Db,
  quoteId: string,
  adminId: string,
  input: IssueQuoteInput,
) {
  return db.transaction(async (tx) => {
    const q = await tx.query.quotes.findFirst({ where: eq(quotes.id, quoteId) });
    if (!q) throw new QuoteError("견적을 찾을 수 없습니다");
    if (!canTransitionQuote(q.status, "ISSUED"))
      throw new QuoteError(`발행 불가 상태입니다 (${q.status})`); // SM-C1

    // 라인 단가 조정 → 금액 재계산
    for (const line of input.lines) {
      const item = await tx.query.quoteItems.findFirst({
        where: and(eq(quoteItems.id, line.quoteItemId), eq(quoteItems.quoteId, quoteId)),
      });
      if (!item) throw new QuoteError("견적 라인을 찾을 수 없습니다");
      if (!Number.isInteger(line.unitPrice) || line.unitPrice < 0)
        throw new QuoteError("단가는 0 이상 정수입니다");
      const [{ supplyAmount, vatAmount }] = calcLineAmounts([
        { unitPrice: line.unitPrice, qty: item.qty, taxType: item.taxType },
      ]);
      await tx
        .update(quoteItems)
        .set({ unitPrice: line.unitPrice, supplyAmount, vatAmount })
        .where(eq(quoteItems.id, item.id));
    }

    const items = await tx.query.quoteItems.findMany({
      where: eq(quoteItems.quoteId, quoteId),
    });
    const supplyTotal = items.reduce((s, i) => s + i.supplyAmount, 0);
    const vatTotal = items.reduce((s, i) => s + i.vatAmount, 0);
    const shippingFee =
      input.shippingFee ?? (await calcShippingFee(db, q.accountId, supplyTotal));

    const validDays =
      input.validDays ??
      ((await tx.query.settings.findFirst({ where: eq(settings.key, "quote.valid_days") }))
        ?.value as number | undefined) ??
      14;
    const validUntil = new Date(Date.now() + 9 * 3600_000 + validDays * 86400_000).toISOString().slice(0, 10);

    const [updated] = await tx
      .update(quotes)
      .set({
        status: "ISSUED",
        shippingFee,
        shippingFeeReason: input.shippingFeeReason ?? null,
        adminNote: input.adminNote ?? null,
        validUntil,
        supplyTotal,
        vatTotal,
        shippingVat: calcShippingVat(shippingFee),
        grandTotal: supplyTotal + vatTotal + shippingFee + calcShippingVat(shippingFee),
        issuedBy: adminId,
        issuedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(and(eq(quotes.id, quoteId), eq(quotes.status, "REQUESTED")))
      .returning();
    if (!updated) throw new QuoteError("동시 처리 충돌 — 상태가 변경되었습니다"); // SM-C7
    await tx.insert(quoteStatusHistories).values({
      quoteId,
      fromStatus: "REQUESTED",
      toStatus: "ISSUED",
      actorId: adminId,
    });
    await enqueueEmail(tx, {
      memberId: q.memberId,
      eventType: "QUOTE_ISSUED",
      refId: quoteId,
      subject: `[B2B] 견적서 ${q.quoteNo} 발행`,
      body: `견적서 ${q.quoteNo}가 발행되었습니다. 합계 ${updated.grandTotal.toLocaleString("ko-KR")}원, 유효기간 ${validUntil}.`,
    });
    return updated;
  });
}
