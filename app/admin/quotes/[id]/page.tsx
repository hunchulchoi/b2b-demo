import { redirect, notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { quotes, quoteItems, accounts } from "@/db/schema";
import { requireRole } from "@/lib/rbac";
import { formatKSTDateTime } from "@/lib/format-date";
import { PageHeader, StatusBadge } from "@/components/ui";
import IssueForm from "./issue-form";

export const dynamic = "force-dynamic";

export default async function AdminQuoteEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const admin = await requireRole("quotes");
  if (!admin) redirect("/login");
  const { id } = await params;

  const db = createDb();
  const q = await db.query.quotes.findFirst({ where: eq(quotes.id, id) });
  if (!q) notFound();
  const acc = await db.query.accounts.findFirst({ where: eq(accounts.id, q.accountId) });
  const items = await db.query.quoteItems.findMany({ where: eq(quoteItems.quoteId, id) });

  return (
    <main className="wrap wide">
      <PageHeader
        title={`견적 작성 — ${q.quoteNo}`}
        sub={`${acc?.name ?? ""} · 요청일: ${formatKSTDateTime(q.createdAt)} (KST)`}
        actions={<StatusBadge status={q.status} />}
      />
      {q.requestNote && <p className="muted">요청 메모: {q.requestNote}</p>}
      {q.status === "REQUESTED" ? (
        <IssueForm quoteId={q.id} items={items} defaultShippingFee={q.shippingFee ?? 0} />
      ) : (
        <p className="muted">이미 처리된 견적입니다.</p>
      )}
    </main>
  );
}
