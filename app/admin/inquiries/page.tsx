import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { createDb } from "@/db";
import { inquiries, accounts } from "@/db/schema";
import { requireRole } from "@/lib/rbac";
import { PageHeader, StatusBadge, EmptyState, DataGrid } from "@/components/ui";
import AnswerForm from "./answer-form";

export const dynamic = "force-dynamic";

export default async function AdminInquiriesPage() {
  const admin = await requireRole("inquiries");
  if (!admin) redirect("/login");
  const db = createDb();
  const rows = await db
    .select({ q: inquiries, company: accounts.name })
    .from(inquiries)
    .leftJoin(accounts, eq(inquiries.accountId, accounts.id))
    .orderBy(desc(inquiries.createdAt))
    .limit(100);

  return (
    <main className="wrap wide">
      <PageHeader title="1:1 문의 관리" />
      {rows.length === 0 ? (
        <EmptyState message="문의가 없습니다" />
      ) : (
        <DataGrid
          min={320}
          cols={["거래처", "제목", "상태", "내용/답변", null]}
          rows={rows.map(({ q, company }) => ({
            key: q.id,
            cells: [
              company,
              q.title,
              <StatusBadge status={q.status} label={q.status === "OPEN" ? "접수" : "답변완료"} />,
              <span className="muted" style={{ textAlign: "left" }}>
                {q.body.slice(0, 60)}
                {q.answer ? <div>↳ {q.answer.slice(0, 60)}</div> : null}
              </span>,
              q.status === "OPEN" ? <AnswerForm inquiryId={q.id} /> : null,
            ],
          }))}
        />
      )}
    </main>
  );
}
