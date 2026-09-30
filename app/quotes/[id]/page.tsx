import { redirect, notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { quotes, quoteItems } from "@/db/schema";
import { currentViewer } from "@/lib/viewer";
import { isAdmin } from "@/lib/session";
import { formatKSTDate } from "@/lib/format-date";
import { PageHeader, StatusBadge } from "@/components/ui";
import ConvertButton from "./convert-button";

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

export default async function QuoteDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const viewer = await currentViewer();
  if (!viewer.memberId) redirect("/login");

  const db = createDb();
  const q = await db.query.quotes.findFirst({ where: eq(quotes.id, id) });
  if (!q) notFound();
  // RULE-Q5: 자사 견적 또는 관리자만
  if (q.accountId !== viewer.accountId && !isAdmin(viewer.role ?? "")) notFound();

  const items = await db.query.quoteItems.findMany({ where: eq(quoteItems.quoteId, id) });

  const isIssued = q.status === "ISSUED";
  const isRequested = q.status === "REQUESTED";
  const isConverted = q.status === "CONVERTED";
  const isTerminated = ["EXPIRED", "REJECTED", "CANCELLED"].includes(q.status);
  const hasConfirmedPrice = isIssued || isConverted || q.issuedAt != null;

  return (
    <main className="wrap wide">
      <PageHeader
        title={`견적서 ${q.quoteNo}`}
        sub={q.validUntil ? `유효기간: ~${q.validUntil}까지 유효` : isRequested ? "관리자 견적 검토 중" : undefined}
        actions={<StatusBadge status={q.status} label={LABEL[q.status]} />}
      />

      {isRequested && (
        <div className="notice-box" style={{ borderLeftColor: "var(--warn)" }}>
          <strong>※ 견적 검토 진행 중:</strong> 현재 관리자가 품목별 전용 단가 및 공급 조건을 검토하고 있습니다. 
          관리자 발행 완료 전까지 단가 및 예상 합계는 변경될 수 있습니다.
        </div>
      )}

      {isIssued && (
        <div className="notice-box">
          <strong>※ B2B 확정 견적 단가 스냅샷:</strong> 견적 발행 시점의 품목 규격 및 단가가 고정되었으며, 
          추후 기준 단가가 변동되더라도 유효기한 내 확정 단가로 1클릭 주문 전환이 가능합니다.
        </div>
      )}

      {isConverted && (
        <div className="notice-box" style={{ borderLeftColor: "var(--ok)" }}>
          <strong>※ 주문 전환 완료:</strong> 본 견적서는 확정 주문서로 전환 체결되었습니다.
        </div>
      )}

      {isTerminated && (
        <div className="notice-box" style={{ borderLeftColor: "var(--danger)" }}>
          <strong>※ {LABEL[q.status]} 견적서:</strong> 본 견적서는 {LABEL[q.status]} 처리되어 주문 전환이 불가능합니다. 
          필요 시 신규 견적 요청(RFQ)을 접수해 주세요.
        </div>
      )}

      <div className="card" style={{ marginBottom: 24, padding: "18px 24px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 16 }}>
        <div>
          <span className="muted" style={{ display: "block", fontSize: 12 }}>견적 번호</span>
          <span className="num" style={{ fontWeight: 600, fontSize: 14 }}>{q.quoteNo}</span>
        </div>
        <div>
          <span className="muted" style={{ display: "block", fontSize: 12 }}>견적 요청일 (KST)</span>
          <span className="num" style={{ fontSize: 14 }}>{formatKSTDate(q.createdAt)}</span>
        </div>
        <div>
          <span className="muted" style={{ display: "block", fontSize: 12 }}>유효 기한</span>
          <span className="num" style={{ fontSize: 14 }}>{q.validUntil ?? (isRequested ? "발행 시 확정" : "-")}</span>
        </div>
        {q.requestNote && (
          <div style={{ gridColumn: "1 / -1" }}>
            <span className="muted" style={{ display: "block", fontSize: 12 }}>요청자 메모</span>
            <div style={{ fontSize: 14, marginTop: 2 }}>{q.requestNote}</div>
          </div>
        )}
        {q.adminNote && (
          <div style={{ gridColumn: "1 / -1" }}>
            <span className="muted" style={{ display: "block", fontSize: 12 }}>관리자 메모</span>
            <div style={{ fontSize: 14, marginTop: 2 }}>{q.adminNote}</div>
          </div>
        )}
      </div>

      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th style={{ width: 140 }}>SKU</th>
              <th>품명</th>
              <th style={{ width: 100 }}>수량</th>
              <th style={{ width: 130 }}>{hasConfirmedPrice ? "확정 단가" : "요청 시점 단가"}</th>
              <th style={{ width: 130 }}>{hasConfirmedPrice ? "공급가액" : "예상 공급가"}</th>
              <th style={{ width: 110 }}>부가세</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td className="num">{i.sku}</td>
                <td>{i.productName}</td>
                <td className="num">
                  {i.qty} {i.unit}
                </td>
                <td className="num">{fmt(i.unitPrice)}원</td>
                <td className="num">{fmt(i.supplyAmount)}원</td>
                <td className="num">{fmt(i.vatAmount)}원</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div
        className="card"
        style={{
          marginTop: 24,
          display: "flex",
          flexDirection: "column",
          gap: 14,
          maxWidth: 480,
          marginLeft: "auto",
        }}
      >
        <div style={{ fontSize: 15, fontWeight: 700, borderBottom: "1px solid var(--line)", paddingBottom: 8 }}>
          {hasConfirmedPrice ? "견적 확정 금액 합계" : isRequested ? "견적 예상 금액 (검토중)" : "견적 요청 금액"}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
          <span className="muted">{hasConfirmedPrice ? "공급가액 합계" : "예상 공급가액"}</span>
          <strong className="num">{fmt(q.supplyTotal)}원</strong>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
          <span className="muted">부가가치세</span>
          <strong className="num">{fmt(q.vatTotal + q.shippingVat)}원</strong>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
          <span className="muted">
            배송비 {q.shippingFeeReason ? `(${q.shippingFeeReason})` : ""}
          </span>
          <strong className="num">{fmt(q.shippingFee ?? 0)}원</strong>
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontSize: 18,
            fontWeight: 700,
            borderTop: "2px solid var(--line)",
            paddingTop: 12,
            color: "var(--ink)",
          }}
        >
          <span>{hasConfirmedPrice ? "견적 총액 (확정)" : isRequested ? "예상 총액" : "견적 총액"}</span>
          <span className="num" style={{ color: "var(--accent)" }}>
            {fmt(q.grandTotal)}원
          </span>
        </div>
        {isIssued && (
          <div style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}>
            <ConvertButton quoteId={q.id} />
          </div>
        )}
      </div>
    </main>
  );
}
