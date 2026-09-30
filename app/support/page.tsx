import { desc, eq } from "drizzle-orm";
import { createDb } from "@/db";
import { notices, faqs, inquiries } from "@/db/schema";
import { currentViewer } from "@/lib/viewer";
import { formatKSTDate } from "@/lib/format-date";
import { PageHeader, StatusBadge, EmptyState } from "@/components/ui";
import InquiryForm from "./inquiry-form";

export const dynamic = "force-dynamic";

export default async function SupportPage() {
  const db = createDb();
  const viewer = await currentViewer();
  const [noticeRows, faqRows, myInquiries] = await Promise.all([
    db.query.notices.findMany({ orderBy: [desc(notices.isPinned), desc(notices.createdAt)], limit: 20 }),
    db.query.faqs.findMany({ orderBy: [faqs.sortOrder] }),
    viewer.accountId
      ? db.query.inquiries.findMany({
          where: eq(inquiries.accountId, viewer.accountId),
          orderBy: [desc(inquiries.createdAt)],
        })
      : Promise.resolve([]),
  ]);

  return (
    <main className="wrap">
      <PageHeader title="고객센터" sub="공지사항, 자주 묻는 질문(FAQ) 및 1:1 거래처 지원" />

      <h2>공지사항</h2>
      {noticeRows.length === 0 ? (
        <EmptyState message="공지가 없습니다" />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <tbody>
              {noticeRows.map((n) => (
                <tr key={n.id}>
                  <td>{n.isPinned ? <StatusBadge status="PINNED" label="고정" /> : null} {n.title}</td>
                  <td className="muted" style={{ textAlign: "right" }}>{formatKSTDate(n.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h2 style={{ marginTop: 32 }}>자주 묻는 질문</h2>
      {faqRows.length === 0 ? (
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
      )}

      {viewer.memberId && viewer.accountId && (
        <>
          <h2 style={{ marginTop: 32 }}>1:1 문의</h2>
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
                      <td>{q.title}</td>
                      <td>
                        <StatusBadge
                          status={q.status}
                          label={q.status === "OPEN" ? "접수" : q.status === "ANSWERED" ? "답변완료" : "종료"}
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
      )}
    </main>
  );
}
