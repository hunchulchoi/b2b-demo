import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { accounts, members, products, cartItems, carts } from "@/db/schema";
import { validateQty, QtyError } from "@/lib/validation";
import { addToCart, getCartDetail, removeCartItem } from "@/lib/services/cart";
import { hashPassword } from "@/lib/auth";

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 8);

describe("MOQ·배수 검증 (RULE-M1/M2)", () => {
  it("AC-12 moq=10 multiple=5, 수량 10 → 정상", () => {
    expect(() => validateQty(10, 10, 5)).not.toThrow();
  });
  it("AC-13 moq=10 multiple=5, 수량 12 → 배수 위반", () => {
    expect(() => validateQty(12, 10, 5)).toThrow(QtyError);
  });
  it("AC-14 moq=12 multiple=5, 수량 12 → 배수 위반 (유효 최소 15)", () => {
    expect(() => validateQty(12, 12, 5)).toThrow(QtyError);
    expect(() => validateQty(15, 12, 5)).not.toThrow();
  });
  it("AC-15 moq=10, 수량 5 → MOQ 미만", () => {
    expect(() => validateQty(5, 10, 5)).toThrow(QtyError);
  });
  it("수량은 양의 정수", () => {
    expect(() => validateQty(0, 1, 1)).toThrow(QtyError);
    expect(() => validateQty(1.5, 1, 1)).toThrow(QtyError);
  });
});

describe("장바구니 (M2-1)", () => {
  let memberId: string;
  let accountId: string;
  let productA: string;
  let productB: string;

  beforeAll(async () => {
    const u = uniq();
    const [acc] = await db
      .insert(accounts)
      .values({
        name: `카트사-${u}`,
        businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
        representative: "대표",
        status: "APPROVED",
      })
      .returning();
    accountId = acc.id;
    const [m] = await db
      .insert(members)
      .values({
        accountId,
        email: `cart-${u}@test.com`,
        passwordHash: hashPassword("pw123456"),
        name: "구매자",
        role: "BUYER",
        status: "APPROVED",
      })
      .returning();
    memberId = m.id;

    const [a] = await db
      .insert(products)
      .values({ sku: `CART-A-${u}`, name: "상품A", basePrice: 1000, moq: 10, orderMultiple: 5 })
      .returning();
    const [b] = await db
      .insert(products)
      .values({ sku: `CART-B-${u}`, name: "상품B", basePrice: 2000, moq: 1, orderMultiple: 1 })
      .returning();
    productA = a.id;
    productB = b.id;
  });

  it("유효 수량 담기 + MOQ 위반 거부", async () => {
    const item = await addToCart(db, memberId, productA, 10);
    expect(item.qty).toBe(10);
    await expect(addToCart(db, memberId, productA, 12)).rejects.toThrow(QtyError);
  });

  it("동일 상품 재담기는 수량 누적 후 재검증", async () => {
    await addToCart(db, memberId, productB, 3);
    const again = await addToCart(db, memberId, productB, 2);
    expect(again.qty).toBe(5);
  });

  it("누적 결과가 배수 위반이면 거부", async () => {
    // productA: moq10/mult5 — 현재 10, +2 하면 12 → 위반
    await expect(addToCart(db, memberId, productA, 2)).rejects.toThrow(QtyError);
  });

  it("장바구니 상세는 해결 단가와 라인 금액을 포함", async () => {
    const detail = await getCartDetail(db, memberId, accountId);
    expect(detail.items.length).toBe(2);
    const a = detail.items.find((i) => i.productId === productA);
    expect(a?.unitPrice).toBe(1000);
    expect(a?.supplyAmount).toBe(10000);
    expect(detail.supplyTotal).toBe(10000 + 2000 * 5);
    expect(detail.vatTotal).toBe(1000 + 1000);
    expect(detail.grandTotal).toBe(detail.supplyTotal + detail.vatTotal + detail.shippingFee + detail.shippingVat); // RULE-V4
  });

  it("항목 삭제", async () => {
    const detail = await getCartDetail(db, memberId, accountId);
    await removeCartItem(db, memberId, detail.items[0].id);
    const after = await getCartDetail(db, memberId, accountId);
    expect(after.items.length).toBe(1);
  });
});
