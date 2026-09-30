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
    try {
      const res = await fetch(`/api/quotes/${quoteId}/convert`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        router.push(`/orders/${data.order.id}`);
      } else {
        setErr(data.error ?? "주문 전환에 실패했습니다.");
        setBusy(false);
        router.refresh();
      }
    } catch {
      setErr("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해주세요.");
      setBusy(false);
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
