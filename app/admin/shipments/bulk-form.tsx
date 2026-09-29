"use client";

import { useState } from "react";

interface RowError {
  orderNo: string;
  reason: string;
}

export default function BulkForm() {
  const [csv, setCsv] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: unknown[]; errors: RowError[] } | null>(null);

  async function submit() {
    setBusy(true);
    const res = await fetch("/api/admin/shipments/bulk", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ csv }),
    });
    setResult(await res.json());
    setBusy(false);
  }

  return (
    <div className="card form">
      <label>
        CSV (주문번호,택배사,송장번호)
        <textarea
          rows={8}
          value={csv}
          onChange={(e) => setCsv(e.target.value)}
          placeholder={"PO-20260929-0001,CJ대한통운,1234567890\nPO-20260929-0002,한진택배,987654321"}
          style={{ fontFamily: "var(--mono)", fontSize: 13 }}
        />
      </label>
      <button className="btn" onClick={submit} disabled={busy || !csv.trim()}>
        {busy ? "등록 중…" : "일괄 등록"}
      </button>
      {result && (
        <p className="muted">
          성공 {result.ok.length}건{result.errors.length ? ` · 실패 ${result.errors.length}건` : ""}
        </p>
      )}
      {result && result.errors.length > 0 && (
        <table className="table compact">
          <thead>
            <tr>
              <th>주문번호</th>
              <th>사유</th>
            </tr>
          </thead>
          <tbody>
            {result.errors.map((e, i) => (
              <tr key={i} className="row-error">
                <td className="num">{e.orderNo}</td>
                <td>{e.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
