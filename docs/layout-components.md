# 레이아웃·컴포넌트 라이브러리 (M1-3)

> 2026-09-30: 전역 헤더에 새 SVG 로고와 홈 링크 이름을 적용했다. 로고 터치 영역은 44px이며 모바일 메뉴는 다음 줄에서 내부 스크롤한다. 전체 리디자인 기준은 [Design.md](../Design.md), 자산 사용법은 [brand-design.md](brand-design.md)를 참조한다.

## 구성

- `components/nav.tsx` — 전역 GNB (로고·상품/주문내역/견적/관리 링크·세션 표시·로그아웃). 서버 컴포넌트, 세션 기반 조건부 렌더
- `components/ui.tsx` — `StatusBadge`(상태→토큰 색 매핑), `PageHeader`, `StatCard`, `EmptyState`, `PriceText`(단가 블라인드 내장)
- `app/globals.css` — 디자인 토큰 + gnb/btn(ghost/secondary)/badge/st-* 상태색/page-header/stat-grid/empty/반응형(720px 브레이크포인트)

## 상태 배지 매핑

warn(st-PENDING): REQUESTED·CREATED·PAYMENT_PENDING·승인대기
info(st-INFO): ISSUED·PAID·PREPARING·SHIPPED·CONVERTED
ok(st-APPROVED): DELIVERED·APPROVED·ANSWERED
danger(st-REJECTED): CANCELLED·REJECTED·EXPIRED·RETURNED·FAILED
neutral(st-SUSPENDED): OPEN·CLOSED·SUSPENDED

## 적용

- `app/layout.tsx`에 Nav 전역 마운트, 모든 페이지 `.wrap` 컨테이너
- 홈/상품목록/관리자 페이지를 공용 컴포넌트로 리팩터링
- 모바일: 테이블 가로 스크롤, 헤더·내비 축소
