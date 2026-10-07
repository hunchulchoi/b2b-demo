import { asc, inArray } from "drizzle-orm";
import { createDb } from "@/db";
import { products } from "@/db/schema";
import { currentViewer } from "@/lib/viewer";
import { canViewPrices } from "@/lib/access";
import { resolvePrices } from "@/lib/pricing-batch";
import { searchProducts } from "@/lib/search";
import { PageHeader, PriceText, EmptyState, DataGrid, Highlight } from "@/components/ui";
import SearchBox from "@/components/search-box";
import Link from "next/link";
import { getProductImage } from "@/lib/product-images";

export const dynamic = "force-dynamic";

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; inStock?: string }>;
}) {
  const { q = "", category = "", inStock = "" } = await searchParams;
  const db = createDb();
  const viewer = await currentViewer();
  const showPrice = canViewPrices(viewer);
  const categories = await db.query.categories.findMany({ orderBy: (c, { asc }) => [asc(c.sortOrder), asc(c.name)] });
  const categoryNames = new Map(categories.map((c) => [c.id, c.name]));

  let rows;
  let matchedCategories = new Map<string, string>();
  if (q.trim()) {
    const hits = await searchProducts(db, { query: q, categoryId: category || undefined, inStock: inStock === "1" });
    matchedCategories = new Map(
      hits.flatMap((hit) => (hit.category ? [[hit.productId, hit.category] as const] : [])),
    );
    const found = hits.length
      ? await db.query.products.findMany({
          where: inArray(products.id, hits.map((h) => h.productId)),
        })
      : [];
    const byId = new Map(found.map((p) => [p.id, p]));
    rows = hits
      .map((h) => byId.get(h.productId))
      .filter((p): p is NonNullable<typeof p> => !!p && p.status === "ACTIVE");
  } else {
    rows = await db.query.products.findMany({
      where: (p, { eq }) => eq(p.status, "ACTIVE"),
      orderBy: [asc(products.sku)],
    });
  }

  rows = rows.filter((p) => (!category || p.categoryId === category) && (inStock !== "1" || p.stockQty > 0));

  const priceMap = showPrice
    ? await resolvePrices(db, viewer.accountId ?? null, rows.map((p) => p.id))
    : new Map<string, { price: number; source: string }>();

  return (
    <main className="wrap wide catalog-page">
      <PageHeader title="상품 목록" sub={showPrice ? undefined : "단가는 승인된 거래처에만 공개됩니다"} />
      <div className="catalog-tools">
        <SearchBox key={`search-${JSON.stringify([q, category, inStock])}`} defaultValue={q} className="product-search" filters={{ category, inStock }} />
        <form key={`filters-${JSON.stringify([q, category, inStock])}`} method="get" action="/products" className="catalog-filters">
          <input type="hidden" name="q" value={q} />
          <label htmlFor="catalog-category">카테고리</label>
          <select id="catalog-category" name="category" defaultValue={category}>
            <option value="">전체 카테고리</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <label className="catalog-stock"><input type="checkbox" name="inStock" value="1" defaultChecked={inStock === "1"} />재고 있는 상품</label>
          <button type="submit" className="btn secondary">필터 적용</button>
          {(q || category || inStock === "1") && <Link href="/products" className="catalog-reset">필터 초기화</Link>}
        </form>
      </div>
      <div className="catalog-results"><span>상품 카탈로그</span><span className="num">{rows.length}개 품목</span></div>
      {rows.length === 0 ? (
        <EmptyState message={q || category || inStock === "1" ? "조건에 맞는 상품이 없습니다" : "등록된 상품이 없습니다"} />
      ) : (
        <DataGrid
          mobileCards
          cols={["SKU", "품명", "단위", { label: "단가(공급가)", num: true }, "MOQ", "포장배수"]}
          rows={rows.map((p) => ({
            key: p.id,
            sort: [p.sku, p.name, p.unit, showPrice ? priceMap.get(p.id)?.price ?? p.basePrice : "", p.moq, p.orderMultiple],
            cells: [
              <span className="num">
                <Highlight text={p.sku} query={q} />
              </span>,
              <span style={{ display: "flex", alignItems: "center", gap: 12 }}>
                <img
                  src={getProductImage(p.sku)}
                  alt={`${p.name} 데모 이미지`}
                  width={96}
                  height={72}
                  loading="lazy"
                  style={{ borderRadius: 8, objectFit: "contain", flexShrink: 0 }}
                />
                <span className="product-result-info">
                  <Link href={`/products/${p.id}`} className="product-result-name">
                    <Highlight text={p.name} query={q} />
                  </Link>
                  {(categoryNames.get(p.categoryId ?? "") ?? matchedCategories.get(p.id)) ? (
                    <span className="product-result-category">
                      <Highlight text={(categoryNames.get(p.categoryId ?? "") ?? matchedCategories.get(p.id))!} query={q} />
                    </span>
                  ) : (
                    <span className="muted product-result-demo">데모 이미지</span>
                  )}
                </span>
              </span>,
              p.unit,
              <PriceText amount={priceMap.get(p.id)?.price ?? p.basePrice} hidden={!showPrice} />,
              <span className="num">{p.moq}</span>,
              <span className="num">{p.orderMultiple}</span>,
            ],
          }))}
        />
      )}
      {!viewer.memberId && (
        <p className="muted" style={{ marginTop: 16 }}>
          거래처 등록은 <Link href="/signup">기업 회원가입</Link>에서 진행하세요.
        </p>
      )}
    </main>
  );
}
