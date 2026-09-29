import Link from "next/link";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Home() {
  const me = await getSession();
  return (
    <main className="wrap">
      <div className="hero">
        <span className="badge">폐쇄몰 · 거래처 승인제</span>
        <h1>기업 전용 주문·견적 플랫폼</h1>
        <p className="sub">
          거래처별 특단가 · 대량 발주 · 견적 요청(RFQ) · 결제·배송을 한 곳에서.
        </p>
        <div className="btn-row">
          <Link className="btn" href="/products">
            상품 보기
          </Link>
          {!me && (
            <Link className="btn secondary" href="/signup">
              기업 회원가입
            </Link>
          )}
        </div>
      </div>
      <div className="stat-grid" style={{ marginTop: 32 }}>
        <div className="card stat">
          <div className="stat-label">거래처 특단가</div>
          <div className="stat-value" style={{ fontSize: 16 }}>특단가 &gt; 등급단가 &gt; 기준가</div>
          <div className="stat-hint">승인된 거래처만 단가 공개</div>
        </div>
        <div className="card stat">
          <div className="stat-label">대량 발주</div>
          <div className="stat-value" style={{ fontSize: 16 }}>퀵 오더 패드 · CSV 업로드</div>
          <div className="stat-hint">MOQ·포장배수 자동 검증</div>
        </div>
        <div className="card stat">
          <div className="stat-label">견적 → 주문</div>
          <div className="stat-value" style={{ fontSize: 16 }}>RFQ · 확정견적 · 주문전환</div>
          <div className="stat-hint">불변 단가 스냅샷</div>
        </div>
      </div>
    </main>
  );
}
