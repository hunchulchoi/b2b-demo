import { asc } from "drizzle-orm";
import { createDb } from "@/db";
import { products } from "@/db/schema";
import { currentViewer } from "@/lib/viewer";
import { canViewPrices } from "@/lib/access";
import Link from "next/link";

export const dynamic = "force-dynamic";

const fmt = (n: number) => n.toLocaleString("ko-KR");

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
      <div className="topbar">
        <span className="logo">B2B-DEMO</span>
        {!viewer.memberId && <Link href="/login">로그인</Link>}
        {viewer.memberStatus === "PENDING" && <span className="badge st-PENDING">승인 대기 중</span>}
      </div>
      <h1>상품 목록</h1>
      {!showPrice && (
        <p className="muted">
          단가는 승인된 거래처에만 공개됩니다.{" "}
          {!viewer.memberId && <Link href="/signup">기업 회원가입</Link>}
        </p>
      )}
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
              <td className="num">
                {showPrice ? (
                  `${fmt(p.basePrice)}원`
                ) : (
                  <span className="badge st-PENDING">승인 후 공개</span>
                )}
              </td>
              <td className="num">{p.moq}</td>
              <td className="num">{p.orderMultiple}</td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={6} className="muted">
                등록된 상품이 없습니다.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </main>
  );
}
