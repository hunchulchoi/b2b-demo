"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function OrderActions({ orderId, status }: { orderId: string; status: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function call(path: string, body: object) {
    setBusy(true);
    const res = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) alert((await res.json()).error ?? "실패");
    setBusy(false);
    router.refresh();
  }

  return (
    <>
      {(status === "CREATED" || status === "PAYMENT_PENDING") && (
        <button
          className="btn secondary"
          disabled={busy}
          onClick={() => {
            if (confirm("주문을 취소하시겠습니까?"))
              call(`/api/orders/${orderId}/cancel`, { reason: "고객 취소" });
          }}
        >
          주문 취소
        </button>
      )}
      {status === "DELIVERED" && (
        <button
          className="btn secondary"
          disabled={busy}
          onClick={() => {
            const reason = prompt("반품 사유");
            if (reason?.trim()) call(`/api/orders/${orderId}/return`, { reason });
          }}
        >
          반품 요청
        </button>
      )}
    </>
  );
}
