"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ReorderButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    const res = await fetch(`/api/orders/${orderId}/reorder`, { method: "POST" });
    const data = await res.json();
    if (res.ok) {
      if (data.skipped?.length)
        alert(`${data.skipped.length}개 품목 제외: ${data.skipped.map((s: { sku: string }) => s.sku).join(", ")}`);
      router.push("/cart");
    } else {
      alert(data.error ?? "재주문 실패");
      setBusy(false);
    }
  }

  return (
    <button className="btn secondary" onClick={run} disabled={busy}>
      {busy ? "담는 중…" : "재주문"}
    </button>
  );
}
