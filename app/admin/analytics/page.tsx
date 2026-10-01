import { redirect } from "next/navigation";
import { createDb } from "@/db";
import { requireRole } from "@/lib/rbac";
import { salesSummary, accountSales } from "@/lib/services/analytics";
import { PageHeader, DataGrid } from "@/components/ui";

export const dynamic = "force-dynamic";
const fmt = (n: number) => n.toLocaleString("ko-KR");

export default async function AdminAnalyticsPage({
  searchParams,
}: {
  searchParams: Promise<{ days?: string }>;
}) {
  const admin = await requireRole("analytics");
  if (!admin) redirect("/login");
  const { days } = await searchParams;
  const daysN = Math.min(Math.max(Number(days) || 30, 1), 365);
  const from = new Date(Date.now() - daysN * 86400_000);

  const db = createDb();
  const [summary, rows] = await Promise.all([
    salesSummary(db, { from }),
    accountSales(db, { from }),
  ]);

  return (
    <main className="wrap wide">
      <PageHeader
        title="매출·거래처 대시보드"
        sub={`최근 ${daysN}일 — 매출은 결제완료(PAID~) 주문만 집계`}
      />
      <div className="stat-grid">
        <div className="card">
          <div className="muted">매출(결제완료)</div>
          <div className="stat-num">{fmt(summary.revenue)}원</div>
        </div>
        <div className="card">
          <div className="muted">결제완료 주문</div>
          <div className="stat-num">{summary.paidOrderCount}건</div>
        </div>
        <div className="card">
          <div className="muted">전체 주문(취소·환불 제외)</div>
          <div className="stat-num">{summary.orderCount}건</div>
        </div>
        <div className="card">
          <div className="muted">미수금 합계</div>
          <div className="stat-num">{fmt(rows.reduce((s, r) => s + r.receivable, 0))}원</div>
        </div>
      </div>

      <h2 style={{ marginTop: 32 }}>거래처별 발주·미수금</h2>
      <DataGrid
        cols={["거래처", "주문수", "매출", "미수금", "최근 주문"]}
        rows={rows.map((r) => ({
          key: r.accountId,
          cells: [
            r.accountName,
            <span className="num">{r.orderCount}</span>,
            <span className="num">{fmt(r.revenue)}</span>,
            <span className="num">{fmt(r.receivable)}</span>,
            <span className="muted">{r.lastOrderAt?.slice(0, 10) ?? "-"}</span>,
          ],
        }))}
      />
    </main>
  );
}
