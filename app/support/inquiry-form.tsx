"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function InquiryForm() {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function submit() {
    setBusy(true);
    setErr("");
    const res = await fetch("/api/inquiries", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ title, body }),
    });
    const data = await res.json();
    setBusy(false);
    if (res.ok) {
      setTitle("");
      setBody("");
      router.refresh();
    } else setErr(data.error ?? "등록 실패");
  }

  return (
    <div className="card form">
      <label>
        제목
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        내용
        <textarea rows={4} value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      <button className="btn" onClick={submit} disabled={busy || !title.trim() || !body.trim()}>
        {busy ? "등록 중…" : "문의 등록"}
      </button>
      {err && <p className="form-error">{err}</p>}
    </div>
  );
}
