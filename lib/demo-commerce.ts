import { and, eq, lt } from "drizzle-orm";
import type { Db } from "@/db";
import {
  cartItems,
  carts,
  members,
  orders,
  orderStatusHistories,
  payments,
  products,
  quoteItems,
  quotes,
} from "@/db/schema";
import { enqueueEmail } from "./services/notify";
import { DEMO_ACCOUNTS } from "@/lib/demo-accounts";
import { addToCart } from "@/lib/services/cart";
import { createOrderFromCart } from "@/lib/services/orders";
import { confirmBankTransfer } from "@/lib/services/payments";
import { registerShipments } from "@/lib/services/shipments";
import { issueQuote, submitQuoteFromCart } from "@/lib/services/quotes";

// 커머스 데모 데이터 — 장바구니·주문·견적. scripts/seed.ts에서 멱등 시드

export const DEMO_ORDERS = [
  {
    key: "demo-order-delivered",
    items: [
      ["FST-M8-30", 500],
      ["PKG-TAPE-48", 100],
    ],
    ship: true,
    delivered: true,
  },
  {
    key: "demo-order-shipped",
    items: [
      ["PKG-BOX-M", 200],
      ["PKG-LABEL-A7", 5],
    ],
    ship: true,
    delivered: false,
  },
  {
    key: "demo-order-pending",
    items: [
      ["ELC-BRK-20A", 20],
      ["ELC-CBL-25", 50],
    ],
    ship: false,
    delivered: false,
  },
] as const;

export const DEMO_QUOTES = [
  {
    note: "데모 견적 — 볼트·너트 정기 발주 단가 협의",
    items: [
      ["FST-M8-30", 1000],
      ["FST-NUT-M8", 2000],
    ],
    issue: { discount: 0.05, adminNote: "정기 발주 조건으로 5% 특가 적용했습니다." },
  },
  {
    note: "데모 견적 — 차단기·케이블 추가 소요 견적 요청",
    items: [
      ["ELC-BRK-20A", 30],
      ["ELC-CBL-25", 100],
    ],
    issue: null,
  },
] as const;

export const DEMO_CART_ITEMS = [
  ["PKG-BOX-M", 150],
  ["FST-NUT-M8", 1000],
] as const;

const SHIPPING_SNAPSHOT = {
  recipientName: "홍길동",
  recipientPhone: "010-1234-5678",
  shippingAddress: "서울특별시 강남구 테헤란로 123 데모빌딩 5층",
  deliveryMemo: "경비실 보관 부탁드립니다",
};

async function memberByEmail(db: Db, email: string) {
  return db.query.members.findFirst({ where: eq(members.email, email) });
}

/**
 * buyer 데모 계정에 장바구니·주문·견적 데모 데이터를 시드한다 (멱등).
 * 주문은 idempotencyKey, 견적은 requestNote, 장바구니는 상품 존재 여부로 중복 방지.
 */
export async function seedCommerceDemo(db: Db) {
  const buyerPreset = DEMO_ACCOUNTS.find((a) => a.id === "buyer")!;
  const buyer = await memberByEmail(db, buyerPreset.email);
  if (!buyer?.accountId) return; // 바이어 미시드 시 스킵
  const admin = await memberByEmail(db, DEMO_ACCOUNTS.find((a) => a.id === "admin")!.email);

  const rows = await db.query.products.findMany();
  const bySku = new Map(rows.map((p) => [p.sku, p]));
  const need = [...DEMO_ORDERS, ...DEMO_QUOTES]
    .flatMap((s) => s.items.map(([sku]) => sku))
    .concat(DEMO_CART_ITEMS.map(([sku]) => sku));
  const missing = need.filter((sku) => !bySku.get(sku));
  if (missing.length) {
    console.warn(`커머스 데모 스킵 — 상품 미시드: ${[...new Set(missing)].join(", ")}`);
    return;
  }

  const accountId = buyer.accountId;

  // ── 주문 (실제 장바구니→주문 플로우 경유) ──
  for (const spec of DEMO_ORDERS) {
    const existing = await db.query.orders.findFirst({
      where: and(eq(orders.idempotencyKey, spec.key), eq(orders.accountId, accountId)),
    });
    if (existing) {
      const now = new Date();
      if (existing.status === "PAYMENT_PENDING" && existing.paymentDueAt && existing.paymentDueAt < now) {
        await db.transaction(async (tx) => {
          // 조회 이후 입금확인·기한 변경이 있었다면 현재 운영 상태를 보존한다.
          const [cancelled] = await tx
            .update(orders)
            .set({ status: "CANCELLED", updatedAt: now })
            .where(and(
              eq(orders.id, existing.id),
              eq(orders.accountId, accountId),
              eq(orders.idempotencyKey, spec.key),
              eq(orders.status, "PAYMENT_PENDING"),
              lt(orders.paymentDueAt, now),
            ))
            .returning();
          if (!cancelled) return;
          await tx
            .update(payments)
            .set({ status: "CANCELLED", cancelledAt: now, updatedAt: now })
            .where(and(eq(payments.orderId, existing.id), eq(payments.status, "PENDING")));
          await tx.insert(orderStatusHistories).values({
            orderId: existing.id,
            fromStatus: "PAYMENT_PENDING",
            toStatus: "CANCELLED",
            reason: "입금기한 초과 자동취소 (데모 시드)",
          });
          await enqueueEmail(tx, {
            memberId: buyer.id,
            eventType: "ORDER_AUTO_CANCELLED",
            refId: existing.id,
            subject: `[B2B] 주문 ${existing.orderNo} 자동 취소 안내`,
            body: `주문 ${existing.orderNo}가 입금기한 초과로 자동 취소되었습니다.`,
          });
        });
      }
      continue;
    }

    for (const [sku, qty] of spec.items) await addToCart(db, buyer.id, bySku.get(sku)!.id, qty);
    const o = await createOrderFromCart(db, buyer.id, accountId, {
      paymentMethod: "BANK_TRANSFER",
      idempotencyKey: spec.key,
      ...SHIPPING_SNAPSHOT,
    });
    if (!admin) continue;

    if (spec.ship || spec.delivered) {
      await confirmBankTransfer(db, o.id, admin.id, { depositorName: "(주)데모상사" });
      await registerShipments(db, admin.id, [
        { orderNo: o.orderNo, courier: "CJ대한통운", trackingNo: `6300${o.orderNo.replace(/\D/g, "").slice(-7)}` },
      ]);
      if (spec.delivered) {
        await db
          .update(orders)
          .set({ status: "DELIVERED", updatedAt: new Date() })
          .where(and(eq(orders.id, o.id), eq(orders.status, "SHIPPED")));
        await db.insert(orderStatusHistories).values({
          orderId: o.id,
          fromStatus: "SHIPPED",
          toStatus: "DELIVERED",
          actorId: admin.id,
          reason: "배송 완료 (데모)",
        });
      }
    }
  }

  // ── 견적 (장바구니→RFQ → 필요 시 관리자 발행) ──
  for (const spec of DEMO_QUOTES) {
    const existing = await db.query.quotes.findFirst({
      where: and(eq(quotes.accountId, accountId), eq(quotes.requestNote, spec.note)),
    });
    if (existing) continue;

    for (const [sku, qty] of spec.items) await addToCart(db, buyer.id, bySku.get(sku)!.id, qty);
    const q = await submitQuoteFromCart(db, buyer.id, accountId, spec.note);
    if (spec.issue && admin) {
      const lines = await db.query.quoteItems.findMany({
        where: eq(quoteItems.quoteId, q.id),
      });
      await issueQuote(db, q.id, admin.id, {
        lines: lines.map((l) => ({
          quoteItemId: l.id,
          unitPrice: Math.round(l.unitPrice * (1 - spec.issue!.discount)),
        })),
        validDays: 14,
        adminNote: spec.issue.adminNote,
      });
    }
  }

  // ── 장바구니 잔여 품목 (주문·견적 생성이 카트를 비우므로 마지막에 시드) ──
  const cart = await db.query.carts.findFirst({ where: eq(carts.memberId, buyer.id) });
  for (const [sku, qty] of DEMO_CART_ITEMS) {
    const p = bySku.get(sku)!;
    const inCart =
      cart &&
      (await db.query.cartItems.findFirst({
        where: and(eq(cartItems.cartId, cart.id), eq(cartItems.productId, p.id)),
      }));
    if (!inCart) await addToCart(db, buyer.id, p.id, qty);
  }
}
