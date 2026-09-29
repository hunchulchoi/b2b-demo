import type { quoteStatus, orderStatus } from "@/db/schema";

type QuoteStatus = (typeof quoteStatus.enumValues)[number];
type OrderStatus = (typeof orderStatus.enumValues)[number];

// 견적 라이프사이클 (docs/state-machine.md §1)
const QUOTE_TRANSITIONS: Record<QuoteStatus, readonly QuoteStatus[]> = {
  REQUESTED: ["ISSUED", "REJECTED", "CANCELLED", "EXPIRED"],
  ISSUED: ["CONVERTED", "EXPIRED"],
  CONVERTED: [],
  EXPIRED: [],
  REJECTED: [],
  CANCELLED: [],
};

// 주문 라이프사이클 (docs/state-machine.md §2)
const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  CREATED: ["PAYMENT_PENDING", "PAID", "CANCELLED"],
  PAYMENT_PENDING: ["PAID", "CANCELLED"],
  PAID: ["PREPARING", "CANCELLED"],
  PREPARING: ["SHIPPED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "RETURNED"],
  DELIVERED: ["RETURNED"],
  CANCELLED: ["REFUNDED"], // 결제 후 취소 → 환불
  RETURNED: ["REFUNDED"], // 반품 확정 → 환불
  REFUNDED: [],
};

export class InvalidTransitionError extends Error {
  constructor(
    public readonly kind: "quote" | "order",
    public readonly from: string,
    public readonly to: string,
  ) {
    super(`Invalid ${kind} transition: ${from} -> ${to}`);
    this.name = "InvalidTransitionError";
  }
}

export function canTransitionQuote(from: QuoteStatus, to: QuoteStatus): boolean {
  return QUOTE_TRANSITIONS[from].includes(to);
}

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

export function assertQuoteTransition(from: QuoteStatus, to: QuoteStatus): void {
  if (!canTransitionQuote(from, to)) throw new InvalidTransitionError("quote", from, to);
}

export function assertOrderTransition(from: OrderStatus, to: OrderStatus): void {
  if (!canTransitionOrder(from, to)) throw new InvalidTransitionError("order", from, to);
}

export function isTerminalQuote(s: QuoteStatus): boolean {
  return QUOTE_TRANSITIONS[s].length === 0;
}

export function isTerminalOrder(s: OrderStatus): boolean {
  return ORDER_TRANSITIONS[s].length === 0;
}

export const quoteTransitions = QUOTE_TRANSITIONS;
export const orderTransitions = ORDER_TRANSITIONS;
