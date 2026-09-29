import { describe, it, expect } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";
import * as schema from "@/db/schema";

const colNames = (t: unknown) => getTableConfig(t as never).columns.map((c) => c.name);

describe("도메인 스키마 (M0-2)", () => {
  it("order_items는 불변 스냅샷 필드를 갖는다 (RULE-P6)", () => {
    const cols = colNames(schema.orderItems);
    for (const c of ["sku", "product_name", "unit_price", "tax_type", "qty", "moq", "order_multiple"]) {
      expect(cols, `order_items.${c}`).toContain(c);
    }
    // 불변성: updated_at 없음 — 확정 후 수정 경로가 없어야 한다
    expect(cols).not.toContain("updated_at");
  });

  it("quote_items도 확정 단가 스냅샷을 갖는다", () => {
    const cols = colNames(schema.quoteItems);
    for (const c of ["sku", "product_name", "unit_price", "tax_type"]) {
      expect(cols).toContain(c);
    }
    expect(cols).not.toContain("updated_at");
  });

  it("orders는 멱등키 유니크 제약을 갖는다 (RULE-Q4)", () => {
    const cfg = getTableConfig(schema.orders);
    const cols = colNames(schema.orders);
    expect(cols).toContain("idempotency_key");
    const uniqueCols = cfg.indexes
      .filter((i) => i.config.unique)
      .flatMap((i) => i.config.columns.map((c) => (c as { name?: string }).name));
    expect(uniqueCols).toContain("idempotency_key");
    // order_no는 컬럼 unique 제약
    const orderNo = cfg.columns.find((c) => c.name === "order_no");
    expect(orderNo?.isUnique).toBe(true);
  });

  it("products는 MOQ·배수·과세유형을 갖는다 (RULE-M1/M2, RULE-V1)", () => {
    const cols = colNames(schema.products);
    for (const c of ["moq", "order_multiple", "tax_type", "base_price"]) {
      expect(cols).toContain(c);
    }
  });

  it("special_prices는 유효기간 컬럼을 갖는다 (RULE-P2)", () => {
    const cols = colNames(schema.specialPrices);
    expect(cols).toContain("valid_from");
    expect(cols).toContain("valid_until");
  });

  it("accounts는 배송비 override·여신한도 필드를 갖는다 (RULE-S3, M3-6)", () => {
    const cols = colNames(schema.accounts);
    for (const c of ["shipping_fee", "free_shipping_threshold", "credit_limit"]) {
      expect(cols).toContain(c);
    }
  });

  it("단가 변경 이력 테이블은 before/after·변경자·사유를 갖는다 (RULE-P8)", () => {
    const cols = colNames(schema.priceChangeLogs);
    for (const c of ["scope", "before_price", "after_price", "changed_by", "reason"]) {
      expect(cols).toContain(c);
    }
  });
});
