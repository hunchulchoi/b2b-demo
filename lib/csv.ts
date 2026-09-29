import { inArray } from "drizzle-orm";
import type { Db } from "@/db";
import { products } from "@/db/schema";
import { validateQty, QtyError } from "@/lib/validation";

export interface CsvRow {
  rowNo: number;
  sku: string;
  qty: number;
}

const HEADER_RE = /^(sku|품목|상품|코드)/i;

/** 발주 CSV 파서 — "sku,qty" 행, 첫 행이 헤더면 스킵, BOM·공백·CRLF 처리 */
export function parseOrderCsv(text: string): CsvRow[] {
  const rows: CsvRow[] = [];
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  for (const [i, raw] of lines.entries()) {
    const line = raw.trim();
    if (!line) continue;
    if (i === 0 && HEADER_RE.test(line)) continue;
    const [skuRaw, qtyRaw] = line.split(",");
    const sku = (skuRaw ?? "").trim();
    if (!sku) continue;
    rows.push({ rowNo: i + 1, sku, qty: Number((qtyRaw ?? "").trim()) });
  }
  return rows;
}

export interface RowError {
  rowNo: number;
  sku: string;
  qty: number;
  reason: string;
}

export interface ValidatedUpload {
  items: { productId: string; qty: number }[];
  errors: RowError[];
}

/**
 * 행별 검증 — 동일 SKU는 합산 후 검증.
 * 호출부는 RULE-M4에 따라 errors가 있으면 전체를 거부해야 한다.
 */
export async function validateOrderRows(db: Db, rows: CsvRow[]): Promise<ValidatedUpload> {
  // SKU → 합산 수량 (행번호는 첫 출현 유지)
  const bySku = new Map<string, { qty: number; rowNo: number }>();
  const parseErrors: RowError[] = [];
  for (const r of rows) {
    if (!Number.isInteger(r.qty) || r.qty <= 0) {
      parseErrors.push({ rowNo: r.rowNo, sku: r.sku, qty: r.qty, reason: "수량이 양의 정수가 아닙니다" });
      continue;
    }
    const cur = bySku.get(r.sku);
    if (cur) cur.qty += r.qty;
    else bySku.set(r.sku, { qty: r.qty, rowNo: r.rowNo });
  }

  const found = await db.query.products.findMany({
    where: inArray(products.sku, [...bySku.keys()]),
  });
  const bySkuProduct = new Map(found.map((p) => [p.sku, p]));

  const items: ValidatedUpload["items"] = [];
  const errors: RowError[] = [...parseErrors];
  for (const [sku, agg] of bySku) {
    const p = bySkuProduct.get(sku);
    if (!p) {
      errors.push({ rowNo: agg.rowNo, sku, qty: agg.qty, reason: "미등록 상품(SKU)" });
      continue;
    }
    if (p.status !== "ACTIVE") {
      errors.push({ rowNo: agg.rowNo, sku, qty: agg.qty, reason: "주문 불가 상품" });
      continue;
    }
    try {
      validateQty(agg.qty, p.moq, p.orderMultiple);
      items.push({ productId: p.id, qty: agg.qty });
    } catch (e) {
      errors.push({
        rowNo: agg.rowNo,
        sku,
        qty: agg.qty,
        reason: e instanceof QtyError ? e.message : "수량 검증 실패",
      });
    }
  }
  errors.sort((a, b) => a.rowNo - b.rowNo);
  return { items, errors };
}
