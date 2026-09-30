"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { DEMO_ACCOUNTS, type DemoAccountPreset } from "@/lib/demo-accounts";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [activeAccount, setActiveAccount] = useState<string | null>(null);

  async function loginWithCredentials(loginEmail: string, loginPass: string) {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: loginEmail, password: loginPass }),
      });
      if (res.ok) {
        const { role } = await res.json();
        router.push(role === "BUYER" ? "/products" : "/admin");
        router.refresh();
        // 페이지 전환 완료 전까지 중복 클릭을 방지하되, soft-nav 지연 시 복구되도록 안전 타이머 설정
        setTimeout(() => {
          setBusy(false);
          setActiveAccount(null);
        }, 4000);
        return;
      } else {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? "로그인 실패");
      }
    } catch {
      setError("로그인 처리 중 네트워크 오류가 발생했습니다.");
    }
    setBusy(false);
    setActiveAccount(null);
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await loginWithCredentials(email, password);
  }

  async function handleQuickLogin(acc: DemoAccountPreset) {
    setEmail(acc.email);
    setPassword(acc.password);
    setActiveAccount(acc.id);
    await loginWithCredentials(acc.email, acc.password);
  }

  return (
    <main className="wrap narrow">
      <div style={{ marginBottom: 20, textAlign: "center" }}>
        <h1 style={{ margin: "0 0 6px" }}>로그인</h1>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>
          B2B 폐쇄몰 주문·견적 시스템
        </p>
      </div>

      <form onSubmit={onSubmit} className="card form">
        <label>
          이메일
          <input
            name="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="이메일을 입력하세요"
            required
          />
        </label>
        <label>
          비밀번호
          <input
            name="password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="비밀번호를 입력하세요"
            required
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button type="submit" className="btn" disabled={busy}>
          {busy && !activeAccount ? "확인 중…" : "로그인"}
        </button>
        <p className="muted">
          아직 계정이 없으신가요? <a href="/signup">기업 회원가입</a>
        </p>
      </form>

      <section
        className="card"
        aria-label="테스트 계정 빠른 로그인"
        style={{ marginTop: 24 }}
      >
        <div style={{ borderBottom: "1px solid var(--line)", paddingBottom: 12, marginBottom: 16 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0, color: "var(--ink)" }}>
              테스트 계정 빠른 로그인
            </h2>
            <span className="badge st-INFO" style={{ fontSize: 11 }}>원클릭 체험</span>
          </div>
          <p className="muted" style={{ margin: "4px 0 0", fontSize: 13, lineHeight: 1.5 }}>
            버튼을 클릭하면 해당 권한의 테스트 계정으로 즉시 로그인됩니다.
          </p>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {DEMO_ACCOUNTS.map((acc) => {
            const isLoading = busy && activeAccount === acc.id;
            return (
              <div
                key={acc.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 12,
                  padding: "12px 14px",
                  background: "var(--bg)",
                  border: "1px solid var(--line)",
                  borderRadius: "var(--radius)",
                  flexWrap: "wrap",
                }}
              >
                <div style={{ minWidth: 180, flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                    <strong style={{ fontSize: 14, color: "var(--ink)" }}>{acc.roleTitle}</strong>
                    <span className={acc.badgeClass} style={{ fontSize: 11 }}>{acc.badgeText}</span>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--ink-2)", fontFamily: "monospace", marginBottom: 2 }}>
                    {acc.email} <span style={{ color: "var(--ink-3)" }}>/ {acc.password}</span>
                  </div>
                  <div style={{ fontSize: 12, color: "var(--ink-3)" }}>
                    {acc.description}
                  </div>
                </div>
                <div>
                  <button
                    type="button"
                    className="btn sm"
                    data-testid={`quick-login-${acc.id}`}
                    disabled={busy}
                    onClick={() => handleQuickLogin(acc)}
                    aria-label={`${acc.roleTitle} 계정으로 빠른 로그인`}
                  >
                    {isLoading ? "로그인 중…" : "바로 로그인"}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </main>
  );
}
