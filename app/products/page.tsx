import { asc } from "drizzle-orm";
import { createDb } from "@/db";
import { products } from "@/db/schema";
import { currentViewer } from "@/lib/viewer";
import { canViewPrices } from "@/lib/access";
import { PageHeader, PriceText, EmptyState } from "@/components/ui";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function ProductsPage() {
  const db = createDb();
  const viewer = await currentViewer();
  const showPrice = canViewPrices(viewer);
  const rows = await db.query.products.findMany({
    where: (p, { eq }) => eq(p.status, "ACTIVE"),
    orderBy: [asc(products.sku)],
  });

  return (
    <main className="wrap wide">
      <PageHeader title="상품 목록" sub={showPrice ? undefined : "단가는 승인된 거래처에만 공개됩니다"} />
      {rows.length === 0 ? (
        <EmptyState message="등록된 상품이 없습니다" />
      ) : (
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
                <td>{p.name}</td>
                <td>{p.unit}</td>
                <td>
                  <PriceText amount={p.basePrice} hidden={!showPrice} />
                </td>
                <td className="num">{p.moq}</td>
                <td className="num">{p.orderMultiple}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!viewer.memberId && (
        <p className="muted" style={{ marginTop: 16 }}>
          거래처 등록은 <Link href="/signup">기업 회원가입</Link>에서 진행하세요.
        </p>
      )}
    </main>
  );
}
