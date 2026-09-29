import { NextRequest, NextResponse } from "next/server";
import { inArray } from "drizzle-orm";
import { createDb } from "@/db";
import { products } from "@/db/schema";
import { searchProducts } from "@/lib/search";
import { currentViewer } from "@/lib/viewer";
import { serializeProduct } from "@/lib/access";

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
  const ordered = hits
    .map((h) => byId.get(h.productId))
    .filter((p): p is NonNullable<typeof p> => !!p && p.status === "ACTIVE")
    .map((p) => serializeProduct(p, viewer));
  return NextResponse.json({ products: ordered });
}
