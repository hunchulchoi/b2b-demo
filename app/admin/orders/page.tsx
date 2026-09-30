import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import { createDb } from "@/db";
import { orders, accounts } from "@/db/schema";
import { can, requireRole } from "@/lib/rbac";
import { getSession } from "@/lib/session";
import { formatKSTDateTime } from "@/lib/format-date";
import { PageHeader, StatusBadge, EmptyState } from "@/components/ui";
import ConfirmPaymentButton from "./confirm-button";
import CancelPaymentButton from "./cancel-button";
import RefundButton from "./refund-button";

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

export default async function AdminOrdersPage() {
  const me = await getSession();
  if (!me || (!can(me.role, "orders") && !can(me.role, "payments"))) redirect("/login");

  const canPayments = can(me.role, "payments");
  const canRefunds = can(me.role, "refunds");

  const db = createDb();
  const rows = await db
    .select({
      o: orders,
      company: accounts.name,
    })
    .from(orders)
    .leftJoin(accounts, eq(orders.accountId, accounts.id))
    .orderBy(desc(orders.createdAt));

  return (
    <main className="wrap wide">
      <PageHeader title="주문 관리" />
      {rows.length === 0 ? (
        <EmptyState message="주문이 없습니다" />
      ) : (
        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>주문번호</th>
                <th>거래처</th>
                <th>상태</th>
                <th>결제수단</th>
                <th>합계</th>
                <th>입금기한 (KST)</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ o, company }) => (
                <tr key={o.id}>
                  <td className="num">{o.orderNo}</td>
                  <td>{company}</td>
                  <td>
                    <StatusBadge status={o.status} label={LABEL[o.status]} />
                  </td>
                  <td>{o.paymentMethod === "BANK_TRANSFER" ? "무통장" : (o.paymentMethod ?? "-")}</td>
                  <td className="num">{fmt(o.grandTotal)}원</td>
                  <td className="num">
                    {o.paymentDueAt ? formatKSTDateTime(o.paymentDueAt) : "-"}
                  </td>
                  <td className="btn-row">
                    {canPayments && o.status === "PAYMENT_PENDING" && o.paymentMethod === "BANK_TRANSFER" && (
                      <ConfirmPaymentButton orderId={o.id} />
                    )}
                    {canRefunds && (o.status === "PAID" || o.status === "PREPARING") && (
                      <CancelPaymentButton orderId={o.id} />
                    )}
                    {canRefunds && o.status === "RETURNED" && <RefundButton orderId={o.id} />}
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
