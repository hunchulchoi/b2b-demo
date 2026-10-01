import { describe, it, expect, beforeAll } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import { createDb } from "@/db";
import {
  accounts,
  cartItems,
  carts,
  members,
  orderItems,
  orders,
  payments,
  products,
  quotes,
} from "@/db/schema";
import { hashPassword } from "@/lib/auth";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import {
  seedCommerceDemo,
  DEMO_ORDERS,
  DEMO_QUOTES,
  DEMO_CART_ITEMS,
} from "@/lib/demo-commerce";

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 8);

let buyer: { id: string; accountId: string };

const SEED_SKUS = [
  "FST-M8-30",
  "FST-NUT-M8",
  "ELC-CBL-25",
  "ELC-BRK-20A",
  "PKG-BOX-M",
  "PKG-TAPE-48",
  "PKG-LABEL-A7",
];

async function ensureMember(presetId: "buyer" | "admin") {
  const preset = DEMO_ACCOUNTS.find((a) => a.id === presetId)!;
  let mem = await db.query.members.findFirst({ where: eq(members.email, preset.email) });
  if (mem) return mem;
  let accountId: string | null = null;
  if (preset.businessNumber) {
    let acc = await db.query.accounts.findFirst({
      where: eq(accounts.businessNumber, preset.businessNumber),
    });
    if (!acc) {
      [acc] = await db
        .insert(accounts)
        .values({
          name: preset.companyName,
          businessNumber: preset.businessNumber,
          representative: preset.representative ?? "대표자",
          status: "APPROVED",
        })
        .returning();
    }
    accountId = acc.id;
  }
  [mem] = await db
    .insert(members)
    .values({
      accountId,
      email: preset.email,
      passwordHash: hashPassword(preset.password),
      name: preset.roleTitle,
      role: preset.role,
      status: "APPROVED",
    })
    .returning();
  return mem;
}

beforeAll(async () => {
  const b = await ensureMember("buyer");
  await ensureMember("admin");
  buyer = { id: b.id, accountId: b.accountId! };
  // 데모 상품 픽스처 — 없는 SKU만 생성
  const existing = await db.query.products.findMany({
    where: inArray(products.sku, [...SEED_SKUS]),
  });
  const have = new Set(existing.map((p) => p.sku));
  for (const sku of SEED_SKUS) {
    if (have.has(sku)) continue;
    await db.insert(products).values({
      sku,
      name: `데모상품 ${sku}`,
      basePrice: 1000,
      moq: 1,
      orderMultiple: 1,
    });
  }
});

describe("커머스 데모 시드 (seedCommerceDemo)", () => {
  it("장바구니·주문·견적 데모 데이터를 생성한다", async () => {
    await seedCommerceDemo(db);

    // 주문 3건 — 각 상태 다양성 확인
    const ords = await db.query.orders.findMany({
      where: and(
        eq(orders.accountId, buyer.accountId),
        inArray(
          orders.idempotencyKey,
          DEMO_ORDERS.map((o) => o.key),
        ),
      ),
    });
    expect(ords.length).toBe(DEMO_ORDERS.length);
    const statuses = ords.map((o) => o.status);
    expect(statuses).toContain("DELIVERED");
    expect(statuses).toContain("SHIPPED");
    expect(statuses).toContain("PAYMENT_PENDING");

    // 주문 라인 + 결제 레코드 존재
    for (const o of ords) {
      const items = await db.query.orderItems.findMany({
        where: eq(orderItems.orderId, o.id),
      });
      expect(items.length, `${o.orderNo} 라인 누락`).toBeGreaterThan(0);
      const pay = await db.query.payments.findFirst({ where: eq(payments.orderId, o.id) });
      expect(pay).toBeTruthy();
      if (o.status !== "PAYMENT_PENDING") expect(pay!.status).toBe("PAID");
    }

    // 견적 2건 — 발행 1 + 검토중 1
    const qs = await db.query.quotes.findMany({
      where: and(
        eq(quotes.accountId, buyer.accountId),
        inArray(
          quotes.requestNote,
          DEMO_QUOTES.map((q) => q.note),
        ),
      ),
    });
    expect(qs.length).toBe(DEMO_QUOTES.length);
    const qStatuses = qs.map((q) => q.status);
    expect(qStatuses).toContain("ISSUED");
    expect(qStatuses).toContain("REQUESTED");
    const issued = qs.find((q) => q.status === "ISSUED")!;
    expect(issued.issuedBy).toBeTruthy();
    expect(issued.validUntil).toBeTruthy();

    // 장바구니 잔여 품목
    const cart = await db.query.carts.findFirst({ where: eq(carts.memberId, buyer.id) });
    expect(cart).toBeTruthy();
    const cartRows = await db.query.cartItems.findMany({
      where: eq(cartItems.cartId, cart!.id),
    });
    const cartProductIds = new Set(cartRows.map((c) => c.productId));
    for (const [sku, qty] of DEMO_CART_ITEMS) {
      const p = await db.query.products.findFirst({ where: eq(products.sku, sku) });
      expect(cartProductIds.has(p!.id), `장바구니 누락: ${sku}`).toBe(true);
      const row = cartRows.find((c) => c.productId === p!.id)!;
      expect(row.qty).toBe(qty);
    }
  });

  it("재실행해도 중복·수량 누적되지 않는다 (멱등)", async () => {
    const countOrders = () =>
      db.query.orders.findMany({
        where: and(
          eq(orders.accountId, buyer.accountId),
          inArray(
            orders.idempotencyKey,
            DEMO_ORDERS.map((o) => o.key),
          ),
        ),
      });
    const countQuotes = () =>
      db.query.quotes.findMany({
        where: and(
          eq(quotes.accountId, buyer.accountId),
          inArray(
            quotes.requestNote,
            DEMO_QUOTES.map((q) => q.note),
          ),
        ),
      });
    const cart = await db.query.carts.findFirst({ where: eq(carts.memberId, buyer.id) });
    const cartQtys = async () =>
      (
        await db.query.cartItems.findMany({ where: eq(cartItems.cartId, cart!.id) })
      ).reduce((s, c) => s + c.qty, 0);

    const before = { o: (await countOrders()).length, q: (await countQuotes()).length, c: await cartQtys() };
    await seedCommerceDemo(db);
    const after = { o: (await countOrders()).length, q: (await countQuotes()).length, c: await cartQtys() };
    expect(after).toEqual(before);
  });
});
