import { redirect, notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { createDb } from "@/db";
import { orders, orderItems, shipments } from "@/db/schema";
import { currentViewer } from "@/lib/viewer";
import { isAdmin } from "@/lib/session";
import { PageHeader, StatusBadge } from "@/components/ui";
import ReorderButton from "./reorder-button";
import OrderActions from "./order-actions";

export const dynamic = "force-dynamic";
const fmt = (n: number) => n.toLocaleString("ko-KR");
const LABEL: Record<string, string> = {
  CREATED: "주문생성",
  PAYMENT_PENDING: "입금대기",
  PAID: "결제완료",
  PREPARING: "준비중",
  SHIPPED: "발송",
  DELIVERED: "배송완료",
  CANCELLED: "취소",
  RETURNED: "반품",
  REFUNDED: "환불완료",
};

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

  return (
    <main className="wrap wide">
      <PageHeader
        title={`주문 ${o.orderNo}`}
        sub={o.quoteId ? "견적 전환 주문" : undefined}
        actions={
          <>
            <StatusBadge status={o.status} label={LABEL[o.status]} /> <ReorderButton orderId={o.id} />{" "}
            <OrderActions orderId={o.id} status={o.status} />
          </>
        }
      />
      {o.status === "PAYMENT_PENDING" && (
        <p className="muted">
          입금 기한: {o.paymentDueAt?.toISOString().slice(0, 16).replace("T", " ")} (48시간 미입금 시
          자동 취소)
        </p>
      )}
      {shipment?.trackingNo && (
        <p className="muted">
          {shipment.courier} <span className="num">{shipment.trackingNo}</span>
          {shipment.trackingUrl && (
            <>
              {" "}
              <a href={shipment.trackingUrl} target="_blank" rel="noreferrer">
                배송추적 ↗
              </a>
            </>
          )}
        </p>
      )}
      <table className="table">
        <thead>
          <tr>
            <th>SKU</th>
            <th>품명</th>
            <th>수량</th>
            <th>단가(확정)</th>
            <th>공급가</th>
            <th>부가세</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id}>
              <td className="num">{i.sku}</td>
              <td>
                {i.productName}
                {i.stockCheckFlag && <span className="badge st-PENDING">재고확인</span>}
              </td>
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
          공급가 {fmt(o.supplyTotal)} + 부가세 {fmt(o.vatTotal + o.shippingVat)} + 배송비{" "}
          {fmt(o.shippingFee)}
        </span>
        <strong className="num">합계 {fmt(o.grandTotal)}원</strong>
      </div>
    </main>
  );
}
