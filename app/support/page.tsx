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

      <section className="support-intro" aria-labelledby="support-intro-title">
        <div className="support-intro-copy">
          <span className="support-eyebrow">B2B-DEMO SUPPORT</span>
          <h2 className="support-intro-title" id="support-intro-title">거래에 필요한 답을 빠르게 찾아보세요</h2>
          <p className="support-banner-desc">
            공지와 자주 묻는 질문을 확인하고, 해결이 필요하면 전담 매니저에게 문의해 주세요.
          </p>
        </div>
        <div className="support-service-hours">
          <span className="support-hours-label">고객센터 운영시간</span>
          <strong>평일 09:00 ~ 18:00</strong>
          <span>점심 12:00 ~ 13:00 · 주말 및 공휴일 휴무</span>
          <span className="support-response-note">영업일 기준 24시간 이내 답변</span>
        </div>
      </section>

      <SupportTabs tabs={TABS} active={active} />

      <section role="tabpanel" id={`panel-${active}`} aria-labelledby={`tab-${active}`}>
        {active === "notice" &&
          (noticeRows.length === 0 ? (
            <EmptyState message="공지가 없습니다" />
          ) : (
            <div className="support-accordion">
              {noticeRows.map((n) => (
                <details key={n.id} className={`support-accordion-item ${n.isPinned ? "is-pinned" : ""}`}>
                  <summary className="support-accordion-summary">
                    <div className="support-summary-main">
                      <div className="support-summary-tags">
                        {n.isPinned ? (
                          <span className="support-badge pinned">고정 공지</span>
                        ) : (
                          <span className="support-badge general">일반 공지</span>
                        )}
                        <span className="support-summary-date">{formatKSTDate(n.createdAt)}</span>
                      </div>
                      <div className="support-summary-title">{n.title}</div>
                    </div>
                    <span className="accordion-chevron" aria-hidden="true">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </span>
                  </summary>
                  <div className="accordion-body">
                    <div className="support-notice-content">{n.body}</div>
                  </div>
                </details>
              ))}
            </div>
          ))}

        {active === "faq" &&
          (faqRows.length === 0 ? (
            <EmptyState message="FAQ가 없습니다" />
          ) : (
            <div className="support-accordion">
              {faqRows.map((f) => (
                <details key={f.id} className="support-accordion-item">
                  <summary className="support-accordion-summary">
                    <div className="support-summary-main">
                      <div className="support-summary-tags">
                        <span className="support-badge category">{f.category}</span>
                      </div>
                      <div className="support-summary-title">
                        <span className="faq-q-mark">Q.</span> {f.question}
                      </div>
                    </div>
                    <span className="accordion-chevron" aria-hidden="true">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="6 9 12 15 18 9" />
                      </svg>
                    </span>
                  </summary>
                  <div className="accordion-body">
                    <div className="faq-answer-box">
                      <span className="faq-a-mark" aria-hidden="true">A</span>
                      <div className="faq-answer-text">{f.answer}</div>
                    </div>
                  </div>
                </details>
              ))}
            </div>
          ))}

        {active === "inquiry" &&
          (canInquire ? (
            <>
              <InquiryForm />
              {myInquiries.length > 0 && (
                <div style={{ marginTop: 32 }}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16 }}>
                    <h3 style={{ fontSize: 18, fontWeight: 700, margin: 0 }}>내 1:1 문의 내역</h3>
                    <span className="badge" style={{ fontSize: 12 }}>총 {myInquiries.length}건</span>
                  </div>
                  <div className="support-accordion">
                    {myInquiries.map((q) => (
                      <details key={q.id} className="support-accordion-item">
                        <summary className="support-accordion-summary">
                          <div className="support-summary-main">
                            <div className="support-summary-tags">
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
                              <span className="support-summary-date">{formatKSTDate(q.createdAt)}</span>
                            </div>
                            <div className="support-summary-title">{q.title}</div>
                          </div>
                          <span className="accordion-chevron" aria-hidden="true">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="6 9 12 15 18 9" />
                            </svg>
                          </span>
                        </summary>
                        <div className="accordion-body">
                          <div className="inquiry-question-box">
                            <div className="inquiry-box-label">문의 내용</div>
                            <div className="inquiry-question-text">{q.body}</div>
                          </div>
                          {q.answer ? (
                            <div className="inquiry-answer-box">
                              <div className="inquiry-answer-header">
                                <span className="support-badge answered">운영팀 답변</span>
                              </div>
                              <div className="inquiry-answer-text">{q.answer}</div>
                            </div>
                          ) : (
                            <div className="inquiry-pending-box">
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                                <circle cx="12" cy="12" r="10" />
                                <polyline points="12 6 12 12 16 14" />
                              </svg>
                              담당자가 문의 내용을 확인하고 있습니다. 영업일 기준 신속히 답변 드리겠습니다.
                            </div>
                          )}
                        </div>
                      </details>
                    ))}
                  </div>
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
