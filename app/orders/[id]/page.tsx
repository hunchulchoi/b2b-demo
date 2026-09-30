import { redirect, notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { orders, orderItems, shipments } from "@/db/schema";
import { currentViewer } from "@/lib/viewer";
import { isAdmin } from "@/lib/session";
import { formatKSTDateTime } from "@/lib/format-date";
import { PageHeader, StatusBadge } from "@/components/ui";
import ReorderButton from "./reorder-button";
import OrderActions from "./order-actions";

export const dynamic = "force-dynamic";
const fmt = (n: number) => n.toLocaleString("ko-KR");
const LABEL: Record<string, string> = {
  CREATED: "주문접수",
  PAYMENT_PENDING: "입금대기",
  PAID: "결제완료",
  PREPARING: "준비중",
  SHIPPED: "발송완료",
  DELIVERED: "배송완료",
  CANCELLED: "주문취소",
  RETURNED: "반품완료",
  REFUNDED: "환불완료",
};

const ORDER_STEPS = [
  { key: "CREATED", label: "주문접수" },
  { key: "PAYMENT_PENDING", label: "입금대기" },
  { key: "PAID", label: "결제완료" },
  { key: "PREPARING", label: "준비중" },
  { key: "SHIPPED", label: "발송" },
  { key: "DELIVERED", label: "배송완료" },
];

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const viewer = await currentViewer();
  if (!viewer.memberId) redirect("/login");

  const db = createDb();
  const o = await db.query.orders.findFirst({ where: eq(orders.id, id) });
  if (!o) notFound();
  if (o.accountId !== viewer.accountId && !isAdmin(viewer.role ?? "")) notFound();

  const items = await db.query.orderItems.findMany({ where: eq(orderItems.orderId, id) });
  const shipment = await db.query.shipments.findFirst({ where: eq(shipments.orderId, id) });

  const currentStepIdx = ORDER_STEPS.findIndex((s) => s.key === o.status);
  const isAbnormal = ["CANCELLED", "RETURNED", "REFUNDED"].includes(o.status);

  return (
    <main className="wrap wide">
      <PageHeader
        title={`주문서 ${o.orderNo}`}
        sub={o.quoteId ? "견적 전환 주문 (불변 스냅샷 연동)" : "일반 발주 주문"}
        actions={
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <StatusBadge status={o.status} label={LABEL[o.status]} />
            <ReorderButton orderId={o.id} />
            <OrderActions orderId={o.id} status={o.status} />
          </div>
        }
      />

      <div className="notice-box">
        <strong>※ B2B 불변 주문 스냅샷:</strong> 주문 체결 시점의 공급가, 부가세, 품목 규격이 
        불변 레코드로 영구 보존되며 마스터 단가 변경의 영향을 받지 않습니다.
      </div>

      {/* 주문 상태 프로세스 바 (텍스트 대비 4.5:1 준수) */}
      {!isAbnormal ? (
        <div
          className="card"
          style={{
            marginBottom: 24,
            padding: "16px 20px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            overflowX: "auto",
            gap: 12,
          }}
        >
          {ORDER_STEPS.map((step, idx) => {
            const isPassed = currentStepIdx > idx;
            const isCurrent = currentStepIdx === idx;
            return (
              <div
                key={step.key}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  fontWeight: isCurrent ? 700 : 500,
                  color: isCurrent ? "var(--accent)" : isPassed ? "var(--ink)" : "var(--ink-2)",
                  fontSize: 13,
                  whiteSpace: "nowrap",
                }}
              >
                <span
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: "50%",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: isCurrent ? "var(--accent)" : isPassed ? "var(--ok)" : "#f0f2ed",
                    border: isCurrent || isPassed ? "none" : "1px solid var(--line)",
                    color: isCurrent || isPassed ? "#ffffff" : "var(--ink-2)",
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  {isPassed ? "✓" : idx + 1}
                </span>
                <span>{step.label}</span>
                {idx < ORDER_STEPS.length - 1 && (
                  <span style={{ color: "var(--ink-3)", marginLeft: 6 }}>›</span>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div style={{ marginBottom: 20 }}>
          <span className="badge st-REJECTED" style={{ padding: "6px 14px", fontSize: 13 }}>
            주문 처리 상태: {LABEL[o.status]}
          </span>
        </div>
      )}

      {/* 결제 및 배송 안내 카드 (한국 표준시 KST) */}
      <div
        className="card"
        style={{
          marginBottom: 24,
          padding: "18px 24px",
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
          gap: 16,
        }}
      >
        <div>
          <span className="muted" style={{ display: "block", fontSize: 12 }}>결제 수단</span>
          <span style={{ fontWeight: 600, fontSize: 14 }}>
            {o.paymentMethod === "BANK_TRANSFER" ? "무통장 입금" : (o.paymentMethod ?? "-")}
          </span>
        </div>
        <div>
          <span className="muted" style={{ display: "block", fontSize: 12 }}>주문 일시 (KST)</span>
          <span className="num" style={{ fontSize: 14 }}>
            {formatKSTDateTime(o.createdAt)}
          </span>
        </div>
        {o.status === "PAYMENT_PENDING" && o.paymentDueAt && (
          <div>
            <span className="muted" style={{ display: "block", fontSize: 12 }}>입금 기한 (KST)</span>
            <span className="num" style={{ color: "var(--danger)", fontWeight: 700, fontSize: 14 }}>
              ~{formatKSTDateTime(o.paymentDueAt)} (48시간 자동 취소)
            </span>
          </div>
        )}
        {shipment?.trackingNo && (
          <div>
            <span className="muted" style={{ display: "block", fontSize: 12 }}>배송 송장 정보</span>
            <span style={{ fontSize: 14 }}>
              {shipment.courier} <strong className="num">{shipment.trackingNo}</strong>
              {shipment.trackingUrl && (
                <a
                  href={shipment.trackingUrl}
                  target="_blank"
                  rel="noreferrer"
                  style={{ marginLeft: 6, color: "var(--accent)", textDecoration: "none", fontWeight: 600 }}
                >
                  배송조회 ↗
                </a>
              )}
            </span>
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
              <th style={{ width: 120 }}>단가 (확정)</th>
              <th style={{ width: 130 }}>공급가액</th>
              <th style={{ width: 110 }}>부가세</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id}>
                <td className="num">{i.sku}</td>
                <td>
                  <span style={{ fontWeight: 600 }}>{i.productName}</span>
                  {i.stockCheckFlag && <span className="badge st-PENDING" style={{ marginLeft: 6 }}>재고확인</span>}
                </td>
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
          주문 결제 금액 내역
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
          <span className="muted">공급가액 합계</span>
          <strong className="num">{fmt(o.supplyTotal)}원</strong>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
          <span className="muted">부가가치세 (10%)</span>
          <strong className="num">{fmt(o.vatTotal + o.shippingVat)}원</strong>
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
          <span className="muted">배송비</span>
          <strong className="num">{fmt(o.shippingFee)}원</strong>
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
          <span>총 결제금액</span>
          <span className="num" style={{ color: "var(--accent)" }}>
            {fmt(o.grandTotal)}원
          </span>
        </div>
      </div>
    </main>
  );
}
