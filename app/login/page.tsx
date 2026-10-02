"use client";

import { useState, useRef, useEffect } from "react";
import { useRouter } from "next/navigation";
import { DEMO_ACCOUNTS, type DemoAccountPreset } from "@/lib/demo-accounts";
import { NET_TERMS_SCOPE_NOTICE } from "@/lib/commerce-scope";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [activeAccount, setActiveAccount] = useState<string | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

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
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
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
    <main className="login-backdrop">
      <div className="login-container">
        <div className="login-header">
          <h1>로그인</h1>
          <p>
            B2B 폐쇄몰 기업 전용 주문·견적 플랫폼
          </p>
        </div>

        <div className="login-form-wrap">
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
            {error && (
              <p className="form-error" role="alert" aria-live="polite">
                {error}
              </p>
            )}
            <button
              type="submit"
              className="btn"
              disabled={busy}
              aria-busy={busy && !activeAccount}
            >
              {busy && !activeAccount ? "확인 중…" : "로그인"}
            </button>
            <p className="muted">
              아직 계정이 없으신가요? <a href="/signup">기업 회원가입</a>
            </p>
          </form>
        </div>

        <section
          className="quick-login-section"
          aria-label="테스트 계정 빠른 로그인"
        >
          <div className="quick-login-header">
            <div className="quick-login-header-top">
              <h2 className="quick-login-title">
                테스트 계정 빠른 로그인
              </h2>
              <span className="badge st-INFO quick-login-badge">원클릭 체험</span>
            </div>
            <p className="muted quick-login-sub">
              원하는 역할의 카드를 확인하고 버튼을 클릭하면 테스트 계정으로 즉시 로그인됩니다.
            </p>
          </div>

          <div className="quick-login-grid">
            {DEMO_ACCOUNTS.map((acc) => {
              const isLoading = busy && activeAccount === acc.id;
              return (
                <div
                  key={acc.id}
                  className="quick-login-card"
                >
                  <div className="quick-login-card-content">
                    <div className="quick-login-card-header">
                      <strong>{acc.roleTitle}</strong>
                      <span className={`${acc.badgeClass} quick-login-badge`}>{acc.badgeText}</span>
                    </div>
                    <div className="quick-login-creds">
                      {acc.email} / {acc.password}
                    </div>
                    <div className="quick-login-desc">
                      {acc.description}
                    </div>
                    {acc.id === "buyer" && (
                      <div className="quick-login-desc">
                        {NET_TERMS_SCOPE_NOTICE}
                      </div>
                    )}
                  </div>
                  <div>
                    <button
                      type="button"
                      className="btn sm"
                      data-testid={`quick-login-${acc.id}`}
                      disabled={busy}
                      aria-busy={isLoading}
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
      </div>
    </main>
  );
}
