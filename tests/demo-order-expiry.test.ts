import { afterEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import type { Db } from "@/db";
import { enqueueEmail } from "@/lib/services/notify";
import { orders, payments, orderStatusHistories } from "@/db/schema";
import { DEMO_ORDERS, DEMO_QUOTES, DEMO_CART_ITEMS, seedCommerceDemo } from "@/lib/demo-commerce";

vi.mock("@/lib/services/notify", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/lib/services/cart", () => ({ addToCart: vi.fn() }));
vi.mock("@/lib/services/orders", () => ({ createOrderFromCart: vi.fn() }));
vi.mock("@/lib/services/payments", () => ({ confirmBankTransfer: vi.fn() }));
vi.mock("@/lib/services/shipments", () => ({ registerShipments: vi.fn() }));
vi.mock("@/lib/services/quotes", () => ({ issueQuote: vi.fn(), submitQuoteFromCart: vi.fn() }));

const now = new Date("2026-10-07T03:00:00Z");
const past = new Date(now.getTime() - 1);
const dialect = new PgDialect();
const query = (condition: SQL) => dialect.sqlToQuery(condition);

function fixture(status = "PAYMENT_PENDING", dueAt: Date | null = past, conflict = false) {
  const demo = { id: "pending-id", accountId: "buyer-account", idempotencyKey: "demo-order-pending", status, paymentDueAt: dueAt };
  const writes: { table: unknown; values: Record<string, unknown>; condition: SQL }[] = [];
  vi.mocked(enqueueEmail).mockClear();
  const historyValues = vi.fn();
  const update = vi.fn((table: unknown) => ({
    set: (values: Record<string, unknown>) => ({
      where: (condition: SQL) => {
        writes.push({ table, values, condition });
        return {
          returning: async () => {
            if (conflict) return [];
            Object.assign(demo, values);
            return [demo];
          },
        };
      },
    }),
  }));
  const insert = vi.fn((table: unknown) => {
    expect(table).toBe(orderStatusHistories);
    return { values: historyValues };
  });
  const transaction = vi.fn(async (fn: (tx: unknown) => unknown) => fn({ update, insert }));
  let memberLookup = 0;
  const skus = new Set([...DEMO_ORDERS, ...DEMO_QUOTES].flatMap((spec) => spec.items.map(([sku]) => sku)).concat(DEMO_CART_ITEMS.map(([sku]) => sku)));
  const db = {
    query: {
      members: { findFirst: vi.fn(async () => (++memberLookup % 2 ? { id: "buyer", accountId: demo.accountId } : { id: "admin" })) },
      products: { findMany: vi.fn(async () => [...skus].map((sku) => ({ id: sku, sku }))) },
      orders: { findFirst: vi.fn(async ({ where }: { where: SQL }) => {
        const key = query(where).params[0];
        return key === demo.idempotencyKey ? demo : { id: key, status: "DELIVERED", paymentDueAt: past };
      }) },
      quotes: { findFirst: vi.fn(async () => ({ id: "quote" })) },
      carts: { findFirst: vi.fn(async () => ({ id: "cart" })) },
      cartItems: { findFirst: vi.fn(async () => ({ id: "cart-item" })) },
    },
    transaction,
    update,
    insert,
  };
  return { db: db as unknown as Db, demo, writes, update, historyValues, transaction };
}

afterEach(() => vi.useRealTimers());

function freezeTime() {
  vi.useFakeTimers();
  vi.setSystemTime(now);
}

describe("데모 주문 입금기한 정합성", () => {
  it("만료 주문만 취소하고 결제·이력을 같은 트랜잭션에서 기록한다", async () => {
    freezeTime();
    const f = fixture();
    await seedCommerceDemo(f.db);
    expect(f.demo.status).toBe("CANCELLED");
    expect(f.demo.paymentDueAt).toEqual(past);
    expect(f.transaction).toHaveBeenCalledTimes(1);
    expect(enqueueEmail).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ memberId: "buyer", eventType: "ORDER_AUTO_CANCELLED", refId: "pending-id" }));
    expect(f.writes).toHaveLength(2);
    expect(f.writes[0].table).toBe(orders);
    expect(f.writes[0].values).toEqual({ status: "CANCELLED", updatedAt: now });
    const orderGuard = query(f.writes[0].condition);
    expect(orderGuard.sql).toContain('"orders"."payment_due_at" <');
    expect(orderGuard.params).toEqual(expect.arrayContaining(["pending-id", "buyer-account", "demo-order-pending", "PAYMENT_PENDING"]));
    expect(f.writes[1].table).toBe(payments);
    expect(f.writes[1].values).toEqual({ status: "CANCELLED", cancelledAt: now, updatedAt: now });
    expect(query(f.writes[1].condition).params).toEqual(["pending-id", "PENDING"]);
    expect(f.historyValues).toHaveBeenCalledWith(expect.objectContaining({ orderId: "pending-id", fromStatus: "PAYMENT_PENDING", toStatus: "CANCELLED" }));
  });

  it.each(["PAID", "PREPARING", "SHIPPED", "DELIVERED", "CANCELLED", "REFUNDED", "CREATED"])("운영에서 변경한 %s 상태를 보존한다", async (status) => {
    freezeTime();
    const f = fixture(status);
    await seedCommerceDemo(f.db);
    expect(f.demo.status).toBe(status);
    expect(f.demo.paymentDueAt).toEqual(past);
    expect(f.update).not.toHaveBeenCalled();
  });

  it.each([new Date(now.getTime() + 1), now, null])("미만료·기한 없음 주문은 기한을 연장하거나 상태를 변경하지 않는다 (%s)", async (dueAt) => {
    freezeTime();
    const f = fixture("PAYMENT_PENDING", dueAt);
    await seedCommerceDemo(f.db);
    await seedCommerceDemo(f.db);
    expect(f.demo.status).toBe("PAYMENT_PENDING");
    expect(f.demo.paymentDueAt).toEqual(dueAt);
    expect(f.update).not.toHaveBeenCalled();
  });

  it("재실행 시 만료 주문을 되살리거나 이력을 중복 기록하지 않는다", async () => {
    freezeTime();
    const f = fixture();
    await seedCommerceDemo(f.db);
    await seedCommerceDemo(f.db);
    expect(f.demo.status).toBe("CANCELLED");
    expect(f.demo.paymentDueAt).toEqual(past);
    expect(f.historyValues).toHaveBeenCalledTimes(1);
    expect(enqueueEmail).toHaveBeenCalledTimes(1);
  });

  it("조회 후 동시 상태·기한 변경으로 조건부 갱신 실패 시 결제·이력을 건드리지 않는다", async () => {
    freezeTime();
    const f = fixture("PAYMENT_PENDING", past, true);
    await seedCommerceDemo(f.db);
    expect(f.writes).toHaveLength(1);
    expect(f.writes[0].table).toBe(orders);
    expect(f.historyValues).not.toHaveBeenCalled();
    expect(enqueueEmail).not.toHaveBeenCalled();
  });
});
