import { sql } from "drizzle-orm";
import type { Db } from "@/db";

// 상품 검색 인덱스 — docs/search.md
// 데모 백엔드: product_index 테이블(pg_trgm + tsvector).
// 운영 백엔드: OpenSearch 어댑터로 교체 가능하도록 함수 시그니처 유지.

export interface IndexDoc {
  productId: string;
  sku: string;
  name: string;
  category?: string | null;
}

export async function indexProduct(db: Db, doc: IndexDoc) {
  await db.execute(sql`
    insert into product_index (product_id, sku, name, category)
    values (${doc.productId}::uuid, ${doc.sku}, ${doc.name}, ${doc.category ?? null})
    on conflict (product_id) do update
      set sku = excluded.sku, name = excluded.name, category = excluded.category,
          indexed_at = now()
  `);
}

export async function removeFromIndex(db: Db, productId: string) {
  await db.execute(sql`delete from product_index where product_id = ${productId}::uuid`);
}

export interface SearchHit {
  productId: string;
  sku: string;
  name: string;
  category: string | null;
  score: number;
}

export async function searchProducts(
  db: Db,
  { query, limit = 50, categoryId, inStock = false }: { query: string; limit?: number; categoryId?: string; inStock?: boolean },
): Promise<SearchHit[]> {
  const q = query.trim();
  if (!q) return [];
  return (
    await db.execute(sql`
      select product_id, sku, name, category,
        greatest(
          ts_rank(doc, plainto_tsquery('simple', ${q})),
          similarity(name, ${q}) * 0.6,
          similarity(sku, ${q}) * 0.8
        ) as score
      from product_index
      where exists (
        select 1 from products p
        where p.id = product_index.product_id
          and p.status = 'ACTIVE'
          ${categoryId ? sql`and p.category_id::text = ${categoryId}` : sql``}
          ${inStock ? sql`and p.stock_qty > 0` : sql``}
      ) and (doc @@ plainto_tsquery('simple', ${q})
         or name % ${q}
         or sku % ${q}
         or name ilike '%' || ${q} || '%'
         or sku ilike '%' || ${q} || '%')
      order by score desc
      limit ${limit}
    `)
  ).map((r) => ({
    productId: r.product_id as string,
    sku: r.sku as string,
    name: r.name as string,
    category: (r.category as string | null) ?? null,
    score: Number(r.score),
  }));
}
