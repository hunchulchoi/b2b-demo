import { createDb } from "../db";
import { indexProduct } from "../lib/search";

async function main() {
  const db = createDb();
  const rows = await db.query.products.findMany({
    with: undefined,
  });
  const cats = await db.query.categories.findMany();
  const catName = new Map(cats.map((c) => [c.id, c.name]));
  for (const p of rows) {
    await indexProduct(db, {
      productId: p.id,
      sku: p.sku,
      name: p.name,
      category: catName.get(p.categoryId ?? "") ?? null,
    });
  }
  console.log(`색인 ${rows.length}건 완료`);
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
