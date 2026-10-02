# 레이아웃·컴포넌트 라이브러리 (M1-3)

> 2026-09-30: 전역 헤더에 새 SVG 로고와 홈 링크 이름을 적용했다. 로고 터치 영역은 44px이며 모바일 메뉴는 다음 줄에서 내부 스크롤한다. 전체 리디자인 기준은 [Design.md](../Design.md), 자산 사용법은 [brand-design.md](brand-design.md)를 참조한다.

## 구성

- `components/nav.tsx` — 전역 GNB (로고·상품/주문내역/견적/관리 링크·세션 표시·로그아웃). 서버 컴포넌트, 세션 기반 조건부 렌더
- `components/ui.tsx` — `StatusBadge`(상태→토큰 색 매핑), `PageHeader`, `StatCard`, `EmptyState`, `PriceText`(단가 블라인드 내장), `DataGrid`(테이블 대체 카드 그리드: `{key,cells[],error}` 행 → `dl/dt/dd` 라벨:값 카드, `role=list/listitem`, `cols` null이면 라벨 생략, 라벨 없는 null 셀은 필드 생략, `min` 카드 최소폭, 빈 rows는 EmptyState)
- `app/globals.css` — 디자인 토큰 + gnb/btn(ghost/secondary)/badge/st-* 상태색/page-header/stat-grid/empty/`.dgrid`(auto-fill minmax 반응형 카드 그리드)/반응형(720px 브레이크포인트)

## 테이블 → 그리드 전환 (2026-10-01)

- 모든 목록·명세 UI가 `.table` 대신 `DataGrid` 카드 그리드를 사용한다 (`tests/data-grid.test.tsx`가 `app/` 내 `className="table"`/`<table>` 잔존을 구조적으로 금지)
- 전환 범위: 상품/주문/견적 목록·상세, 장바구니, 퀵오더 패드, CSV 오류, 관리자(주문/회원/견적/문의/통계/배송일괄/견적발행) 전체
- 에러 행은 `error: true` → `.dtgrid-tr.row-error` (`--danger-soft` 배경)
- 그리드 짝수 표시 행에 스트라이프를 적용한다 (2026-10-02). CSS `nth-child` 대신 렌더 인덱스 기반 `.dtgrid-stripe` 클래스를 붙여 정렬·비행 요소 섞임에도 교대가 유지된다. 행 상태 색은 토큰(`--row-stripe`/`--row-hover`/`--row-error-hover`)으로 정의하고, 셀렉터를 모두 `.dtgrid-tbody … .dtgrid-td` (0,4,0)로 통일해 선언 순서 스트라이프 < hover < error로 cascade를 결정한다. `row-error:hover`(0,5,0)는 에러 행 hover 시 더 진한 danger 톤을 준다
- 숫자 컬럼은 자동 감지해 우측 정렬한다 (`.dtgrid-num`, 2026-10-02). `DataGrid`가 셀 텍스트(ReactNode 재귀 추출)를 검사해 모든 표시 셀이 숫자/금액(`^-?[\d,]+(\.\d+)?\s*[가-힣A-Za-z%]*$` — 자유 단위·음수·% 허용)이거나 `input[type=number]`(래퍼 포함 재귀 탐색)일 때만 컬럼을 숫자로 판정 — 코드·날짜는 좌측을 유지하고, 빈 셀·`-`·불투명 컴포넌트 셀(PriceText 등)은 판정에서 제외한다. 오탐/미탐은 `cols`의 `{ label, num }` 옵션으로 명시한다: `num:true` 강제(상품 단가 — PriceText 셀이라 자동 감지 불가), `num:false` 제외(하이픈 없는 사업자번호 등 순수 숫자 식별자). 숫자 헤더는 정렬 아이콘을 텍스트 좌측으로(row-reverse) 이동해 데이터와 우측 정렬선이 일치한다

## 상태 배지 매핑

warn(st-PENDING): REQUESTED·CREATED·PAYMENT_PENDING·승인대기
info(st-INFO): ISSUED·PAID·PREPARING·SHIPPED·CONVERTED
ok(st-APPROVED): DELIVERED·APPROVED·ANSWERED
danger(st-REJECTED): CANCELLED·REJECTED·EXPIRED·RETURNED·FAILED
neutral(st-SUSPENDED): OPEN·CLOSED·SUSPENDED

## 적용

- `app/layout.tsx`에 Nav 전역 마운트, 모든 페이지 `.wrap` 컨테이너
- 홈/상품목록/관리자 페이지를 공용 컴포넌트로 리팩터링
- 모바일: 그리드 카드 자동 단일열, 헤더·내비 축소
