import { redirect } from "next/navigation";
import Link from "next/link";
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
      <PageHeader
        title="장바구니"
        sub="대량 발주 시 [견적 요청]으로 단가를 협의하거나 [주문하기]로 즉시 발주할 수 있습니다."
      />
      {detail.items.length === 0 ? (
        <div style={{ textAlign: "center", padding: "64px 24px" }} className="card">
          <EmptyState message="장바구니에 담긴 품목이 없습니다." />
          <div className="btn-row" style={{ justifyContent: "center", marginTop: 20 }}>
            <Link href="/products" className="btn sm">
              상품 카탈로그 둘러보기
            </Link>
            <Link href="/quick-order" className="btn sm secondary">
              대량 퀵 오더 패드 이동
            </Link>
          </div>
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th style={{ width: 140 }}>SKU</th>
                  <th>품명</th>
                  <th style={{ width: 120 }}>단가 (공급가)</th>
                  <th style={{ width: 100 }}>수량</th>
                  <th style={{ width: 130 }}>공급가액</th>
                  <th style={{ width: 110 }}>부가세 (10%)</th>
                  <th style={{ width: 70 }}></th>
                </tr>
              </thead>
              <tbody>
                {detail.items.map((i) => (
                  <tr key={i.id}>
                    <td className="num">{i.sku}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{i.name}</div>
                    </td>
                    <td className="num">{fmt(i.unitPrice)}원</td>
                    <td className="num">
                      {i.qty} {i.unit}
                    </td>
                    <td className="num">{fmt(i.supplyAmount)}원</td>
                    <td className="num">{fmt(i.vatAmount)}원</td>
                    <td>
                      <CartActions itemId={i.id} />
                    </td>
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
              gap: 16,
              maxWidth: 520,
              marginLeft: "auto",
            }}
          >
            <div style={{ fontSize: 15, fontWeight: 700, borderBottom: "1px solid var(--line)", paddingBottom: 10 }}>
              최종 결제 예상 금액
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
              <span className="muted">공급가액 합계</span>
              <strong className="num">{fmt(detail.supplyTotal)}원</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
              <span className="muted">부가가치세 (10%)</span>
              <strong className="num">{fmt(detail.vatTotal)}원</strong>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
              <span className="muted">배송비 (부가세 포함)</span>
              <strong className="num">{fmt(detail.shippingFee + detail.shippingVat)}원</strong>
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
                {fmt(detail.grandTotal)}원
              </span>
            </div>
            <div style={{ borderTop: "1px solid var(--line)", paddingTop: 16 }}>
              <CheckoutActions />
            </div>
          </div>
        </>
      )}
    </main>
  );
}
