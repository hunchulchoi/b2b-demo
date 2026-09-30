"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function SignupPage() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const res = await fetch("/api/auth/signup", {
      method: "POST",
      body: new FormData(e.currentTarget),
    });
    setBusy(false);
    if (res.ok) setDone(true);
    else setError((await res.json()).error ?? "가입 실패");
  }

  if (done)
    return (
      <main className="wrap narrow">
        <h1>가입 신청 완료</h1>
        <p className="sub">
          관리자 승인 후 이용 가능합니다. 승인 결과는 등록하신 이메일로 안내됩니다.
        </p>
        <a className="btn" href="/login">
          로그인으로
        </a>
      </main>
    );

  return (
    <main className="wrap narrow">
      <h1>기업 회원가입</h1>
      <p className="sub">거래처 승인제 폐쇄몰입니다. 사업자등록증을 첨부해 주세요.</p>
      <form onSubmit={onSubmit} className="card form">
        <h2>기업 정보</h2>
        <label>
          기업명 <input name="companyName" required />
        </label>
        <label>
          사업자등록번호 <input name="businessNumber" placeholder="1234567890" required />
        </label>
        <label>
          대표자명 <input name="representative" required />
        </label>
        <label>
          사업자등록증 <input name="businessLicense" type="file" accept="image/*,.pdf" required />
        </label>
        <h2>담당자 계정</h2>
        <label>
          담당자명 <input name="memberName" required />
        </label>
        <label>
          이메일 <input name="email" type="email" required />
        </label>
        <label>
          비밀번호 <input name="password" type="password" minLength={8} required />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button className="btn" disabled={busy}>
          {busy ? "처리 중…" : "가입 신청"}
        </button>
      </form>
    </main>
  );
}
