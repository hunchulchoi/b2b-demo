import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession, isAdmin, clearSessionCookie } from "@/lib/session";

async function logout() {
  "use server";
  await clearSessionCookie();
  redirect("/");
}

export default async function Nav() {
  const me = await getSession();
  return (
    <header className="gnb">
      <div className="gnb-utility"><div className="gnb-utility-inner"><span>기업 구매의 모든 과정, 하나의 플랫폼에서</span><span className="gnb-demo-label"><span aria-hidden="true" /> 개발용 데모</span></div></div>
      <div className="gnb-inner">
        <Link href="/" className="logo" aria-label="B2B-DEMO 홈">
          <img src="/brand/logo.svg" alt="" width={168} height={32} />
        </Link>
        <span className="gnb-demo-badge">DEMO</span>
        <nav className="gnb-nav" aria-label="주요 메뉴">
          <Link href="/products">상품</Link>
          {me && <Link href="/quick-order">퀵오더</Link>}
          {me && <Link href="/cart">장바구니</Link>}
          {me && <Link href="/orders">주문내역</Link>}
          {me && <Link href="/quotes">견적</Link>}
          <Link href="/support">고객센터</Link>
          {me && isAdmin(me.role) && <Link href="/admin">관리</Link>}
        </nav>
        <div className="gnb-right">
          {me ? (
            <>
              <span className="gnb-account">
                {me.accountName ? `${me.accountName} · ` : ""}
                {me.name}
              </span>
              <form action={logout}>
                <button className="btn sm ghost">로그아웃</button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login">로그인</Link>
              <Link href="/signup" className="btn sm">
                회원가입
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
