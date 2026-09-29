import { NextRequest, NextResponse } from "next/server";
import { inArray } from "drizzle-orm";
import { createDb } from "@/db";
import { products } from "@/db/schema";
import { searchProducts } from "@/lib/search";
import { currentViewer } from "@/lib/viewer";
import { serializeProduct, canViewPrices } from "@/lib/access";
import { resolvePrices } from "@/lib/pricing-batch";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q") ?? "";
  const db = createDb();
  const hits = await searchProducts(db, { query: q });
  if (hits.length === 0) return NextResponse.json({ products: [] });

  const rows = await db.query.products.findMany({
    where: inArray(products.id, hits.map((h) => h.productId)),
  });
  const byId = new Map(rows.map((p) => [p.id, p]));
  const viewer = await currentViewer();
  const active = hits
    .map((h) => byId.get(h.productId))
    .filter((p): p is NonNullable<typeof p> => !!p && p.status === "ACTIVE");
  // RULE-P1: 승인 회원은 검색 결과에도 해결 단가(특단가>등급>기준)를 본다
  const prices = canViewPrices(viewer)
    ? await resolvePrices(db, viewer.accountId ?? null, active.map((p) => p.id))
    : new Map();
  const ordered = active.map((p) => serializeProduct(p, viewer, prices.get(p.id)?.price));
  return NextResponse.json({ products: ordered });
}
