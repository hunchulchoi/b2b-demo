import { and, eq } from "drizzle-orm";
import type { Db } from "@/db";
import { carts, cartItems, products } from "@/db/schema";
import { validateQty } from "@/lib/validation";
import { resolvePrice, calcLineAmounts, calcShippingFee, calcShippingVat } from "@/lib/pricing";

export class CartError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CartError";
  }
}

export async function getOrCreateCart(db: Db, memberId: string) {
  const existing = await db.query.carts.findFirst({ where: eq(carts.memberId, memberId) });
  if (existing) return existing;
  const [cart] = await db.insert(carts).values({ memberId }).returning();
  return cart;
}

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

async function upsertCartLine(
  tx: Tx,
  cartId: string,
  product: { id: string; moq: number; orderMultiple: number },
  qty: number,
) {
  const existing = await tx.query.cartItems.findFirst({
    where: and(eq(cartItems.cartId, cartId), eq(cartItems.productId, product.id)),
  });
  const newQty = (existing?.qty ?? 0) + qty;
  validateQty(newQty, product.moq, product.orderMultiple); // 누적 후 재검증 (RULE-M1/M2)

  if (existing) {
    const [updated] = await tx
      .update(cartItems)
      .set({ qty: newQty, updatedAt: new Date() })
      .where(eq(cartItems.id, existing.id))
      .returning();
    return updated;
  }
  const [item] = await tx
    .insert(cartItems)
    .values({ cartId, productId: product.id, qty: newQty })
    .returning();
  return item;
}

async function ensureCart(tx: Tx, memberId: string): Promise<string> {
  const cart = await tx.query.carts.findFirst({ where: eq(carts.memberId, memberId) });
  return cart?.id ?? (await tx.insert(carts).values({ memberId }).returning())[0].id;
}

/** 장바구니 담기 — 동일 상품은 수량 누적 후 MOQ·배수 재검증 (RULE-M1/M2) */
export async function addToCart(db: Db, memberId: string, productId: string, qty: number) {
  const product = await db.query.products.findFirst({
    where: eq(products.id, productId),
  });
  if (!product || product.status !== "ACTIVE") throw new CartError("주문 불가 상품입니다");
  return db.transaction(async (tx) => upsertCartLine(tx, await ensureCart(tx, memberId), product, qty));
}

/** CSV 일괄 담기 — RULE-M4 전체 거부: 한 행이라도 누적 후 위반이면 전부 롤백 */
export async function addToCartMany(
  db: Db,
  memberId: string,
  items: { productId: string; qty: number }[],
) {
  return db.transaction(async (tx) => {
    const cartId = await ensureCart(tx, memberId);
    const results = [];
    for (const it of items) {
      const product = await tx.query.products.findFirst({
        where: eq(products.id, it.productId),
      });
      if (!product || product.status !== "ACTIVE") throw new CartError("주문 불가 상품입니다");
      results.push(await upsertCartLine(tx, cartId, product, it.qty));
    }
    return results;
  });
}

export async function updateCartItemQty(
  db: Db,
  memberId: string,
  itemId: string,
  qty: number,
) {
  const item = await db.query.cartItems.findFirst({ where: eq(cartItems.id, itemId) });
  if (!item) throw new CartError("항목을 찾을 수 없습니다");
  const cart = await db.query.carts.findFirst({ where: eq(carts.id, item.cartId) });
  if (!cart || cart.memberId !== memberId) throw new CartError("권한이 없습니다");
  const product = await db.query.products.findFirst({ where: eq(products.id, item.productId) });
  if (!product) throw new CartError("상품을 찾을 수 없습니다");
  validateQty(qty, product.moq, product.orderMultiple);
  await db.update(cartItems).set({ qty, updatedAt: new Date() }).where(eq(cartItems.id, itemId));
}

export async function removeCartItem(db: Db, memberId: string, itemId: string) {
  const item = await db.query.cartItems.findFirst({ where: eq(cartItems.id, itemId) });
  if (!item) return;
  const cart = await db.query.carts.findFirst({ where: eq(carts.id, item.cartId) });
  if (!cart || cart.memberId !== memberId) throw new CartError("권한이 없습니다");
  await db.delete(cartItems).where(eq(cartItems.id, itemId));
}

export interface CartDetail {
  items: Array<{
    id: string;
    productId: string;
    sku: string;
    name: string;
    unit: string;
    qty: number;
    moq: number;
    orderMultiple: number;
    unitPrice: number;
    taxType: "TAXABLE" | "EXEMPT";
    supplyAmount: number;
    vatAmount: number;
  }>;
  supplyTotal: number;
  vatTotal: number;
  shippingFee: number;
  shippingVat: number;
  grandTotal: number;
}

/** 장바구니 상세 — 계정 해결 단가 기준 라인/합계 금액 */
export async function getCartDetail(
  db: Db,
  memberId: string,
  accountId: string | null,
): Promise<CartDetail> {
  const cart = await db.query.carts.findFirst({ where: eq(carts.memberId, memberId) });
  if (!cart) return { items: [], supplyTotal: 0, vatTotal: 0, shippingFee: 0, shippingVat: 0, grandTotal: 0 };

  const items = await db.query.cartItems.findMany({ where: eq(cartItems.cartId, cart.id) });
  const detail: CartDetail["items"] = [];
  for (const it of items) {
    const p = await db.query.products.findFirst({ where: eq(products.id, it.productId) });
    if (!p) continue;
    const { price } = await resolvePrice(db, accountId, p.id);
    const [amounts] = calcLineAmounts([{ unitPrice: price, qty: it.qty, taxType: p.taxType }]);
    detail.push({
      id: it.id,
      productId: p.id,
      sku: p.sku,
      name: p.name,
      unit: p.unit,
      qty: it.qty,
      moq: p.moq,
      orderMultiple: p.orderMultiple,
      unitPrice: price,
      taxType: p.taxType,
      ...amounts,
    });
  }
  const supplyTotal = detail.reduce((s, i) => s + i.supplyAmount, 0);
  const vatTotal = detail.reduce((s, i) => s + i.vatAmount, 0);
  const shippingFee = await calcShippingFee(db, accountId, supplyTotal);
  return {
    items: detail,
    supplyTotal,
    vatTotal,
    shippingFee,
    shippingVat: calcShippingVat(shippingFee), // RULE-V4: 배송비 별도 과세 10%
    grandTotal: supplyTotal + vatTotal + shippingFee + calcShippingVat(shippingFee),
  };
}
