"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function RefundButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function run() {
    const reason = prompt("환불 사유") ?? "관리자 수동환불";
    setBusy(true);
    const res = await fetch(`/api/admin/orders/${orderId}/refund`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ reason }),
    });
    if (!res.ok) alert((await res.json()).error ?? "실패");
    setBusy(false);
    router.refresh();
  }

  return (
    <button className="btn sm secondary" onClick={run} disabled={busy}>
      수동환불
    </button>
  );
}
