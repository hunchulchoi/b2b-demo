import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { createDb } from "@/db";
import { inquiries, accounts } from "@/db/schema";
import { requireRole } from "@/lib/rbac";
import { PageHeader, StatusBadge, EmptyState } from "@/components/ui";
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
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>거래처</th>
                <th>제목</th>
                <th>상태</th>
                <th>내용/답변</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ q, company }) => (
                <tr key={q.id}>
                  <td>{company}</td>
                  <td>{q.title}</td>
                  <td>
                    <StatusBadge status={q.status} label={q.status === "OPEN" ? "접수" : "답변완료"} />
                  </td>
                  <td className="muted">
                    {q.body.slice(0, 60)}
                    {q.answer ? <div>↳ {q.answer.slice(0, 60)}</div> : null}
                  </td>
                  <td>{q.status === "OPEN" && <AnswerForm inquiryId={q.id} />}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
