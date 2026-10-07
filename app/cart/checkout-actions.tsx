"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { PG_SCOPE_NOTICE } from "@/lib/commerce-scope";

export default function CheckoutActions() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  // RULE-Q4: 세션당 고정 키 — 더블클릭/재시도 시 동일 주문 반환
  const [idemKey] = useState(() => crypto.randomUUID());

  async function call(path: string, body: object, done: (d: { order?: { id: string }; quote?: { id: string } }) => string) {
    setBusy(true);
    setErr("");
    try {
      const res = await fetch(path, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        router.push(done(data));
      } else {
        setErr(data.error ?? "요청 처리에 실패했습니다.");
        setBusy(false);
      }
    } catch {
      setErr("네트워크 오류가 발생했습니다. 잠시 후 다시 시도해주세요.");
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 10 }}>
        <button
          className="btn secondary"
          style={{ flex: 1 }}
          disabled={busy}
          onClick={() => {
            const note = prompt("견적 요청 메모 (선택 사항)");
            if (note === null) return; // 사용자가 취소한 경우 요청하지 않음
            call("/api/quotes", { note: note.trim() || undefined }, (d) => `/quotes/${d.quote!.id}`);
          }}
        >
          {busy ? "처리 중…" : "견적 요청하기 (RFQ)"}
        </button>
        <button
          className="btn"
          style={{ flex: 1 }}
          disabled={busy}
          onClick={() =>
            call(
              "/api/orders",
              { paymentMethod: "BANK_TRANSFER", idempotencyKey: idemKey },
              (d) => `/orders/${d.order!.id}`,
            )
          }
        >
          {busy ? "처리 중…" : "주문하기 (무통장)"}
        </button>
      </div>
      <div className="muted" style={{ fontSize: 12, lineHeight: 1.4 }}>
        ※ [견적 요청]: 대량 주문 단가 협의 접수 · [주문하기]: 무통장 주문 생성·관리자 수동 입금 확인
      </div>
      <p className="scope-note">{PG_SCOPE_NOTICE}</p>
      {err && <div className="form-error">{err}</div>}
    </div>
  );
}
