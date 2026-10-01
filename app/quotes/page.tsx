import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { createDb } from "@/db";
import { quotes } from "@/db/schema";
import { currentViewer } from "@/lib/viewer";
import { formatKSTDate } from "@/lib/format-date";
import { PageHeader, StatusBadge, EmptyState, DataGrid } from "@/components/ui";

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
        <DataGrid
          cols={["견적번호", "상태", "유효기간", "합계", "요청일 (KST)"]}
          rows={rows.map((q) => ({
            key: q.id,
            cells: [
              <Link href={`/quotes/${q.id}`} className="num">
                {q.quoteNo}
              </Link>,
              <StatusBadge status={q.status} label={LABEL[q.status]} />,
              <span className="num">{q.validUntil ?? "-"}</span>,
              <span className="num">
                {q.status === "REQUESTED" ? "-" : `${fmt(q.grandTotal)}원`}
              </span>,
              <span className="muted">{formatKSTDate(q.createdAt)}</span>,
            ],
          }))}
        />
      )}
    </main>
  );
}
