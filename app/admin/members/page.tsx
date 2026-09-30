import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { createDb } from "@/db";
import { members, accounts } from "@/db/schema";
import { requireRole } from "@/lib/rbac";
import { PageHeader, StatusBadge, EmptyState } from "@/components/ui";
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
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>기업명</th>
                <th>사업자번호</th>
                <th>담당자</th>
                <th>이메일</th>
                <th>첨부</th>
                <th>상태</th>
                <th>처리</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{r.company ?? "-"}</td>
                  <td className="num">{r.businessNumber ?? "-"}</td>
                  <td>{r.name}</td>
                  <td>{r.email}</td>
                  <td className="num">
                    {r.license ? (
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
                    )}
                  </td>
                  <td>
                    <StatusBadge status={r.status} label={STATUS_LABEL[r.status]} />
                  </td>
                  <td>
                    {r.status === "PENDING" && r.accountId ? (
                      <DecisionButtons memberId={r.id} />
                    ) : (
                      "-"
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
