import { NextResponse } from "next/server";
import { asc } from "drizzle-orm";
import { createDb } from "@/db";
import { products } from "@/db/schema";
import { currentViewer } from "@/lib/viewer";
import { serializeProduct, canViewPrices } from "@/lib/access";
import { resolvePrices } from "@/lib/pricing-batch";

export async function GET() {
  const db = createDb();
  const rows = await db.query.products.findMany({
    where: (p, { eq }) => eq(p.status, "ACTIVE"),
    orderBy: [asc(products.sku)],
  });
  const viewer = await currentViewer();
  const prices = canViewPrices(viewer)
    ? await resolvePrices(db, viewer.accountId ?? null, rows.map((p) => p.id))
    : new Map();
  return NextResponse.json({
    products: rows.map((p) => serializeProduct(p, viewer, prices.get(p.id)?.price)),
  });
}
