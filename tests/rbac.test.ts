import { describe, it, expect } from "vitest";
import { can } from "@/lib/rbac";

describe("RBAC 권한 매트릭스 (M4-3)", () => {
  it("SUPER_ADMIN은 모든 액션 가능", () => {
    for (const a of [
      "members",
      "quotes",
      "orders",
      "shipments",
      "inquiries",
      "content",
      "bulk",
      "payments",
      "refunds",
      "analytics",
      "credit",
      "sweep",
    ] as const) {
      expect(can("SUPER_ADMIN", a)).toBe(true);
    }
  });

  it("OPERATOR는 운영 작업만 — 결제/정산 불가", () => {
    expect(can("OPERATOR", "members")).toBe(true);
    expect(can("OPERATOR", "quotes")).toBe(true);
    expect(can("OPERATOR", "shipments")).toBe(true);
    expect(can("OPERATOR", "bulk")).toBe(true);
    expect(can("OPERATOR", "payments")).toBe(false);
    expect(can("OPERATOR", "refunds")).toBe(false);
    expect(can("OPERATOR", "analytics")).toBe(false);
    expect(can("OPERATOR", "credit")).toBe(false);
  });

  it("ACCOUNTANT는 정산 작업만 — 운영 불가", () => {
    expect(can("ACCOUNTANT", "payments")).toBe(true);
    expect(can("ACCOUNTANT", "refunds")).toBe(true);
    expect(can("ACCOUNTANT", "analytics")).toBe(true);
    expect(can("ACCOUNTANT", "credit")).toBe(true);
    expect(can("ACCOUNTANT", "sweep")).toBe(true);
    expect(can("ACCOUNTANT", "members")).toBe(false);
    expect(can("ACCOUNTANT", "quotes")).toBe(false);
    expect(can("ACCOUNTANT", "shipments")).toBe(false);
  });

  it("BUYER/비로그인은 관리자 작업 불가", () => {
    expect(can("BUYER", "payments")).toBe(false);
    expect(can("BUYER", "members")).toBe(false);
    expect(can("", "orders")).toBe(false);
  });
});
