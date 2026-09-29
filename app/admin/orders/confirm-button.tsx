"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function ConfirmPaymentButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function run() {
    const depositorName = prompt("입금자명 (선택)") ?? undefined;
    setBusy(true);
    const res = await fetch(`/api/admin/orders/${orderId}/confirm-payment`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ depositorName }),
    });
    if (!res.ok) alert((await res.json()).error ?? "실패");
    setBusy(false);
    router.refresh();
  }

  return (
    <button className="btn sm" onClick={run} disabled={busy}>
      입금확인
    </button>
  );
}
