import { redirect } from "next/navigation";
import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { createDb } from "@/db";
import { orders } from "@/db/schema";
import { currentViewer } from "@/lib/viewer";
import { formatKSTDateTime, formatKSTDate } from "@/lib/format-date";
import { PageHeader, StatusBadge, EmptyState, DataGrid } from "@/components/ui";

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

export default async function OrdersPage() {
  const viewer = await currentViewer();
  if (!viewer.memberId || !viewer.accountId) redirect("/login");
  const db = createDb();
  const rows = await db.query.orders.findMany({
    where: eq(orders.accountId, viewer.accountId),
    orderBy: [desc(orders.createdAt)],
  });

  return (
    <main className="wrap wide">
      <PageHeader title="주문 내역" />
      {rows.length === 0 ? (
        <EmptyState message="주문 내역이 없습니다" />
      ) : (
        <DataGrid
          cols={["주문번호", "상태", "결제수단", "합계", "입금기한 (KST)", "주문일 (KST)"]}
          rows={rows.map((o) => ({
            key: o.id,
            cells: [
              <Link href={`/orders/${o.id}`} className="num">
                {o.orderNo}
              </Link>,
              <StatusBadge status={o.status} label={LABEL[o.status]} />,
              o.paymentMethod === "BANK_TRANSFER" ? "무통장" : (o.paymentMethod ?? "-"),
              <span className="num">{fmt(o.grandTotal)}원</span>,
              <span className="num">
                {o.paymentDueAt ? formatKSTDateTime(o.paymentDueAt) : "-"}
              </span>,
              <span className="muted">{formatKSTDate(o.createdAt)}</span>,
            ],
          }))}
        />
      )}
    </main>
  );
}
