"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function CheckoutActions() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  // RULE-Q4: 세션당 고정 키 — 더블클릭/재시도 시 동일 주문 반환
  const [idemKey] = useState(() => crypto.randomUUID());

  async function call(path: string, body: object, done: (d: { order?: { id: string }; quote?: { id: string } }) => string) {
    setBusy(true);
    setErr("");
    const res = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    if (res.ok) router.push(done(data));
    else {
      setErr(data.error ?? "실패");
      setBusy(false);
    }
  }

  return (
    <span className="btn-row">
      <button
        className="btn secondary"
        disabled={busy}
        onClick={() => {
          const note = prompt("견적 요청 메모 (선택)") ?? undefined;
          call("/api/quotes", { note }, (d) => `/quotes/${d.quote!.id}`);
        }}
      >
        견적 요청
      </button>
      <button
        className="btn"
        disabled={busy}
        onClick={() =>
          call(
            "/api/orders",
            { paymentMethod: "BANK_TRANSFER", idempotencyKey: idemKey },
            (d) => `/orders/${d.order!.id}`,
          )
        }
      >
        주문하기(무통장)
      </button>
      {err && <span className="form-error">{err}</span>}
    </span>
  );
}
