import { describe, it, expect } from "vitest";
import {
  canViewPrices,
  canOrder,
  maskProduct,
  serializeProduct,
  type Viewer,
} from "@/lib/access";

const product = {
  id: "p1",
  sku: "ABC-1000",
  name: "스테인리스 볼트 M8",
  basePrice: 12500,
  taxType: "TAXABLE" as const,
  moq: 10,
  orderMultiple: 5,
  unit: "EA",
  status: "ACTIVE" as const,
};

const viewer = (status: string | null, role = "BUYER"): Viewer => ({
  memberId: status ? "m1" : null,
  memberStatus: status,
  accountStatus: status,
  role,
});

describe("단가 블라인드 (RULE-P5, AC-05)", () => {
  it("비로그인 → 단가 미노출", () => {
    const v = viewer(null);
    expect(canViewPrices(v)).toBe(false);
    const p = serializeProduct(product, v);
    expect(p.price).toBeNull();
    expect(p.priceHidden).toBe(true);
  });

  it("승인대기(PENDING)/반려(REJECTED)/정지(SUSPENDED) → 단가 미노출", () => {
    for (const s of ["PENDING", "REJECTED", "SUSPENDED"]) {
      const p = serializeProduct(product, viewer(s));
      expect(p.price, s).toBeNull();
      expect(p.priceHidden, s).toBe(true);
    }
  });

  it("승인 거래처 → 단가 노출", () => {
    const p = serializeProduct(product, viewer("APPROVED"));
    expect(p.price).toBe(12500);
    expect(p.priceHidden).toBe(false);
  });

  it("관리자 역할은 항상 단가 열람", () => {
    for (const role of ["SUPER_ADMIN", "OPERATOR", "ACCOUNTANT"]) {
      const v: Viewer = { memberId: "a1", memberStatus: "APPROVED", accountStatus: null, role };
      expect(canViewPrices(v)).toBe(true);
    }
  });

  it("maskProduct는 단가 필드를 물리적으로 제거하지 않고 null 처리한다", () => {
    const p = maskProduct(product);
    expect("basePrice" in p).toBe(true); // 구조 유지
    expect(p.basePrice).toBeNull();
  });
});

describe("주문 권한 (폐쇄몰)", () => {
  it("승인 거래처만 주문 가능", () => {
    expect(canOrder(viewer("APPROVED"))).toBe(true);
  });
  it("비로그인·미승인 주문 불가", () => {
    for (const s of [null, "PENDING", "REJECTED", "SUSPENDED"]) {
      expect(canOrder(viewer(s)), String(s)).toBe(false);
    }
  });
});
