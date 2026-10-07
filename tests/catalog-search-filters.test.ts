import { describe, expect, it } from 'vitest';
import { createDb } from '@/db';
import { categories, products } from '@/db/schema';
import { indexProduct, searchProducts } from '@/lib/search';
const db = createDb();
describe('검색 필터는 결과 제한 전에 적용된다', () => {
 it('상위 결과가 다른 분류·품절·판매중지여도 조건에 맞는 상품을 찾는다', async () => {
  const rollback = new Error('rollback catalog fixtures');
  await expect(db.transaction(async (tx) => {
   const query = `filtertest${Math.random().toString(36).slice(2,8)}`;
   const [category] = await tx.insert(categories).values({ name: query }).returning();
   const rows = await tx.insert(products).values([
    { sku: query, name: query, basePrice: 10, categoryId: null, stockQty: 10 },
    { sku: `${query}-out`, name: query, basePrice: 10, categoryId: category.id, stockQty: 0 },
    { sku: `${query}-gone`, name: query, basePrice: 10, categoryId: category.id, stockQty: 10, status: 'DISCONTINUED' as const },
    { sku: `${query}-available`, name: `${query} 추가 규격 장기 상품명`, basePrice: 10, categoryId: category.id, stockQty: 10 },
   ]).returning();
   for (const row of rows) await indexProduct(tx as unknown as typeof db, { productId: row.id, sku: row.sku, name: row.name });
   const hits = await searchProducts(tx as unknown as typeof db, { query, limit: 1, categoryId: category.id, inStock: true });
   expect(hits.map((h) => h.productId)).toEqual([rows[3].id]);
   throw rollback;
  })).rejects.toBe(rollback);
 });
});
