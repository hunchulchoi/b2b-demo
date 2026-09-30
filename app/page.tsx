import Link from "next/link";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Home() {
  const me = await getSession();
  return (
    <main className="wrap wide">
      <section className="hero">
        <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <span className="badge">기업 전용 폐쇄몰</span>
          <span className="badge st-INFO">Wishket 158766</span>
        </div>
        <h1>기업 전용 주문·견적 플랫폼</h1>
        <p className="sub" style={{ maxWidth: 640 }}>
          거래처 승인제 폐쇄몰 환경에서 거래처별 전용 특단가, 대량 발주(퀵오더/CSV), 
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
      </section>

      <section style={{ marginTop: 48 }}>
        <div style={{ marginBottom: 20 }}>
          <h2 style={{ fontSize: 20, fontWeight: 700, margin: "0 0 6px" }}>B2B 표준 업무 흐름 안내</h2>
          <p className="muted" style={{ margin: 0 }}>
            글로벌 및 국내 선도 B2B 커머스(SparkLayer, 마켓봄, 신상마켓, 미스미) 벤치마킹 기반 업무 프로세스입니다.
          </p>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", gap: 20 }}>
          <div className="b2b-step-card">
            <span className="b2b-step-num">STEP 01</span>
            <div className="b2b-step-title">상품 탐색 &amp; 전용 단가 확인</div>
            <div className="b2b-step-desc">
              사업자등록증 인증을 마친 승인 거래처에만 가격이 공개되며, 거래처별 계약 특단가와 등급 할인이 실시간 적용됩니다.
            </div>
            <div style={{ marginTop: "auto", paddingTop: 12 }}>
              <Link href="/products" className="btn sm ghost" style={{ width: "100%", justifyContent: "center" }}>
                상품 목록 둘러보기 →
              </Link>
            </div>
          </div>

          <div className="b2b-step-card">
            <span className="b2b-step-num">STEP 02</span>
            <div className="b2b-step-title">대량 발주 &amp; 온라인 견적 요청(RFQ)</div>
            <div className="b2b-step-desc">
              수십 개 품목을 그리드에서 즉시 담는 퀵 오더 패드와 엑셀/CSV 일괄 업로드를 지원하며, 대량 구매 시 견적 요청서로 접수됩니다.
            </div>
            <div style={{ marginTop: "auto", paddingTop: 12 }}>
              <Link href="/quick-order" className="btn sm ghost" style={{ width: "100%", justifyContent: "center" }}>
                대량 퀵오더 / CSV →
              </Link>
            </div>
          </div>

          <div className="b2b-step-card">
            <span className="b2b-step-num">STEP 03</span>
            <div className="b2b-step-title">확정 견적 1클릭 발주 &amp; 배송 추적</div>
            <div className="b2b-step-desc">
              관리자가 확정한 견적서는 불변 단가 스냅샷으로 1클릭 주문 전환되며, 원클릭 재주문(Reorder) 및 송장 배송 조회가 가능합니다.
            </div>
            <div style={{ marginTop: "auto", paddingTop: 12 }}>
              <Link href="/quotes" className="btn sm ghost" style={{ width: "100%", justifyContent: "center" }}>
                견적 및 주문내역 확인 →
              </Link>
            </div>
          </div>
        </div>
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
