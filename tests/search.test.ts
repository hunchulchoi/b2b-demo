import { describe, it, expect, beforeAll } from "vitest";
import { sql } from "drizzle-orm";
import { createDb } from "@/db";
import { products } from "@/db/schema";
import { indexProduct, removeFromIndex, searchProducts } from "@/lib/search";

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 8);

async function put(name: string, sku: string, category = "테스트") {
  const [p] = await db
    .insert(products)
    .values({ sku, name, basePrice: 1000, moq: 1, orderMultiple: 1 })
    .returning();
  await indexProduct(db, { productId: p.id, name, sku, category });
  return p.id;
}

beforeAll(async () => {
  // 인덱스 테이블 준비 상태 확인
  await db.execute(sql`select 1 from product_index limit 0`);
});

describe("상품 검색 인덱스 (M1-4)", () => {
  it("한글 부분 문자열로 검색된다 (trigram)", async () => {
    const kw = `육각볼트${uniq()}`;
    const id = await put(`${kw} 스테인리스`, `SKU-${uniq()}`);
    const hits = await searchProducts(db, { query: kw });
    expect(hits.map((h) => h.productId)).toContain(id);
  });

  it("SKU로 검색된다", async () => {
    const sku = `SKU-${uniq().toUpperCase()}`;
    const id = await put("검색테스트 상품", sku);
    const hits = await searchProducts(db, { query: sku });
    expect(hits.map((h) => h.productId)).toContain(id);
  });

  it("카테고리명도 검색 대상", async () => {
    const tag = `카테${uniq()}`;
    const id = await put("카테고리 테스트 상품", `SKU-${uniq()}`, tag);
    const hits = await searchProducts(db, { query: tag });
    expect(hits.map((h) => h.productId)).toContain(id);
  });

  it("무관한 검색어는 미매칭", async () => {
    const id = await put(`스패너 ${uniq()}`, `SKU-${uniq()}`);
    const hits = await searchProducts(db, { query: `없는상품명xyz${uniq()}` });
    expect(hits.map((h) => h.productId)).not.toContain(id);
  });

  it("인덱스 갱신(재색인)과 삭제가 반영된다", async () => {
    const tag = uniq();
    const id = await put(`구이름-${tag}`, `SKU-${uniq()}`);
    await indexProduct(db, { productId: id, name: `신이름-${tag}`, sku: `SKU-${uniq()}`, category: "x" });
    let hits = await searchProducts(db, { query: `신이름-${tag}` });
    expect(hits.map((h) => h.productId)).toContain(id);

    await removeFromIndex(db, id);
    hits = await searchProducts(db, { query: `신이름-${tag}` });
    expect(hits.map((h) => h.productId)).not.toContain(id);
  });
});
