import { asc, inArray } from "drizzle-orm";
import { createDb } from "@/db";
import { products } from "@/db/schema";
import { currentViewer } from "@/lib/viewer";
import { canViewPrices } from "@/lib/access";
import { resolvePrices } from "@/lib/pricing-batch";
import { searchProducts } from "@/lib/search";
import { PageHeader, PriceText, EmptyState } from "@/components/ui";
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
  if (q.trim()) {
    const hits = await searchProducts(db, { query: q });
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
      <form method="get" className="search-bar">
        <input name="q" defaultValue={q} placeholder="품명·SKU·카테고리 검색" />
        <button className="btn sm">검색</button>
      </form>
      {rows.length === 0 ? (
        <EmptyState message="등록된 상품이 없습니다" />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>품명</th>
                <th>단위</th>
                <th>단가(공급가)</th>
                <th>MOQ</th>
                <th>포장배수</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td className="num">{p.sku}</td>
                  <td>
                    <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                      <img
                        src={getProductImage(p.sku)}
                        alt={`${p.name} 데모 이미지`}
                        width={96}
                        height={72}
                        loading="lazy"
                        style={{ borderRadius: 8, objectFit: "contain", flexShrink: 0 }}
                      />
                      <div>
                        <div>{p.name}</div>
                        <span className="muted" style={{ fontSize: 12 }}>데모 이미지</span>
                      </div>
                    </div>
                  </td>
                  <td>{p.unit}</td>
                  <td>
                    <PriceText amount={priceMap.get(p.id)?.price ?? p.basePrice} hidden={!showPrice} />
                  </td>
                  <td className="num">{p.moq}</td>
                  <td className="num">{p.orderMultiple}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {!viewer.memberId && (
        <p className="muted" style={{ marginTop: 16 }}>
          거래처 등록은 <Link href="/signup">기업 회원가입</Link>에서 진행하세요.
        </p>
      )}
    </main>
  );
}
