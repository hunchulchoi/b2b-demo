# Design.md 및 B2B 벤치마킹 UX·디자인 반영 보고서

> **프로젝트**: Wishket 158766 (B2B 전용 주문·견적 쇼핑몰)  
> **기준 문서**: `Design.md` (전체 리디자인 기준 문서), Plane `B2B 이커머스 벤치마킹 분석 보고서`  
> **적용 일자**: 2026-09-30  
> **리뷰 반영**: Codex / Cursor Agent 리뷰 지적 사항 5건 개선 완료  

---

## 1. 개요 및 목적

본 작업은 `Design.md`에 명시된 시각 언어(컬러 토큰, 타이포그래피, 간격, 컴포넌트 규격, 224px 관리자 레이아웃)와 Plane에 등록된 선도 B2B 커머스(SparkLayer, 마켓봄, 신상마켓, 미스미) 벤치마킹 분석 보고서의 핵심 UX 패턴을 시스템 전반에 반영하고 고도화하는 것을 목적으로 합니다.

---

## 2. 디자인 토큰 및 시각 시스템 동기화 (`app/globals.css`)

### 2.1 정밀 컬러 토큰 (Design.md §3)
- **Background**: `#F6F5F0` (따뜻한 아이보리 전체 배경)
- **Surface**: `#FFFFFF` (카드, 표, 정보 패널)
- **Ink**: `#202522` (차콜 메인 타이포그래피)
- **Ink Secondary**: `#59615D` (부가 설명 및 메뉴)
- **Ink Muted**: `#68716B` (힌트, 시간, 보조 텍스트)
- **Line**: `#DDE1DA` (경계 구분선)
- **Accent**: `#2457E6` (코발트 블루 주요 액션)
- **Accent Hover**: `#1C46BC` (hover 상태)
- **Accent Soft**: `#EDF2FF` (선택 및 진행 상태 배경)
- **Success**: `#187046` / `#EAF6EE` (승인·완료 상태)
- **Warning**: `#925E0D` / `#FFF4DC` (대기·확인 필요 상태)
- **Danger**: `#B42332` / `#FDEEF0` (실패·취소·반려 상태)

### 2.2 타이포그래피 및 공간 규격 (Design.md §4, §6)
- **폰트 패밀리**: `Pretendard, -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Segoe UI", Roboto, "Malgun Gothic", sans-serif`
- **제목 규격**: 홈 메인 제목 48px / 줄높이 1.2, 모바일(720px 이하) 32px
- **숫자 및 금액**: `font-variant-numeric: tabular-nums`, `font-feature-settings: "tnum"` 적용으로 자리수 흔들림 방지
- **SKU 및 코드**: 시스템 monospace 적용 (`ui-monospace, "SF Mono", Menlo, Consolas, monospace`)
- **터치 및 버튼 높이**: 기본 버튼과 인풋 최소 높이 44px (`min-height: 44px`), 퀵오더 대량 표 행 36px 이상 유지
- **접근성 외곽선**: `:focus-visible` 및 `.form input:focus` 시 2px Accent 외곽선과 3px 간격 (`outline: 2px solid var(--accent); outline-offset: 3px;`)
- **모션 감소**: `@media (prefers-reduced-motion: reduce)` 적용으로 트랜지션 및 애니메이션 안전 차단
- **컨테이너 규격**: 데스크톱 최대 1280px (`.wrap.wide`), 좌우 여백 32px (`padding: 40px 32px 80px`)
- **표 가로 스크롤**: `.table-wrap`을 도입하여 224px 사이드바가 있는 태블릿/중간 폭에서도 표가 화면 밖으로 넘치지 않고 자체 가로 스크롤 지원

---

## 3. Plane 벤치마킹 플랫폼별 핵심 UX 반영

### 3.1 SparkLayer 벤치마킹 (글로벌 B2B 헤드리스 커머스)
- **장바구니 듀얼 액션**:
  - `[주문하기 (무통장)]`: 확정 단가로 즉시 발주서 생성 및 결제 진행
  - `[견적 요청하기 (RFQ)]`: 대량 구매 시 온라인 견적서로 전환하여 추가 단가 협의
- **금액 분리 표시**: 공급가액 합계, 부가가치세(10%), 배송비(부가세 포함), 최종 결제금액 분리 표기
- **퀵 오더 패드 그리드**: 컴팩트 테이블에서 품목별 수량 입력 후 원클릭 일괄 담기

### 3.2 마켓봄 (MarketBom) 벤치마킹 (국내 1위 수발주 SaaS)
- **단가 우선순위 체계**: `개별 특단가 > 등급단가 > 기준 소비자단가` 3단계 서버 단가 연산
- **발주 제약 조건 통제**: MOQ(최소주문수량) 및 포장 배수 규칙 실시간 에러 피드백
- **원클릭 재주문 (Reorder)**: 주문 상세에서 `[동일 품목 다시 담기]` 클릭 시 현재 재고 및 유효성 재검증 후 장바구니 적재
- **주문 상태 프로세스 바**: `주문접수` → `입금대기` → `결제완료` → `준비중` → `발송` → `배송완료` 시각화 (비활성 단계 텍스트도 4.5:1 이상 대비 확보)

### 3.3 신상마켓 (Sinsangmarket) 벤치마킹 (패션 도매 폐쇄몰)
- **사업자 승인제 기반 카탈로그 폐쇄성**: 미로그인 및 미승인 사용자 대상 가격 마스킹 (`승인 후 공개` 배지 표시)
- **B2B 온보딩 가입 UX**: 480px 폼, 사업자등록증 첨부, 단계별 승인 대기 안내

### 3.4 미스미 (MISUMI Korea) 벤치마킹 (산업재 부품 e-Procurement)
- **불변 단가 스냅샷 (Immutable Price Snapshot)**:
  - **발행 견적서(ISSUED)**: 견적 발행 시점의 품목명, 규격, 수량, 확정 단가, 부가세 조건이 불변 레코드로 체결되며, 이후 상품 마스터 가격이 변동되어도 과거 견적/주문 데이터 무결성 보존. 상단에 `※ B2B 확정 견적 단가 스냅샷` 공지 박스 배치.
  - **검토 중 견적서(REQUESTED)**: 관리자 검토 전 미확정 상태이므로 `※ 견적 검토 진행 중: 관리자 검토 후 최종 공급 단가 및 유효기간이 확정 발행됩니다.` 안내 및 `요청 시점 단가`, `견적 예상 금액`으로 명확히 구별하여 고객 오인 차단.
- **확정 견적 1클릭 주문 전환**: 유효기간 내 `[견적 승인 및 주문 전환]` 지원

---

## 4. 관리자 운영 및 RBAC 보안 (`app/admin/`)

1. **관리자 224px 사이드 내비게이션 (`app/admin/layout.tsx`)**:
   - `can(admin.role, action)`을 통한 사이드바 메뉴 RBAC 동적 필터링
   - 회계담당자(ACCOUNTANT)에게는 정산/매출 관련 메뉴만 노출되며 승인/견적 등 권한 외 메뉴 원천 은닉
2. **관리자 대시보드 (`app/admin/page.tsx`)**:
   - 권한 없는 관리자 역할이 타 도메인의 건수를 무단 조회하지 못하도록 집계 쿼리 실행 전 `can()` 검사 적용
   - 허용된 권한의 카드와 바로가기 링크만 노출하여 인가 오류(리다이렉트) 방지

---

## 5. 한국 표준시(KST) 및 일시 표시 통일 (`lib/format-date.ts`)

- `toISOString()`의 UTC 출력으로 인해 발생하던 9시간 오차(자정 전후 날짜 왜곡) 제거
- `Intl.DateTimeFormat` 기반 `Asia/Seoul` 타임존 포맷터 `formatKSTDateTime`, `formatKSTDate` 적용

---

## 6. 테스트 및 검증 결과

- **TDD 신규 테스트**: `tests/design-system.test.tsx` (19개 테스트 전체 통과)
  - 컬러 토큰 정밀값 검증
  - 타이포그래피 및 Pretendard / tabular-nums 검증
  - 접근성 포커스(3px offset) 및 모션 감소 검증
  - 컨테이너 1280px 및 224px 관리자 레이아웃 검증
  - 관리자 사이드바 RBAC 필터링 검증
  - 한국 표준시(KST) 포맷터 검증
  - 테이블 래퍼(.table-wrap) 가로 스크롤 및 전 화면 적용 검증
  - 모바일 hero(32px) 캐스케이드 순서 및 767px 반응형 분기 검증
  - 입력 필드(일반 및 테이블 수량) ink-3 테두리 대비 검증
  - 회원가입 사업자등록증 필수 검증
- **정적 타입 검사**: `npx tsc --noEmit` 통과 (0 errors)
- **전체 단위/통합 테스트**: 25개 테스트 파일, 163개 테스트 전부 통과 (`npm test`)
- **빌드 검증**: `npm run build` Turbopack 프로덕션 빌드 성공 (29개 엔드포인트)

---

## 7. 외부 에이전트 교차 검수 및 개선 조치 내역

AGENTS.md 규칙에 따라 `codex exec` 및 `agy -p`를 통한 독립적 교차 코드 리뷰를 수행하고 지적 사항을 전건 개선하였습니다.

| 번호 | 등급 | 결함 내용 | 개선 및 반영 조치 |
|---|---|---|---|
| **F4** | P2 | 사업자등록증 첨부 후 관리자 열람 불가 | `app/api/admin/members/[id]/license` 보안 엔드포인트 구현 (상위 경로 탐색 방어) 및 회원 관리 표에 `📎 열람` 링크 연동 |
| **F5** | P2 | 주문/견적 실패 시 UI 영구 잠김 및 prompt 취소 버그 | `checkout-actions`, `quick-order-table`, `convert-button`, `issue-form`에 `try...catch...finally` 적용, prompt [취소] 시 요청 중단 |
| **F6** | P2 | 주요 업무 화면 테이블 가로 스크롤 누락 | 퀵오더, 견적 발행, 매출 통계, 송장 등록 화면 표에 `.table-wrap` 추가 |
| **F7** | P2 | 모바일 hero 48px 캐스케이드 오버라이드 및 테두리 대비 미달 | `.hero h1 { 48px }`를 미디어 쿼리 상단으로 이동하고 모바일 32px 최종 적용, 수량 입력 테두리 `var(--ink-3)` 적용, 767px 브레이크포인트 규격화 |
| **F8** | P2 | RBAC Mock 객체 타입 누락으로 `tsc` 컴파일 실패 | `CurrentMember` 인터페이스(`email`, `status`, `accountId`)에 맞춰 mock fixture 보완, `tsc --noEmit` 0 에러 달성 |
