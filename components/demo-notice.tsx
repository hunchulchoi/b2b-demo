"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { rememberDemoNotice, shouldShowDemoNotice } from "@/lib/demo-notice";

export default function DemoNotice() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const hideRef = useRef<HTMLInputElement>(null);

  let pathname: string | null = null;
  try {
    pathname = usePathname();
  } catch {
    // router context 외부일 경우 fallback
  }

  useEffect(() => {
    // 브라우저 location 또는 usePathname 경로 검증: 메인('/')이 아니면 팝업 띄우지 않음
    const currentPath = pathname ?? (typeof window !== "undefined" ? window.location.pathname : "/");
    if (currentPath !== "/") return;

    const dialog = dialogRef.current;
    let show = true;
    try {
      show = shouldShowDemoNotice(window.sessionStorage, currentPath);
    } catch {
      // 브라우저가 sessionStorage 자체 접근을 차단한 경우에도 안내한다.
    }
    if (show && dialog && !dialog.open) dialog.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, [pathname]);

  function rememberChoice() {
    if (!hideRef.current?.checked) return;
    try {
      rememberDemoNotice(window.sessionStorage);
    } catch {
      // 저장 기능과 닫기 동작은 독립적으로 동작한다.
    }
  }

  // 메인 페이지가 명확히 아닌 경우 렌더링 차단
  if (pathname !== null && pathname !== "/") return null;


  return (
    <dialog ref={dialogRef} className="demo-notice" aria-labelledby="demo-notice-title" aria-describedby="demo-notice-description" onClose={rememberChoice}>
      <form method="dialog">
        <button className="demo-notice-close" aria-label="데모 안내 닫기" value="close" type="submit">×</button>
        <span className="demo-notice-eyebrow">WELCOME TO B2B DEMO</span>
        <div className="demo-notice-symbol" aria-hidden="true">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none"><rect x="3" y="4" width="18" height="14" rx="3" stroke="currentColor" strokeWidth="1.7"/><path d="M8 21h8M12 18v3M8 9l-2 2 2 2m8-4 2 2-2 2m-3-4-2 4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </div>
        <h2 id="demo-notice-title">개발용 데모 페이지입니다</h2>
        <p id="demo-notice-description">기업 전용 주문·견적 플랫폼의 기능과 화면을 체험할 수 있는 데모입니다. 표시된 상품, 단가 및 거래 정보는 시연용이며 실제 거래로 이어지지 않습니다.</p>
        <div className="demo-notice-note"><span aria-hidden="true">ⓘ</span> 로그인 화면의 테스트 계정으로 주요 기능을 둘러보세요.</div>
        <label className="demo-notice-choice"><input ref={hideRef} type="checkbox" /> 이 탭에서 다시 보지 않기</label>
        <button type="submit" value="confirm" className="btn demo-notice-confirm" autoFocus>확인하고 둘러보기 <span aria-hidden="true">→</span></button>
      </form>
    </dialog>
  );
}
