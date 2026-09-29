"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function LoginPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const fd = new FormData(e.currentTarget);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: fd.get("email"), password: fd.get("password") }),
    });
    setBusy(false);
    if (res.ok) {
      const { role } = await res.json();
      router.push(role === "BUYER" ? "/products" : "/admin");
      router.refresh();
    } else setError((await res.json()).error ?? "로그인 실패");
  }

  return (
    <main className="wrap narrow">
      <h1>로그인</h1>
      <form onSubmit={onSubmit} className="card form">
        <label>
          이메일 <input name="email" type="email" required />
        </label>
        <label>
          비밀번호 <input name="password" type="password" required />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="btn" disabled={busy}>
          {busy ? "확인 중…" : "로그인"}
        </button>
        <p className="muted">
          아직 계정이 없으신가요? <a href="/signup">기업 회원가입</a>
        </p>
      </form>
    </main>
  );
}
