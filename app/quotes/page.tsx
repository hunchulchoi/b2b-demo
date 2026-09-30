import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { createDb } from "@/db";
import { quotes } from "@/db/schema";
import { currentViewer } from "@/lib/viewer";
import { formatKSTDate } from "@/lib/format-date";
import { PageHeader, StatusBadge, EmptyState } from "@/components/ui";

export const dynamic = "force-dynamic";
const fmt = (n: number) => n.toLocaleString("ko-KR");
const LABEL: Record<string, string> = {
  REQUESTED: "검토중",
  ISSUED: "발행됨",
  CONVERTED: "주문전환",
  EXPIRED: "만료",
  REJECTED: "반려",
  CANCELLED: "취소",
};

export default async function QuotesPage() {
  const viewer = await currentViewer();
  if (!viewer.memberId || !viewer.accountId) redirect("/login");
  const db = createDb();
  const rows = await db.query.quotes.findMany({
    where: eq(quotes.accountId, viewer.accountId),
    orderBy: [desc(quotes.createdAt)],
  });

  return (
    <main className="wrap wide">
      <PageHeader title="견적 내역" />
      {rows.length === 0 ? (
        <EmptyState message="견적 요청 내역이 없습니다" />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>견적번호</th>
                <th>상태</th>
                <th>유효기간</th>
                <th>합계</th>
                <th>요청일 (KST)</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((q) => (
                <tr key={q.id}>
                  <td>
                    <Link href={`/quotes/${q.id}`} className="num">
                      {q.quoteNo}
                    </Link>
                  </td>
                  <td>
                    <StatusBadge status={q.status} label={LABEL[q.status]} />
                  </td>
                  <td className="num">{q.validUntil ?? "-"}</td>
                  <td className="num">{q.status === "REQUESTED" ? "-" : `${fmt(q.grandTotal)}원`}</td>
                  <td className="muted">{formatKSTDate(q.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
