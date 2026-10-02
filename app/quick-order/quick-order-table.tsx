"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { DataGrid } from "@/components/ui";

interface Row {
  id: string;
  sku: string;
  name: string;
  unit: string;
  price: number;
  moq: number;
  orderMultiple: number;
}

const fmt = (n: number) => n.toLocaleString("ko-KR");

function qtyError(qty: number, moq: number, mult: number): string | null {
  if (qty <= 0) return null;
  if (qty < moq) return `MOQ ${moq}`;
  if (qty % mult !== 0) return `${mult}배수`;
  return null;
}

export default function QuickOrderTable({ products }: { products: Row[] }) {
  const router = useRouter();
  const [qtys, setQtys] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");

  const total = useMemo(
    () =>
      products.reduce(
        (s, p) => s + (qtys[p.id] ?? 0) * p.price,
        0,
      ),
    [qtys, products],
  );

  async function addAll() {
    setBusy(true);
    setMsg("");
    setErrors({});
    const items = products
      .filter((p) => (qtys[p.id] ?? 0) > 0)
      .map((p) => ({ productId: p.id, qty: qtys[p.id] }));
    if (items.length === 0) {
      setBusy(false);
      setMsg("수량을 입력하세요");
      return;
    }
    try {
      const res = await fetch("/api/cart/bulk", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ items }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setMsg(data.error ?? "일괄 담기에 실패했습니다.");
        return;
      }
      const errs: Record<string, string> = {};
      for (const e of data.errors ?? []) errs[e.productId] = e.error;
      setErrors(errs);
      setMsg(`${data.added}개 품목을 장바구니에 담았습니다.`);
      setQtys((prev) => {
        const next = { ...prev };
        for (const it of items) if (!errs[it.productId]) delete next[it.productId];
        return next;
      });
      router.refresh();
    } catch {
      setMsg("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <DataGrid
        mobileCards
        cols={["SKU", "품명", "단가", "MOQ", "배수", "수량", "금액", null]}
        rows={products.map((p) => {
          const qty = qtys[p.id] ?? 0;
          const err = qtyError(qty, p.moq, p.orderMultiple) ?? errors[p.id];
          return {
            key: p.id,
            error: !!err,
            cells: [
              <span className="num">{p.sku}</span>,
              <span className="commerce-product-name">{p.name}</span>,
              <span className="num">{fmt(p.price)}</span>,
              <span className="num">{p.moq}</span>,
              <span className="num">{p.orderMultiple}</span>,
              <input
                type="number"
                min={0}
                step={p.orderMultiple}
                value={qty || ""}
                placeholder="0"
                aria-label={`${p.name} 주문 수량`}
                aria-invalid={!!err}
                aria-describedby={err ? `qo-err-${p.id}` : undefined}
                onChange={(e) =>
                  setQtys((prev) => ({ ...prev, [p.id]: Number(e.target.value) }))
                }
              />,
              <span className="num">{qty > 0 ? fmt(qty * p.price) : "-"}</span>,
              err ? (
                <span id={`qo-err-${p.id}`} className="badge st-REJECTED">
                  {err}
                </span>
              ) : null,
            ],
          };
        })}
      />
      <div className="order-summary">
        <span>
          합계 공급가 <strong className="num">{fmt(total)}원</strong>
        </span>
        <button className="btn" onClick={addAll} disabled={busy}>
          {busy ? "담는 중…" : "선택 품목 일괄 담기"}
        </button>
      </div>
      {msg && <p className="muted">{msg}</p>}
    </>
  );
}
