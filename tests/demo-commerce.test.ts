import { describe, it, expect, beforeAll } from "vitest";
import { and, eq, inArray } from "drizzle-orm";
import { createDb } from "@/db";
import {
  accounts,
  emailOutbox,
  cartItems,
  carts,
  members,
  orderItems,
  orders,
  orderStatusHistories,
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
    const pendingDemo = ords.find((o) => o.idempotencyKey === "demo-order-pending")!;
    expect(["PAYMENT_PENDING", "CANCELLED"]).toContain(pendingDemo.status);
    if (pendingDemo.status === "PAYMENT_PENDING") {
      expect(pendingDemo.paymentDueAt!.getTime()).toBeGreaterThanOrEqual(Date.now());
    }

    // 주문 라인 + 결제 레코드 존재
    for (const o of ords) {
      const items = await db.query.orderItems.findMany({
        where: eq(orderItems.orderId, o.id),
      });
      expect(items.length, `${o.orderNo} 라인 누락`).toBeGreaterThan(0);
      const pay = await db.query.payments.findFirst({ where: eq(payments.orderId, o.id) });
      expect(pay).toBeTruthy();
      expect(pay!.status).toBe(
        o.status === "PAYMENT_PENDING" ? "PENDING" : o.status === "CANCELLED" ? "CANCELLED" : "PAID",
      );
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

  it("만료 데모 주문·결제·이력을 갱신하고 재실행해도 기한과 이력을 보존한다", async () => {
    // 테스트 변경은 모두 롤백하여 실제 데모 주문의 운영 상태를 보존한다.
    const rollback = new Error("expiry test rollback");
    await expect(db.transaction(async (tx) => {
      const demo = await tx.query.orders.findFirst({
        where: and(eq(orders.accountId, buyer.accountId), eq(orders.idempotencyKey, "demo-order-pending")),
      });
      expect(demo).toBeTruthy();
      const dueAt = new Date(Date.now() - 60_000);
      await tx.update(orders).set({ status: "PAYMENT_PENDING", paymentDueAt: dueAt }).where(eq(orders.id, demo!.id));
      await tx.update(payments).set({ status: "PENDING", cancelledAt: null }).where(eq(payments.orderId, demo!.id));
      const emailBefore = await tx.query.emailOutbox.findMany({ where: and(eq(emailOutbox.refId, demo!.id), eq(emailOutbox.eventType, "ORDER_AUTO_CANCELLED")) });
      const historiesBefore = await tx.query.orderStatusHistories.findMany({ where: eq(orderStatusHistories.orderId, demo!.id) });

      await seedCommerceDemo(tx as unknown as typeof db);
      const after = await tx.query.orders.findFirst({ where: eq(orders.id, demo!.id) });
      const pay = await tx.query.payments.findFirst({ where: eq(payments.orderId, demo!.id) });
      expect(after?.status).toBe("CANCELLED");
      expect(after?.paymentDueAt).toEqual(dueAt);
      expect(pay?.status).toBe("CANCELLED");
      expect(pay?.cancelledAt).toBeInstanceOf(Date);
      const histories = await tx.query.orderStatusHistories.findMany({ where: eq(orderStatusHistories.orderId, demo!.id) });
      expect(histories).toHaveLength(historiesBefore.length + 1);
      const emails = await tx.query.emailOutbox.findMany({ where: and(eq(emailOutbox.refId, demo!.id), eq(emailOutbox.eventType, "ORDER_AUTO_CANCELLED")) });
      expect(emails).toHaveLength(emailBefore.length + 1);
      expect(histories.some((h) => h.fromStatus === "PAYMENT_PENDING" && h.toStatus === "CANCELLED")).toBe(true);

      await seedCommerceDemo(tx as unknown as typeof db);
      expect(await tx.query.orders.findFirst({ where: eq(orders.id, demo!.id) })).toEqual(after);
      expect(await tx.query.payments.findFirst({ where: eq(payments.orderId, demo!.id) })).toEqual(pay);
      expect(await tx.query.orderStatusHistories.findMany({ where: eq(orderStatusHistories.orderId, demo!.id) })).toHaveLength(histories.length);
      expect(await tx.query.emailOutbox.findMany({ where: and(eq(emailOutbox.refId, demo!.id), eq(emailOutbox.eventType, "ORDER_AUTO_CANCELLED")) })).toHaveLength(emails.length);
      throw rollback;
    })).rejects.toBe(rollback);
  });
});
