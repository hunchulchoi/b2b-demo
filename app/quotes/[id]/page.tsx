import { redirect, notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { quotes, quoteItems } from "@/db/schema";
import { currentViewer } from "@/lib/viewer";
import { isAdmin } from "@/lib/session";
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

  return (
    <main className="wrap wide">
      <PageHeader
        title={`견적 ${q.quoteNo}`}
        sub={q.validUntil ? `유효기간 ~${q.validUntil}` : undefined}
        actions={<StatusBadge status={q.status} label={LABEL[q.status]} />}
      />
      {q.requestNote && <p className="muted">요청 메모: {q.requestNote}</p>}
      {q.adminNote && <p className="muted">관리자 메모: {q.adminNote}</p>}
      <table className="table">
        <thead>
          <tr>
            <th>SKU</th>
            <th>품명</th>
            <th>수량</th>
            <th>단가</th>
            <th>공급가</th>
            <th>부가세</th>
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
              <td className="num">{fmt(i.unitPrice)}</td>
              <td className="num">{fmt(i.supplyAmount)}</td>
              <td className="num">{fmt(i.vatAmount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="order-summary">
        <span className="muted">
          공급가 {fmt(q.supplyTotal)} + 부가세 {fmt(q.vatTotal + q.shippingVat)} + 배송비{" "}
          {fmt(q.shippingFee ?? 0)}
          {q.shippingFeeReason ? ` (${q.shippingFeeReason})` : ""}
        </span>
        <strong className="num">합계 {fmt(q.grandTotal)}원</strong>
        {q.status === "ISSUED" && <ConvertButton quoteId={q.id} />}
      </div>
    </main>
  );
}
