import Link from "next/link";
import { getSession } from "@/lib/session";
import { CSV_SCOPE_NOTICE, PG_SCOPE_NOTICE } from "@/lib/commerce-scope";

export const dynamic = "force-dynamic";

export default async function Home() {
  const me = await getSession();
  return (
    <main className="wrap wide">
      <section className="hero hero-layout">
        <div className="hero-stage">
          <img className="hero-image" src="/images/hero-procurement.webp" alt="" width={1536} height={1024} fetchPriority="high" />
        <div className="hero-copy">
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <span className="badge">기업 전용 폐쇄몰</span>
          <span className="badge st-INFO">Wishket 158766</span>
        </div>
        <h1>기업 전용 주문·견적 플랫폼</h1>
        <p className="sub" style={{ maxWidth: 640 }}>
          거래처 승인제 폐쇄몰 환경에서 거래처별 전용 특단가, 대량 발주(퀵오더),
          온라인 견적(RFQ)부터 확정 주문까지 빠르고 명확하게 연결합니다.
        </p>
        <div className="btn-row">
          <Link className="btn" href="/products">
            상품 탐색하기
          </Link>
          {me ? (
            <Link className="btn secondary" href="/quick-order">
              퀵 오더 패드
            </Link>
          ) : (
            <Link className="btn secondary" href="/signup">
              기업 회원가입 신청
            </Link>
          )}
        </div>
        </div>
        </div>
        <div className="hero-visual">
        <aside className="hero-workflow" aria-label="거래 흐름 요약">
          <div className="hero-workflow-heading"><span>기업 거래, 한곳에서</span><span className="badge">업무 흐름</span></div>
          <ol>
            <li><span className="hero-flow-number">01</span><div><strong>거래처 승인</strong><p>기업 인증 후 전용 단가 확인</p></div></li>
            <li><span className="hero-flow-number">02</span><div><strong>견적 확정</strong><p>여러 품목의 수량·공급가 협의</p></div></li>
            <li><span className="hero-flow-number">03</span><div><strong>주문·배송</strong><p>확정 단가로 발주하고 배송 조회</p></div></li>
          </ol>
          <div className="hero-workflow-foot">특단가 · MOQ · 주문 가격 스냅샷</div>
        </aside>
        </div>
        <p className="scope-note hero-scope">{PG_SCOPE_NOTICE}</p>
      </section>

      <section className="b2b-infographic-wrap" style={{ marginTop: 48 }} aria-labelledby="b2b-workflow-heading">
        <div className="b2b-infographic-header">
          <div>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
              <span className="badge st-INFO" style={{ fontSize: 11, fontWeight: 700 }}>B2B 표준 업무 절차</span>
              <span className="badge" style={{ fontSize: 11 }}>3단계 프로세스</span>
            </div>
            <h2 id="b2b-workflow-heading">B2B 표준 업무 흐름 안내</h2>
            <p className="muted" style={{ margin: 0 }}>
              글로벌 및 국내 선도 B2B 커머스(SparkLayer, 마켓봄, 신상마켓, 미스미) 벤치마킹 기반 업무 프로세스입니다.
            </p>
          </div>
        </div>

        <ol className="b2b-flow-track" style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {/* STEP 01 */}
          <li className="b2b-step-card step-1">
            <div className="b2b-step-card-top">
              <div className="b2b-step-icon accent" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <path d="m9 12 2 2 4-4" />
                </svg>
              </div>
              <span className="b2b-step-badge">01단계</span>
            </div>
            <h3 className="b2b-step-title">상품 탐색 &amp; 전용 단가 확인</h3>
            <div className="b2b-step-desc">
              사업자등록증 인증을 마친 승인 거래처에만 가격이 공개되며, 거래처별 계약 특단가와 등급 할인이 실시간 적용됩니다.
            </div>
            <div className="b2b-step-chips">
              <span className="b2b-chip ok">사업자 승인제</span>
              <span className="b2b-chip accent">1:1 계약 특단가</span>
              <span className="b2b-chip">VIP 등급할인</span>
            </div>
            <div style={{ marginTop: "auto", paddingTop: 12 }}>
              <Link href="/products" className="btn sm ghost" style={{ width: "100%", justifyContent: "center" }}>
                상품 목록 둘러보기 →
              </Link>
            </div>
            <div className="b2b-step-connector" aria-hidden="true">→</div>
          </li>

          {/* STEP 02 */}
          <li className="b2b-step-card step-2">
            <div className="b2b-step-card-top">
              <div className="b2b-step-icon warn" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect width="18" height="18" x="3" y="3" rx="2" />
                  <path d="M3 9h18" />
                  <path d="M3 15h18" />
                  <path d="M9 3v18" />
                </svg>
              </div>
              <span className="b2b-step-badge">02단계</span>
            </div>
            <h3 className="b2b-step-title">대량 발주 &amp; 온라인 견적 요청(RFQ)</h3>
            <div className="b2b-step-desc">
              퀵오더로 여러 품목을 장바구니에 담은 뒤 견적 요청 또는 무통장 발주를 선택할 수 있습니다.
            </div>
            <p className="muted">{CSV_SCOPE_NOTICE}</p>
            <div className="b2b-step-chips">
              <span className="b2b-chip warn">수십 품목 퀵오더</span>
              <span className="b2b-chip accent">MOQ/배수 자동검증</span>
              <span className="b2b-chip">대량 RFQ 견적서</span>
            </div>
            <div style={{ marginTop: "auto", paddingTop: 12 }}>
              {me ? (
                <Link href="/quick-order" className="btn sm ghost" style={{ width: "100%", justifyContent: "center" }}>
                  대량 퀵오더 / CSV 데모 →
                </Link>
              ) : (
                <Link href="/login" className="btn sm ghost" style={{ width: "100%", justifyContent: "center" }}>
                  로그인 후 퀵오더 이용 →
                </Link>
              )}
            </div>
            <div className="b2b-step-connector" aria-hidden="true">→</div>
          </li>

          {/* STEP 03 */}
          <li className="b2b-step-card step-3">
            <div className="b2b-step-card-top">
              <div className="b2b-step-icon ok" aria-hidden="true">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <path d="m9 15 2 2 4-4" />
                </svg>
              </div>
              <span className="b2b-step-badge">03단계</span>
            </div>
            <h3 className="b2b-step-title">확정 견적 발주 &amp; 결제·배송 조회</h3>
            <div className="b2b-step-desc">
              관리자가 확정한 견적서는 불변 단가 스냅샷으로 1클릭 주문 전환되며, 입금·결제 확인 후 택배사 송장 배송조회 및 재주문(현재 단가 기준 카트 재담기)이 지원됩니다.
            </div>
            <div className="b2b-step-chips">
              <span className="b2b-chip ok">1클릭 주문 전환</span>
              <span className="b2b-chip accent">불변 단가 스냅샷</span>
              <span className="b2b-chip">택배사 송장 배송조회</span>
            </div>
            <div style={{ marginTop: "auto", paddingTop: 12, display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Link href="/quotes" className="btn sm ghost" style={{ flex: 1, minWidth: 100, justifyContent: "center" }}>
                견적내역 조회 →
              </Link>
              <Link href="/orders" className="btn sm ghost" style={{ flex: 1, minWidth: 100, justifyContent: "center" }}>
                주문·배송 조회 →
              </Link>
            </div>
          </li>
        </ol>

        {/* B2B 파이프라인 리본 */}
        <nav className="b2b-pipeline-ribbon" aria-label="B2B 거래 단계 파이프라인" tabIndex={0}>
          <div className="b2b-pipeline-node">
            <span className="b2b-pipeline-node-icon" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" />
                <path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" />
                <path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" />
                <path d="m10 11 2 2 3-3" />
              </svg>
            </span>
            <span className="b2b-pipeline-node-num">01</span>
            <span className="b2b-pipeline-node-label">기업 승인</span>
          </div>
          <span className="b2b-pipeline-arrow" aria-hidden="true">→</span>
          <div className="b2b-pipeline-node">
            <span className="b2b-pipeline-node-icon" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect width="16" height="20" x="4" y="2" rx="2" />
                <line x1="8" x2="16" y1="6" y2="6" />
                <line x1="16" x2="16" y1="14" y2="18" />
                <path d="M16 10h.01" />
                <path d="M12 10h.01" />
                <path d="M8 10h.01" />
                <path d="M12 14h.01" />
                <path d="M8 14h.01" />
                <path d="M12 18h.01" />
                <path d="M8 18h.01" />
              </svg>
            </span>
            <span className="b2b-pipeline-node-num">02</span>
            <span className="b2b-pipeline-node-label">단가 엔진</span>
          </div>
          <span className="b2b-pipeline-arrow" aria-hidden="true">→</span>
          <div className="b2b-pipeline-node">
            <span className="b2b-pipeline-node-icon" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="m7.5 4.27 9 5.15" />
                <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                <path d="m3.3 7 8.7 5 8.7-5" />
                <path d="M12 22V12" />
              </svg>
            </span>
            <span className="b2b-pipeline-node-num">03</span>
            <span className="b2b-pipeline-node-label">대량/RFQ</span>
          </div>
          <span className="b2b-pipeline-arrow" aria-hidden="true">→</span>
          <div className="b2b-pipeline-node">
            <span className="b2b-pipeline-node-icon" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <rect width="20" height="14" x="2" y="5" rx="2" />
                <line x1="2" x2="22" y1="10" y2="10" />
                <path d="m14 15 2 2 4-4" />
              </svg>
            </span>
            <span className="b2b-pipeline-node-num">04</span>
            <span className="b2b-pipeline-node-label">주문 결제</span>
          </div>
          <span className="b2b-pipeline-arrow" aria-hidden="true">→</span>
          <div className="b2b-pipeline-node">
            <span className="b2b-pipeline-node-icon" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
                <path d="M15 18H9" />
                <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
                <circle cx="17" cy="18" r="2" />
                <circle cx="7" cy="18" r="2" />
              </svg>
            </span>
            <span className="b2b-pipeline-node-num">05</span>
            <span className="b2b-pipeline-node-label">송장 추적</span>
          </div>
        </nav>
      </section>

      <section style={{ marginTop: 48 }}>
        <div className="card" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 24 }}>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--ink-2)" }}>단가 결정 엔진</div>
            <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink)", marginTop: 4 }}>
              특단가 &gt; 등급단가 &gt; 기준가
            </div>
            <div className="muted" style={{ marginTop: 4 }}>
              서버 사이드 일원화 단가 연산으로 위변조 방지
            </div>
          </div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--ink-2)" }}>발주 유효성 검증</div>
            <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink)", marginTop: 4 }}>
              MOQ 및 포장배수 실시간 통제
            </div>
            <div className="muted" style={{ marginTop: 4 }}>
              품목별 최소 주문수량 미달 및 포장단위 위반 차단
            </div>
          </div>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: "var(--ink-2)" }}>데이터 무결성</div>
            <div style={{ fontSize: 15, fontWeight: 600, color: "var(--ink)", marginTop: 4 }}>
              불변 스냅샷 (Price Snapshot)
            </div>
            <div className="muted" style={{ marginTop: 4 }}>
              체결 시점 단가·부가세 영구 보존
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
