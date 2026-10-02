# 테스트 계정 빠른 로그인 및 시드 환경 (M1-1 데모 UX 개선)

## 1. 개요 및 목적
위시켓 158766 B2B 폐쇄몰 특성상 권한(최고관리자, 승인된 거래처, 미승인 대기 거래처)에 따라 단가 열람, 주문/견적, 관리자 콘솔 접근 권한이 엄격히 분기됩니다.
평가위원 및 데모 사용자가 별도 회원가입이나 DB 확인 없이 원클릭으로 각 역할을 체험할 수 있도록 로그인 화면(`/login`)에 테스트 계정 빠른 로그인 프리셋을 구현하였습니다.

## 2. 테스트 계정 프리셋 명세 (`lib/demo-accounts.ts`)

| 계정 역할 | 이메일 | 비밀번호 | 소속 기업 / 등급 | 여신 및 결제 조건 | 주요 기능 및 권한 |
|---|---|---|---|---|---|
| **최고관리자 (SUPER_ADMIN)** | `admin@b2b.demo` | `admin1234!` | 시스템 본사 | N/A | 관리자 대시보드(`/admin`), 전체 회원 승인/반려, 견적 발행, 주문/송장/정산/통계 관리 |
| **승인 거래처 (BUYER, APPROVED)** | `buyer@b2b.demo` | `buyer1234!` | (주)데모상사 (VIP) | 2차 서비스 테스트용 한도 5,000만 / Net 30 (주문 화면 선택 불가) | 정상 단가 열람, MOQ/배수 검증 장바구니, 견적 요청, 무통장 발주 |
| **승인 대기 (BUYER, PENDING)** | `pending@b2b.demo` | `buyer1234!` | (주)신규테크 (BASIC) | 미부여 | 폐쇄몰 단가 마스킹("단가는 승인된 거래처에만 공개됩니다"), 미승인 거래 제한 체험 |

## 3. 구현 내용

후불·월마감은 공고의 미확정/별도 견적 항목이다. Net 30 프리셋은 DB·서비스 테스트 데이터이며 현재 로그인→장바구니 주문 UI에서 후불을 선택할 수 있다는 뜻이 아니다. 로그인 승인 거래처 카드에도 이 제한을 표시한다. 구매자 CSV 발주는 개발 계획의 M2 확장 기능이며, 계약상 MVP 포함 여부는 별도 합의가 필요하다. 상세 근거는 [데모 범위 정합성](demo-commerce-scope.md)을 참고한다.

### 3.1 B2B 비주얼 백드롭 및 와이드 레이아웃 (`app/login/page.tsx`, `app/globals.css`)
- **B2B 스마트 물류/공급망 배경 이미지 (`/images/login-bg.webp`, `.login-backdrop`)**:
  - 현대적 엔터프라이즈 스마트 물류 허브 및 고도화된 자동화 창고 이미지를 WebP(210KB, 80% 대역폭 절감)로 최적화하여 배경으로 적용.
  - 가독성과 WCAG 대비를 확보하기 위해 다크 블루 슬레이트 그라디언트 오버레이(`linear-gradient(180deg, rgba(16, 24, 38, 0.78) 0%, rgba(13, 20, 32, 0.88) 100%)`)를 적용.
  - 로그인 폼과 빠른 로그인 패널은 백색 표면(`var(--card)`)과 깊이감 있는 섀도우를 통해 시각적 위계를 극대화.

### 3.2 테스트 계정 가로 배치 그리드 (`quick-login-grid`, `quick-login-card`)
- 기존 세로 스택 방식에서 **가로 배치 반응형 그리드**로 전면 개편:
  - 데스크톱(961px 초과): **3열 균등 그리드** (`grid-template-columns: repeat(3, 1fr)`)
  - 태블릿(960px 이하): **2열 균등 그리드** (`grid-template-columns: repeat(2, 1fr)`)
  - 모바일(640px 이하): **1열 스택** (`grid-template-columns: 1fr`)
  - 브레이크포인트 경계에서 소수점 픽셀 누락 없는 계단식 CSS 캐스케이드 적용.
- 각 카드는 상단(역할명 + 배지 + 이메일/비밀번호 mono 칩 + 권한 설명)과 하단("바로 로그인" 전폭 버튼)이 균일하게 정렬되도록 플렉스 박스로 구성.
- 키보드 내비게이션 접근성 강화를 위해 `:focus-within` 외곽선 하이라이트 제공.
- 페이지 전환 안전 타이머(`setTimeout`)에 `useRef` 및 `useEffect` 언마운트 클린업을 적용하여 메모리 누수 방지.

### 3.3 단일 소스 상수 분리 (`lib/demo-accounts.ts`)
- UI 화면, 시드 스크립트, 테스트 코드에서 계정 정보 중복 정의로 인한 drift를 방지하기 위해 `DEMO_ACCOUNTS` 상수를 단일 소스로 정의.
- 기본 인증 정보뿐 아니라 `representative`(대표자명), `creditLimit`(여신한도), `creditTermDays`(여신기한)까지 프리셋에 통합하여 시드/테스트 간 하드코딩 중복을 원천 제거.

### 3.4 멱등 시드 스크립트 (`scripts/seed.ts`)
- `DEMO_ACCOUNTS` 상수를 기반으로 데모 최고관리자, (주)데모상사(VIP 승인 거래처), (주)신규테크(승인 대기 거래처)를 멱등하게 시드.
- 기존 DB에 동일한 사업자번호나 계정이 존재할 경우에도 승인 상태, 등급, 여신 한도 등을 확정 업데이트하여 데모 시나리오의 무결성을 보장.
- 환경변수 `ADMIN_EMAIL`이 지정된 경우 별도의 운영 관리자도 병행 생성 지원.
- 실행: `npm run db:seed`

### 3.5 테스트 (`tests/login-quick.test.tsx`)
- UI 렌더링, 접근성(aria-label, data-testid, aria-busy, role=alert), 가로 배치 그리드(`quick-login-grid`, `display: grid`), B2B 배경 컨테이너(`login-backdrop`) 검증
- 빠른 로그인 인터랙션 및 라우팅 로직 시뮬레이션
- `lib/access.ts` 기반 최고관리자, 승인 구매자, 미승인 구매자의 단가 열람 및 주문 권한 분기 검증
- `/api/auth/login` 엔드포인트 대상 3종 테스트 계정 인증 및 401 유효성 검증 (DB 미가용 시 `ctx.skip()` 투명 처리)
- 총 14개 단위/통합 테스트 100% 통과 (전체 테스트 스위트 177건 100% 통과)

## 4. 3개 에이전트 검수 결과

| 에이전트 | 판정 | 주요 피드백 및 반영 사항 |
|---|---|---|
| **Agy CLI (`agy -p`)** | **승인 (APPROVED)** | 공고 요건 완벽 일치, 3-tier 반응형 및 WebP 79.4% 절감 우수, 이전 리뷰 F1(레이아웃 회귀 미감지) 해결 확인 |
| **Codex (`codex exec`)** | **승인 (피드백 반영 완료)** | 1) 태블릿-모바일 경계 소수점 구간 캐스케이드 개선(`max-width: 960px` 계단식 전환 반영)<br/>2) CSS `display: grid` 정규식 검증 추가 |
| **Agent (`agent -p`)** | **승인 (피드백 반영 완료)** | 1) 로그인 안전 타이머 언마운트 `clearTimeout` 클린업 반영<br/>2) a11y 속성(`aria-busy`, `role=alert`) 단위 테스트 검증 보강<br/>3) DB 연결 상태에 따른 테스트 투명성(`ctx.skip()`) 적용 |

## 5. 커머스 데모 데이터 (`lib/demo-commerce.ts`, 2026-10-01)

buyer 데모 계정에 장바구니·주문·견적 데모 데이터를 시드한다. 모두 실제 서비스 플로우(`addToCart` → `createOrderFromCart` / `submitQuoteFromCart` / `issueQuote` / `confirmBankTransfer` / `registerShipments`)를 경유해 불변 스냅샷·상태 이력·결제 레코드가 정상 생성된다.

| 종류 | 키 | 내용 | 결과 상태 |
|---|---|---|---|
| 주문 | `demo-order-delivered` | 육각볼트 500 + OPP테이프 100 | 입금확인 → CJ대한통운 송장 → DELIVERED |
| 주문 | `demo-order-shipped` | 골판지박스 200 + 라벨지 5 | 입금확인 → SHIPPED |
| 주문 | `demo-order-pending` | 차단기 20 + CV케이블 50 | PAYMENT_PENDING (입금기한 48h) |
| 견적 | `데모 견적 — 볼트·너트 정기 발주 단가 협의` | 볼트 1000 + 너트 2000 | ISSUED (관리자 5% 특가, 유효기간 14일) |
| 견적 | `데모 견적 — 차단기·케이블 추가 소요 견적 요청` | 차단기 30 + 케이블 100 | REQUESTED |
| 장바구니 | — | 골판지박스 150 + 너트 1000 | 잔여 품목 |

- 멱등: 주문은 `idempotencyKey`, 견적은 `requestNote`, 장바구니는 상품 존재 여부로 중복 방지. `addToCart`는 수량 누적이므로 존재 시 스킵.
- `scripts/seed.ts`에서 `seedCommerceDemo(db)` 호출. 상품 SKU 미시드 시 경고 후 스킵.
- 테스트: `tests/demo-commerce.test.ts` 2건 — 생성 내용/상태 다양성/결제·라인 존재, 멱등성.
