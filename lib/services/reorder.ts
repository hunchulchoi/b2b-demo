import { eq } from "drizzle-orm";
import type { Db } from "@/db";
import { orders, orderItems, members, products } from "@/db/schema";
import { addToCart } from "@/lib/services/cart";
import { QtyError } from "@/lib/validation";

export class ReorderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ReorderError";
  }
}

export interface ReorderResult {
  added: { productId: string; qty: number }[];
  skipped: { productId: string; sku: string; reason: string }[];
}

/**
 * 원클릭 재주문 — 과거 주문의 스냅샷 라인을 현재 상품 규칙으로 재검증해 카트에 담는다.
 * 단가는 주문 확정가가 아닌 현재 해결 단가가 적용된다(카트가 재계산).
 */
export async function reorder(db: Db, memberId: string, orderId: string): Promise<ReorderResult> {
  const mem = await db.query.members.findFirst({ where: eq(members.id, memberId) });
  if (!mem?.accountId) throw new ReorderError("거래처 계정이 필요합니다");
  const o = await db.query.orders.findFirst({ where: eq(orders.id, orderId) });
  if (!o || o.accountId !== mem.accountId) throw new ReorderError("주문을 찾을 수 없습니다"); // RULE-Q5

  const items = await db.query.orderItems.findMany({ where: eq(orderItems.orderId, orderId) });
  const result: ReorderResult = { added: [], skipped: [] };
  for (const it of items) {
    const p = await db.query.products.findFirst({ where: eq(products.id, it.productId) });
    if (!p || p.status !== "ACTIVE") {
      result.skipped.push({ productId: it.productId, sku: it.sku, reason: "단종/판매중지 상품" });
      continue;
    }
    try {
      await addToCart(db, memberId, it.productId, it.qty);
      result.added.push({ productId: it.productId, qty: it.qty });
    } catch (e) {
      const reason = e instanceof QtyError ? e.message : "현재 규칙으로 주문 불가";
      result.skipped.push({ productId: it.productId, sku: it.sku, reason });
    }
  }
  return result;
}
