import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { createDb } from "@/db";
import { members, accounts } from "@/db/schema";
import { requireRole } from "@/lib/rbac";
import { PageHeader, StatusBadge, EmptyState, DataGrid } from "@/components/ui";
import DecisionButtons from "./decision-buttons";

export const dynamic = "force-dynamic";

const STATUS_LABEL: Record<string, string> = {
  PENDING: "승인대기",
  APPROVED: "승인",
  REJECTED: "반려",
  SUSPENDED: "정지",
};

export default async function AdminMembersPage() {
  const admin = await requireRole("members");
  if (!admin) redirect("/login");

  const db = createDb();
  const rows = await db
    .select({
      id: members.id,
      accountId: members.accountId,
      email: members.email,
      name: members.name,
      status: members.status,
      createdAt: members.createdAt,
      company: accounts.name,
      businessNumber: accounts.businessNumber,
      license: accounts.businessLicenseUrl,
    })
    .from(members)
    .leftJoin(accounts, eq(members.accountId, accounts.id))
    .orderBy(desc(members.createdAt));

  return (
    <main className="wrap wide">
      <PageHeader title="가입 승인 관리" />
      {rows.length === 0 ? (
        <EmptyState message="회원이 없습니다" />
      ) : (
        <DataGrid
          cols={["기업명", { label: "사업자번호", num: false }, "담당자", "이메일", "첨부", "상태", "처리"]}
          rows={rows.map((r) => ({
            key: r.id,
            cells: [
              r.company ?? "-",
              <span className="num">{r.businessNumber ?? "-"}</span>,
              r.name,
              r.email,
              r.license ? (
                <a
                  href={`/api/admin/members/${r.id}/license`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: "var(--accent)", textDecoration: "none", fontWeight: 600 }}
                  aria-label={`${r.company ?? r.name} 사업자등록증 열람`}
                >
                  📎 열람
                </a>
              ) : (
                "-"
              ),
              <StatusBadge status={r.status} label={STATUS_LABEL[r.status]} />,
              r.status === "PENDING" && r.accountId ? (
                <DecisionButtons memberId={r.id} />
              ) : (
                "-"
              ),
            ],
          }))}
        />
      )}
    </main>
  );
}
