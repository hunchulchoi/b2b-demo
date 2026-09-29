"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function DecisionButtons({ memberId }: { memberId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function decide(action: "approve" | "reject") {
    const reason =
      action === "reject" ? (prompt("반려 사유를 입력하세요") ?? "").trim() : "";
    if (action === "reject" && !reason) return;
    setBusy(true);
    await fetch(`/api/admin/members/${memberId}/decision`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, reason }),
    });
    setBusy(false);
    router.refresh();
  }

  return (
    <span className="btn-row">
      <button className="btn sm" disabled={busy} onClick={() => decide("approve")}>
        승인
      </button>
      <button className="btn sm danger" disabled={busy} onClick={() => decide("reject")}>
        반려
      </button>
    </span>
  );
}
