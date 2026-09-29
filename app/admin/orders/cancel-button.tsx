"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function CancelPaymentButton({ orderId }: { orderId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function run() {
    const amountStr = prompt("취소 금액 (비우면 전액 취소)") ?? "";
    const reason = prompt("취소 사유") ?? "관리자 취소";
    setBusy(true);
    const res = await fetch(`/api/admin/orders/${orderId}/cancel-payment`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ amount: amountStr ? Number(amountStr) : undefined, reason }),
    });
    if (!res.ok) alert((await res.json()).error ?? "실패");
    setBusy(false);
    router.refresh();
  }

  return (
    <button className="btn sm danger" onClick={run} disabled={busy}>
      결제취소
    </button>
  );
}
