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
  searchParams: Promise<{ q?: string }>;
}) {
  const { q = "" } = await searchParams;
  const db = createDb();
  const viewer = await currentViewer();
  const showPrice = canViewPrices(viewer);

  let rows;
  let matchedCategories = new Map<string, string>();
  if (q.trim()) {
    const hits = await searchProducts(db, { query: q });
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

  const priceMap = showPrice
    ? await resolvePrices(db, viewer.accountId ?? null, rows.map((p) => p.id))
    : new Map<string, { price: number; source: string }>();

  return (
    <main className="wrap wide">
      <PageHeader title="상품 목록" sub={showPrice ? undefined : "단가는 승인된 거래처에만 공개됩니다"} />
      <SearchBox defaultValue={q} className="product-search" />
      {rows.length === 0 ? (
        <EmptyState message="등록된 상품이 없습니다" />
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
                  <span className="product-result-name">
                    <Highlight text={p.name} query={q} />
                  </span>
                  {matchedCategories.get(p.id) ? (
                    <span className="product-result-category">
                      <Highlight text={matchedCategories.get(p.id)!} query={q} />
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
