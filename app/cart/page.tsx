import { redirect } from "next/navigation";
import { createDb } from "@/db";
import { currentViewer } from "@/lib/viewer";
import { canOrder } from "@/lib/access";
import { getCartDetail } from "@/lib/services/cart";
import { PageHeader, EmptyState } from "@/components/ui";
import CartActions from "./cart-actions";
import CheckoutActions from "./checkout-actions";

export const dynamic = "force-dynamic";
const fmt = (n: number) => n.toLocaleString("ko-KR");

export default async function CartPage() {
  const viewer = await currentViewer();
  if (!viewer.memberId) redirect("/login");
  if (!canOrder(viewer)) redirect("/products");

  const detail = await getCartDetail(createDb(), viewer.memberId, viewer.accountId ?? null);

  return (
    <main className="wrap wide">
      <PageHeader title="장바구니" />
      {detail.items.length === 0 ? (
        <EmptyState message="장바구니가 비어 있습니다" />
      ) : (
        <>
          <table className="table">
            <thead>
              <tr>
                <th>SKU</th>
                <th>품명</th>
                <th>단가</th>
                <th>수량</th>
                <th>공급가</th>
                <th>부가세</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {detail.items.map((i) => (
                <tr key={i.id}>
                  <td className="num">{i.sku}</td>
                  <td>{i.name}</td>
                  <td className="num">{fmt(i.unitPrice)}</td>
                  <td className="num">
                    {i.qty} {i.unit}
                  </td>
                  <td className="num">{fmt(i.supplyAmount)}</td>
                  <td className="num">{fmt(i.vatAmount)}</td>
                  <td>
                    <CartActions itemId={i.id} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="order-summary">
            <span className="muted">
              공급가 {fmt(detail.supplyTotal)} + 부가세 {fmt(detail.vatTotal)} + 배송비{" "}
              {fmt(detail.shippingFee + detail.shippingVat)}(부가세 포함)
            </span>
            <strong className="num">합계 {fmt(detail.grandTotal)}원</strong>
            <CheckoutActions />
          </div>
        </>
      )}
    </main>
  );
}
