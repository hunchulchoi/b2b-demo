"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ConvertButton({ quoteId }: { quoteId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function convert() {
    setBusy(true);
    setErr("");
    const res = await fetch(`/api/quotes/${quoteId}/convert`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    const data = await res.json();
    if (res.ok) router.push(`/orders/${data.order.id}`);
    else {
      setErr(data.error ?? "전환 실패");
      setBusy(false);
      router.refresh();
    }
  }

  return (
    <>
      <button className="btn" onClick={convert} disabled={busy}>
        {busy ? "전환 중…" : "주문 전환"}
      </button>
      {err && <span className="form-error">{err}</span>}
    </>
  );
}
