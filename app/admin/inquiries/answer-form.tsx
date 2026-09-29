"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function AnswerForm({ inquiryId }: { inquiryId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function run() {
    const answer = prompt("답변 내용");
    if (!answer?.trim()) return;
    setBusy(true);
    const res = await fetch(`/api/admin/inquiries/${inquiryId}/answer`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ answer }),
    });
    if (!res.ok) alert((await res.json()).error ?? "실패");
    setBusy(false);
    router.refresh();
  }

  return (
    <button className="btn sm" onClick={run} disabled={busy}>
      답변
    </button>
  );
}
