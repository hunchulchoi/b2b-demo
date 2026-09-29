import { describe, it, expect, beforeAll } from "vitest";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { members, products, orderItems } from "@/db/schema";
import { registerCompany, approveMember } from "@/lib/services/registration";
import { addToCart, getCartDetail } from "@/lib/services/cart";
import { createOrderFromCart } from "@/lib/services/orders";
import { reorder, ReorderError } from "@/lib/services/reorder";
import { hashPassword } from "@/lib/auth";

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 8);

let memberId: string;
let accountId: string;
let productA: string;
let productB: string;

async function makeOrder() {
  await addToCart(db, memberId, productA, 10);
  await addToCart(db, memberId, productB, 4);
  return createOrderFromCart(db, memberId, accountId, {
    paymentMethod: "BANK_TRANSFER",
    idempotencyKey: `ro-${uniq()}`,
  });
}

beforeAll(async () => {
  const u = uniq();
  const r = await registerCompany(db, {
    companyName: `재주문사-${u}`,
    businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
    representative: "대표",
    memberName: "담당",
    email: `ro-${u}@test.com`,
    password: "password123",
  });
  const [admin] = await db
    .insert(members)
    .values({
      email: `adm-ro-${u}@test.com`,
      passwordHash: hashPassword("admin1234"),
      name: "관리자",
      role: "SUPER_ADMIN",
      status: "APPROVED",
    })
    .returning();
  await approveMember(db, r.memberId, admin.id);
  memberId = r.memberId;
  accountId = r.accountId;

  const [a] = await db
    .insert(products)
    .values({ sku: `RO-A-${u}`, name: "재주문A", basePrice: 1000, moq: 10, orderMultiple: 5 })
    .returning();
  const [b] = await db
    .insert(products)
    .values({ sku: `RO-B-${u}`, name: "재주문B", basePrice: 500, moq: 1, orderMultiple: 1 })
    .returning();
  productA = a.id;
  productB = b.id;
});

describe("원클릭 재주문 (M2-3)", () => {
  it("과거 주문 라인을 현재 규칙으로 재검증해 카트에 담는다", async () => {
    const o = await makeOrder();
    const r = await reorder(db, memberId, o.id);
    expect(r.added.length).toBe(2);
    expect(r.skipped).toEqual([]);

    const cart = await getCartDetail(db, memberId, accountId);
    const a = cart.items.find((i) => i.productId === productA);
    expect(a?.qty).toBe(10);
    expect(a?.unitPrice).toBe(1000); // 현재 해결 단가 기준
  });

  it("단종(DISCONTINUED) 상품은 건너뛰고 skipped에 보고", async () => {
    const o = await makeOrder();
    await db.update(products).set({ status: "DISCONTINUED" }).where(eq(products.id, productB));
    const r = await reorder(db, memberId, o.id);
    expect(r.added.length).toBe(1);
    expect(r.skipped[0].reason).toContain("단종");
    await db.update(products).set({ status: "ACTIVE" }).where(eq(products.id, productB));
  });

  it("MOQ가 상향 변경되면 기존 수량으로 못 담으면 skipped", async () => {
    const o = await makeOrder();
    await db
      .update(products)
      .set({ moq: 100, orderMultiple: 50 })
      .where(eq(products.id, productA));
    const r = await reorder(db, memberId, o.id);
    expect(r.skipped.some((s) => s.productId === productA)).toBe(true);
    await db.update(products).set({ moq: 10, orderMultiple: 5 }).where(eq(products.id, productA));
  });

  it("타 거래처 주문은 재주문 불가 (RULE-Q5)", async () => {
    const o = await makeOrder();
    const r2 = await registerCompany(db, {
      companyName: `타사-${uniq()}`,
      businessNumber: String(Math.floor(Math.random() * 9e9) + 1e9),
      representative: "대표",
      memberName: "담당",
      email: `ro2-${uniq()}@test.com`,
      password: "password123",
    });
    await expect(reorder(db, r2.memberId, o.id)).rejects.toThrow(ReorderError);
  });
});
