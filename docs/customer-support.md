# 고객지원 + 취소/반품/수동환불 (M3-5)

## 고객지원

- 공지 `createNotice`, FAQ `createFaq` — 관리자 등록 (`POST /api/admin/support {type}`)
- 1:1 문의 `createInquiry`(OPEN) → `answerInquiry`(OPEN→ANSWERED, 답변자/시각 기록)
- `/support` — `?tab=notice|faq|inquiry` 탭 UI (tablist/tab/tabpanel ARIA)
  - `notice`: 공지 목록 (고정 우선, 최신순 20건)
  - `faq`: FAQ 아코디언 (`<details>`, 카테고리 컬럼)
  - `inquiry`: 승인 거래처(`canOrder`)만 문의 작성 + 내 문의 목록(본문 `<details>`), 비로그인·미승인 시 안내 카드 분기
  - 공지·문의 본문도 `<details>` 확장으로 표시
  - 활성 탭 쿼리만 실행 (불필요한 DB 조회 없음)
- `/admin/inquiries` — OPEN 문의 답변 폼

### 데모 데이터

- `lib/demo-support.ts` — `SUPPORT_NOTICES`(4건, 고정 2)·`SUPPORT_FAQS`(7건)·`SUPPORT_INQUIRIES`(buyer 계정 3건: 답변완료 2 + 접수 1)
- `seedSupportDemo(db)` 멱등 시드 — title/question/member+title 중복 시 스킵, `scripts/seed.ts`에서 호출

## 취소/반품/환불

| 함수 | 전이 | 비고 |
|------|------|------|
| `requestCancel` | CREATED/PAYMENT_PENDING→CANCELLED | 본인·미결제만(고객 직접취소). 결제 후 취소는 문의/관리자 경로 |
| `requestReturn` | DELIVERED→RETURNED | 본인만, 사유 필수 |
| `manualRefund` | RETURNED/CANCELLED→REFUNDED | 관리자. payments→REFUNDED, 환불액·사유·이력+메일 |

- 상태머신에 `REFUNDED` 추가 (order_status/payment_status, CANCELLED·RETURNED→REFUNDED)
- API: `POST /api/orders/[id]/cancel`, `/api/orders/[id]/return`, `/api/admin/orders/[id]/refund`
- 주문 상세: 취소/반품 버튼(상태별 노출), 관리자 주문 목록: 수동환불 버튼

## 테스트

`tests/support.test.ts` 6건 — 공지/FAQ/문의+답변, 본인 취소, PAID 직접취소 거부, 반품→환불, 타인 취소 거부.
`tests/support-tabs.test.tsx` 16건 — 탭 렌더링/폴백/권한별 안내, 문의 목록 격리·본문 표시, API 가드(401/403/400/200, orderId 소유 검증), 데모 시드 내용·중단 복구·멱등성.

## 화면 개선 (2026-10-01)

- 고객센터 상단을 지원 서비스 소개와 운영시간 카드로 재구성해 문의 경로와 답변 기준을 빠르게 확인할 수 있도록 변경.
- 공지·FAQ·문의 아코디언의 제목/본문 글자와 여백을 확대하고, 모바일에서는 한 열로 자연스럽게 배치.
- 공통 본문 기본 글자 크기를 15px로 높이고 폼 입력, 버튼, 내비게이션 글자도 함께 키움. 표와 상태 배지는 업무 밀도를 고려해 기존 크기 유지.
- 고객센터 스타일 적용을 막던 미완성 `.notice-box` CSS 규칙을 복구.
- 검증: `tests/support-design.test.ts`, `tests/design-system.test.tsx` 통과.
