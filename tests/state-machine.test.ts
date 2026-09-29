import { describe, it, expect } from "vitest";
import {
  canTransitionQuote,
  canTransitionOrder,
  assertQuoteTransition,
  assertOrderTransition,
  isTerminalQuote,
  isTerminalOrder,
  InvalidTransitionError,
} from "@/lib/state-machine";

describe("견적 상태머신 (M0-3)", () => {
  it("정상 전이: REQUESTED → ISSUED → CONVERTED", () => {
    expect(canTransitionQuote("REQUESTED", "ISSUED")).toBe(true);
    expect(canTransitionQuote("ISSUED", "CONVERTED")).toBe(true);
  });

  it("정상 전이: REQUESTED → REJECTED/CANCELLED/EXPIRED", () => {
    expect(canTransitionQuote("REQUESTED", "REJECTED")).toBe(true);
    expect(canTransitionQuote("REQUESTED", "CANCELLED")).toBe(true);
    expect(canTransitionQuote("REQUESTED", "EXPIRED")).toBe(true);
  });

  it("정상 전이: ISSUED → EXPIRED (유효기간 경과)", () => {
    expect(canTransitionQuote("ISSUED", "EXPIRED")).toBe(true);
  });

  it("비정상 전이 거부: REQUESTED → CONVERTED 직행 불가 (발행 없이 전환 금지)", () => {
    expect(canTransitionQuote("REQUESTED", "CONVERTED")).toBe(false);
    expect(() => assertQuoteTransition("REQUESTED", "CONVERTED")).toThrow(InvalidTransitionError);
  });

  it("비정상 전이 거부: 역행 불가", () => {
    expect(canTransitionQuote("ISSUED", "REQUESTED")).toBe(false);
    expect(canTransitionQuote("CONVERTED", "ISSUED")).toBe(false);
  });

  it("종결 상태에서 모든 전이 불가", () => {
    for (const s of ["CONVERTED", "EXPIRED", "REJECTED", "CANCELLED"] as const) {
      expect(isTerminalQuote(s)).toBe(true);
      expect(canTransitionQuote(s, "ISSUED")).toBe(false);
    }
    expect(isTerminalQuote("REQUESTED")).toBe(false);
    expect(isTerminalQuote("ISSUED")).toBe(false);
  });
});

describe("주문 상태머신 (M0-3)", () => {
  it("정상 전이: CREATED → PAYMENT_PENDING → PAID → PREPARING → SHIPPED → DELIVERED", () => {
    const path = ["CREATED", "PAYMENT_PENDING", "PAID", "PREPARING", "SHIPPED", "DELIVERED"] as const;
    for (let i = 0; i < path.length - 1; i++) {
      expect(canTransitionOrder(path[i], path[i + 1])).toBe(true);
    }
  });

  it("정상 전이: 카드결제 CREATED → PAID 직행", () => {
    expect(canTransitionOrder("CREATED", "PAID")).toBe(true);
  });

  it("정상 전이: 입금대기 48h 초과 취소, 결제 후 취소(환불), 배송 후 반품", () => {
    expect(canTransitionOrder("PAYMENT_PENDING", "CANCELLED")).toBe(true);
    expect(canTransitionOrder("CREATED", "CANCELLED")).toBe(true);
    expect(canTransitionOrder("PAID", "CANCELLED")).toBe(true);
    expect(canTransitionOrder("PREPARING", "CANCELLED")).toBe(true);
    expect(canTransitionOrder("DELIVERED", "RETURNED")).toBe(true);
    expect(canTransitionOrder("SHIPPED", "RETURNED")).toBe(true);
  });

  it("비정상 전이 거부: SHIPPED → PAID 역행, CREATED → SHIPPED 건너뛰기", () => {
    expect(canTransitionOrder("SHIPPED", "PAID")).toBe(false);
    expect(canTransitionOrder("CREATED", "SHIPPED")).toBe(false);
    expect(canTransitionOrder("PAYMENT_PENDING", "SHIPPED")).toBe(false);
    expect(() => assertOrderTransition("CREATED", "DELIVERED")).toThrow(InvalidTransitionError);
  });

  it("비정상 전이 거부: 배송 전 DELIVERED 불가", () => {
    expect(canTransitionOrder("PAID", "DELIVERED")).toBe(false);
    expect(canTransitionOrder("PREPARING", "DELIVERED")).toBe(false);
  });

  it("종결 상태에서 모든 전이 불가", () => {
    for (const s of ["DELIVERED", "CANCELLED", "RETURNED", "REFUNDED"] as const) {
      // DELIVERED→RETURNED, CANCELLED/RETURNED→REFUNDED는 허용 — 종결 판정에서 제외
      if (s !== "REFUNDED") continue;
      expect(isTerminalOrder(s)).toBe(true);
      expect(canTransitionOrder(s, "PAID")).toBe(false);
    }
    expect(isTerminalOrder("DELIVERED")).toBe(false); // RETURNED 전환 가능
    expect(canTransitionOrder("RETURNED", "REFUNDED")).toBe(true); // 반품 확정 → 환불
    expect(canTransitionOrder("CANCELLED", "REFUNDED")).toBe(true); // 유료취소 → 환불
  });
});
