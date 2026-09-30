import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { createDb } from "@/db";
import { quotes, accounts } from "@/db/schema";
import { requireRole } from "@/lib/rbac";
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

export default async function AdminQuotesPage() {
  const admin = await requireRole("quotes");
  if (!admin) redirect("/login");

  const db = createDb();
  const rows = await db
    .select({
      q: quotes,
      company: accounts.name,
    })
    .from(quotes)
    .leftJoin(accounts, eq(quotes.accountId, accounts.id))
    .orderBy(desc(quotes.createdAt));

  return (
    <main className="wrap wide">
      <PageHeader title="견적 요청 관리" />
      {rows.length === 0 ? (
        <EmptyState message="견적 요청이 없습니다" />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>견적번호</th>
                <th>거래처</th>
                <th>상태</th>
                <th>요청 합계</th>
                <th>요청일 (KST)</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ q, company }) => (
                <tr key={q.id}>
                  <td className="num">{q.quoteNo}</td>
                  <td>{company}</td>
                  <td>
                    <StatusBadge status={q.status} label={LABEL[q.status]} />
                  </td>
                  <td className="num">{fmt(q.grandTotal)}원</td>
                  <td className="muted">{formatKSTDate(q.createdAt)}</td>
                  <td>
                    {q.status === "REQUESTED" && (
                      <Link className="btn sm" href={`/admin/quotes/${q.id}`}>
                        견적 작성
                      </Link>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
