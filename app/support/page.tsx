import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { createDb } from "@/db";
import { notices, faqs, inquiries } from "@/db/schema";
import { currentViewer } from "@/lib/viewer";
import { canOrder } from "@/lib/access";
import { formatKSTDate } from "@/lib/format-date";
import { PageHeader, StatusBadge, EmptyState } from "@/components/ui";
import InquiryForm from "./inquiry-form";
import SupportTabs from "./support-tabs";

export const dynamic = "force-dynamic";

const TABS = [
  { key: "notice", label: "공지사항" },
  { key: "faq", label: "자주 묻는 질문" },
  { key: "inquiry", label: "1:1 문의" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

export default async function SupportPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const { tab } = await searchParams;
  const active: TabKey = TABS.find((t) => t.key === tab)?.key ?? "notice";

  const db = createDb();
  const viewer = await currentViewer();
  const canInquire = canOrder(viewer);

  const [noticeRows, faqRows, myInquiries] = await Promise.all([
    active === "notice"
      ? db.query.notices.findMany({
          orderBy: [desc(notices.isPinned), desc(notices.createdAt)],
          limit: 20,
        })
      : Promise.resolve([]),
    active === "faq"
      ? db.query.faqs.findMany({ orderBy: [faqs.sortOrder] })
      : Promise.resolve([]),
    active === "inquiry" && canInquire
      ? db.query.inquiries.findMany({
          where: eq(inquiries.accountId, viewer.accountId!),
          orderBy: [desc(inquiries.createdAt)],
        })
      : Promise.resolve([]),
  ]);

  return (
    <main className="wrap">
      <PageHeader title="고객센터" sub="공지사항, 자주 묻는 질문(FAQ) 및 1:1 거래처 지원" />

      <SupportTabs tabs={TABS} active={active} />

      <section role="tabpanel" id={`panel-${active}`} aria-labelledby={`tab-${active}`}>
        {active === "notice" &&
          (noticeRows.length === 0 ? (
            <EmptyState message="공지가 없습니다" />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <tbody>
                  {noticeRows.map((n) => (
                    <tr key={n.id}>
                      <td>
                        <details>
                          <summary>
                            {n.isPinned ? <StatusBadge status="PINNED" label="고정" /> : null}{" "}
                            {n.title}
                          </summary>
                          <p className="muted" style={{ margin: "8px 0 0" }}>
                            {n.body}
                          </p>
                        </details>
                      </td>
                      <td className="muted" style={{ textAlign: "right" }}>
                        {formatKSTDate(n.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {active === "faq" &&
          (faqRows.length === 0 ? (
            <EmptyState message="FAQ가 없습니다" />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <tbody>
                  {faqRows.map((f) => (
                    <tr key={f.id}>
                      <td className="muted" style={{ width: 90 }}>
                        {f.category}
                      </td>
                      <td>
                        <details>
                          <summary>{f.question}</summary>
                          <p className="muted" style={{ margin: "8px 0 0" }}>
                            {f.answer}
                          </p>
                        </details>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}

        {active === "inquiry" &&
          (canInquire ? (
            <>
              <InquiryForm />
              {myInquiries.length > 0 && (
                <div className="table-wrap" style={{ marginTop: 16 }}>
                  <table className="table">
                    <thead>
                      <tr>
                        <th>제목</th>
                        <th>상태</th>
                        <th>답변</th>
                        <th>작성일 (KST)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {myInquiries.map((q) => (
                        <tr key={q.id}>
                          <td>
                            <details>
                              <summary>{q.title}</summary>
                              <p className="muted" style={{ margin: "4px 0 0" }}>
                                {q.body}
                              </p>
                            </details>
                          </td>
                          <td>
                            <StatusBadge
                              status={q.status}
                              label={
                                q.status === "OPEN"
                                  ? "접수"
                                  : q.status === "ANSWERED"
                                    ? "답변완료"
                                    : "종료"
                              }
                            />
                          </td>
                          <td className="muted">{q.answer ?? "-"}</td>
                          <td className="muted">{formatKSTDate(q.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : (
            <div className="card" style={{ padding: 24, textAlign: "center" }}>
              {viewer.memberId ? (
                <p className="muted" style={{ margin: 0 }}>
                  거래처 승인 심사가 완료된 후 1:1 문의를 이용할 수 있습니다.
                </p>
              ) : (
                <>
                  <p className="muted" style={{ margin: "0 0 16px" }}>
                    1:1 문의는 승인된 거래처 회원만 이용할 수 있습니다.
                  </p>
                  <Link href="/login" className="btn sm">
                    로그인
                  </Link>
                </>
              )}
            </div>
          ))}
      </section>
    </main>
  );
}
