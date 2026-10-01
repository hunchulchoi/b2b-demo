# 고객지원 + 취소/반품/수동환불 (M3-5)

## 고객지원

- 공지 `createNotice`, FAQ `createFaq` — 관리자 등록 (`POST /api/admin/support {type}`)
- 1:1 문의 `createInquiry`(OPEN) → `answerInquiry`(OPEN→ANSWERED, 답변자/시각 기록)
- `/support` — `?tab=notice|faq|inquiry` 탭 UI (tablist/tab/tabpanel ARIA)
  - `notice`: 공지 목록 (고정 우선, 최신순 20건)
  - `faq`: FAQ 아코디언 (`<details>` 카테고리별)
  - `inquiry`: 로그인 거래처만 문의 작성 + 내 문의 목록, 비로그인 시 로그인 안내 카드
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
`tests/support-tabs.test.tsx` 8건 — 탭 렌더링/폴백/비로그인 안내, 데모 시드 내용·멱등성.
