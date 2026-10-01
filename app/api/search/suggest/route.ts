import { NextRequest, NextResponse } from "next/server";
import { createDb } from "@/db";
import { searchProducts } from "@/lib/search";

/** 검색 자동완성 — 상품명·SKU 상위 8건 제안 */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q") ?? "";
  const hits = await searchProducts(createDb(), { query: q, limit: 8 });
  return NextResponse.json({
    suggestions: hits.map((h) => ({ sku: h.sku, name: h.name })),
  });
}
