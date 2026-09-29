import { describe, it, expect, beforeAll } from "vitest";
import { createDb } from "@/db";
import { accounts, members, products } from "@/db/schema";
import { parseOrderCsv, validateOrderRows } from "@/lib/csv";
import { hashPassword } from "@/lib/auth";

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 8);

describe("CSV 파서 (M2-2)", () => {
  it("헤더·BOM·공백을 처리한다", () => {
    const rows = parseOrderCsv("﻿sku,qty\r\n ABC-123 , 10 \r\nDEF-456,20\n");
    expect(rows).toEqual([
      { rowNo: 2, sku: "ABC-123", qty: 10 },
      { rowNo: 3, sku: "DEF-456", qty: 20 },
    ]);
  });

  it("헤더 없는 파일도 파싱", () => {
    const rows = parseOrderCsv("ABC-123,10\nDEF-456,20\n");
    expect(rows.length).toBe(2);
    expect(rows[0].rowNo).toBe(1);
  });

  it("수량이 숫자가 아니면 NaN으로 표시해 검증 단계에서 잡는다", () => {
    const rows = parseOrderCsv("ABC-123,abc");
    expect(rows[0].qty).toBeNaN();
  });
});

describe("행 검증 — 전체 거부 방식 (RULE-M4, AC-16)", () => {
  let productOk: string;
  let skuOk: string;
  let skuStrict: string;
  let skuMult: string;

  beforeAll(async () => {
    skuOk = `CSV-A-${uniq()}`;
    skuStrict = `CSV-B-${uniq()}`;
    skuMult = `CSV-C-${uniq()}`;
    const [a] = await db
      .insert(products)
      .values({ sku: skuOk, name: "CSV상품A", basePrice: 1000, moq: 1, orderMultiple: 1 })
      .returning();
    await db
      .insert(products)
      .values({ sku: skuStrict, name: "CSV상품B", basePrice: 1000, moq: 10, orderMultiple: 5 });
    await db
      .insert(products)
      .values({ sku: skuMult, name: "CSV상품C", basePrice: 1000, moq: 1, orderMultiple: 5 });
    productOk = a.id;
  });

  it("모든 행 유효 → valid rows만 반환, 오류 없음", async () => {
    const rows = parseOrderCsv(`${skuOk},5`);
    const r = await validateOrderRows(db, rows);
    expect(r.errors).toEqual([]);
    expect(r.items).toEqual([{ productId: productOk, qty: 5 }]);
  });

  it("AC-16: 2행 위반 시 오류 리포트에 행번호·사유", async () => {
    const rows = parseOrderCsv(`${skuOk},3\n${skuStrict},3\n${skuMult},12\n`);
    const r = await validateOrderRows(db, rows);
    expect(r.items.length).toBe(1); // 1행만 유효 — 하지만 route는 errors>0이면 아무것도 담지 않음
    expect(r.errors.length).toBeGreaterThan(0); // RULE-M4 전체거부 조건 충족
    expect(r.errors.length).toBe(2);
    expect(r.errors[0].rowNo).toBe(2);
    expect(r.errors[0].reason).toContain("최소주문수량");
    expect(r.errors[1].rowNo).toBe(3);
    expect(r.errors[1].reason).toContain("배수");
  });

  it("미등록 SKU는 오류", async () => {
    const rows = parseOrderCsv(`NOPE-${uniq()},10`);
    const r = await validateOrderRows(db, rows);
    expect(r.errors[0].reason).toContain("상품");
  });

  it("동일 SKU 복수 행은 합산 후 검증", async () => {
    const rows = parseOrderCsv(`${skuStrict},10\n${skuStrict},10\n`);
    const r = await validateOrderRows(db, rows);
    // 합산 20 = moq 10 이상 + 5배수 → 유효
    expect(r.errors).toEqual([]);
    expect(r.items).toEqual([{ productId: expect.any(String), qty: 20 }]);
  });

  it("숫자 아닌 수량은 오류", async () => {
    const rows = parseOrderCsv(`${skuOk},abc`);
    const r = await validateOrderRows(db, rows);
    expect(r.errors[0].reason).toContain("수량");
  });
});
