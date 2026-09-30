"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

interface Item {
  id: string;
  sku: string;
  productName: string;
  unit: string;
  qty: number;
  unitPrice: number;
  taxType: string;
}

const fmt = (n: number) => n.toLocaleString("ko-KR");

export default function IssueForm({
  quoteId,
  items,
  defaultShippingFee,
}: {
  quoteId: string;
  items: Item[];
  defaultShippingFee: number;
}) {
  const router = useRouter();
  const [prices, setPrices] = useState<Record<string, number>>(
    Object.fromEntries(items.map((i) => [i.id, i.unitPrice])),
  );
  const [shippingFee, setShippingFee] = useState(defaultShippingFee);
  const [shippingFeeReason, setShippingFeeReason] = useState("");
  const [adminNote, setAdminNote] = useState("");
  const [validDays, setValidDays] = useState(14);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const supply = items.reduce((s, i) => s + (prices[i.id] ?? 0) * i.qty, 0);
  const vat = items.reduce(
    (s, i) => s + (i.taxType === "TAXABLE" ? Math.round((prices[i.id] ?? 0) * i.qty * 0.1) : 0),
    0,
  );

  async function submit() {
    setBusy(true);
    setErr("");
    try {
      const res = await fetch(`/api/admin/quotes/${quoteId}/issue`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          lines: items.map((i) => ({ quoteItemId: i.id, unitPrice: prices[i.id] ?? i.unitPrice })),
          shippingFee,
          shippingFeeReason: shippingFeeReason || undefined,
          adminNote: adminNote || undefined,
          validDays,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        router.push("/admin/quotes");
      } else {
        setErr(data.error ?? "견적 발행에 실패했습니다.");
        setBusy(false);
      }
    } catch {
      setErr("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해주세요.");
      setBusy(false);
    }
  }

  return (
    <>
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>SKU</th>
              <th>품명</th>
              <th>수량</th>
              <th>요청 단가</th>
              <th style={{ width: 130 }}>확정 단가</th>
              <th>공급가</th>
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
                <td>
                  <input
                    type="number"
                    min={0}
                    value={prices[i.id]}
                    aria-label={`${i.productName} 확정 단가`}
                    onChange={(e) =>
                      setPrices((p) => ({ ...p, [i.id]: Number(e.target.value) }))
                    }
                  />
                </td>
                <td className="num">{fmt((prices[i.id] ?? 0) * i.qty)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card form" style={{ marginTop: 16, maxWidth: 480 }}>
        <label>
          배송비(원) — 공급가 기준 자동계산된 기본값 조정 가능
          <input
            type="number"
            min={0}
            value={shippingFee}
            onChange={(e) => setShippingFee(Number(e.target.value))}
          />
        </label>
        <label>
          배송비 조정 사유
          <input value={shippingFeeReason} onChange={(e) => setShippingFeeReason(e.target.value)} />
        </label>
        <label>
          유효기간(일)
          <input
            type="number"
            min={1}
            value={validDays}
            onChange={(e) => setValidDays(Number(e.target.value))}
          />
        </label>
        <label>
          관리자 메모
          <input value={adminNote} onChange={(e) => setAdminNote(e.target.value)} />
        </label>
      </div>
      <div className="order-summary">
        <span className="muted">
          공급가 {fmt(supply)} + 부가세 {fmt(vat)} + 배송비 {fmt(shippingFee)}
        </span>
        <strong className="num">합계 {fmt(supply + vat + shippingFee)}원</strong>
        <button className="btn" onClick={submit} disabled={busy}>
          {busy ? "발행 중…" : "견적 발행"}
        </button>
      </div>
      {err && <p className="form-error">{err}</p>}
    </>
  );
}
