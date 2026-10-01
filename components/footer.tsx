import Link from "next/link";

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <div className="footer-brand">
          <Link href="/" aria-label="B2B-DEMO 홈">
            <img src="/brand/logo-inverse.svg" alt="" width={168} height={32} />
          </Link>
          <p>기업 구매의 모든 과정, 하나의 플랫폼에서</p>
          <p>상품 탐색부터 견적과 주문까지 연결하는 B2B 플랫폼</p>
        </div>
        <nav className="footer-links" aria-label="푸터 메뉴">
          <Link href="/">홈</Link>
          <Link href="/products">상품</Link>
          <Link href="/support">고객센터</Link>
          <Link href="/login">로그인</Link>
        </nav>
        <div className="footer-bottom">
          <p>개발용 데모 페이지입니다</p>
          <p>표시된 상품, 단가 및 거래 정보는 시연용이며 실제 거래로 이어지지 않습니다.</p>
          <small>© B2B-DEMO</small>
        </div>
      </div>
    </footer>
  );
}
