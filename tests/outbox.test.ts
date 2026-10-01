import { describe, it, expect, beforeAll } from "vitest";
import { sql, eq } from "drizzle-orm";
import { createDb } from "@/db";
import { outboxEvents, products } from "@/db/schema";
import { upsertProduct, deleteProduct } from "@/lib/services/products";
import { drainOutbox } from "@/lib/outbox";
import { searchProducts } from "@/lib/search";

const db = createDb();
const uniq = () => Math.random().toString(36).slice(2, 8);

beforeAll(async () => {
  await db.execute(sql`select 1 from product_index limit 0`);
});

describe("Transactional Outbox 동기화 (M1-5)", () => {
  it("상품 변경과 같은 트랜잭션으로 outbox 이벤트가 적재된다", async () => {
    await upsertProduct(db, {
      sku: `OB-${uniq()}`,
      name: `아웃박스테스트 ${uniq()}`,
      basePrice: 1000,
    });
    const pending = await db.query.outboxEvents.findMany({
      where: (e, { isNull }) => isNull(e.publishedAt),
    });
    expect(pending.length).toBeGreaterThan(0);
    expect(pending.at(-1)?.aggregateType).toBe("PRODUCT");
    expect(pending.at(-1)?.eventType).toBe("UPSERT");
  });

  it("drain 후 상품이 검색된다", async () => {
    const tag = uniq();
    await upsertProduct(db, { sku: `OB-${tag}`, name: `드레인검증 ${tag}`, basePrice: 500 });
    const n = await drainOutbox(db);
    expect(n).toBeGreaterThan(0);
    const hits = await searchProducts(db, { query: `드레인검증 ${tag}` });
    expect(hits.length).toBeGreaterThan(0);
  });

  it("미색인 상태에서는 검색되지 않는다 — 동기화가 필요조건임을 확인", async () => {
    const tag = uniq();
    const [p] = await db
      .insert(products)
      .values({
        sku: `RAW-${tag}`,
        name: `비동기원본 ${tag}`,
        basePrice: 100,
        moq: 1,
        orderMultiple: 1,
      })
      .returning();
    // 유사 이름의 색인된 상품이 유사도로 매칭될 수 있으므로 자기 상품 미포함을 검증
    const hits = await searchProducts(db, { query: `비동기원본 ${tag}` });
    expect(hits.some((h) => h.productId === p.id)).toBe(false);
  });

  it("DELETE 이벤트 drain 시 인덱스에서 제거된다", async () => {
    const tag = uniq();
    const p = await upsertProduct(db, { sku: `DEL-${tag}`, name: `삭제대상 ${tag}`, basePrice: 1 });
    await drainOutbox(db);
    await deleteProduct(db, p.id);
    await drainOutbox(db);
    const hits = await searchProducts(db, { query: `삭제대상 ${tag}` });
    expect(hits.some((h) => h.productId === p.id)).toBe(false);
  });

  it("drain은 발행된 이벤트를 재처리하지 않는다(멱등)", async () => {
    const tag = uniq();
    const p = await upsertProduct(db, { sku: `IDEM-${tag}`, name: `멱등 ${tag}`, basePrice: 1 });
    await drainOutbox(db);
    await drainOutbox(db); // 재실행해도 자기 이벤트는 재처리되지 않아야 함
    // 병렬 테스트 파일이 outbox에 적재할 수 있으므로 자기 상품의 이벤트만 검증
    const mine = (await db.query.outboxEvents.findMany({
      where: eq(outboxEvents.aggregateId, p.id),
    })).filter((e) => e.publishedAt === null);
    expect(mine.length).toBe(0);
  });
});
