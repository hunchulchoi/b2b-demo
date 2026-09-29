# PG 결제 연동 — 카드/가상계좌/취소·부분취소 (M3-2)

## 어댑터 구조

`lib/pg/types.ts`의 `PgAdapter` 인터페이스 + `MockPgAdapter` 기본 구현.
`PG_VENDOR` env로 실 PG 구현체 교체 — 가맹 승인 전 개발은 Mock으로 진행 (docs/pg-onboarding.md).

```
PgAdapter
  approveCard({orderId, orderNo, amount, cardToken}) → {tid, status}
  issueVirtualAccount({orderId, orderNo, amount, dueHours}) → {tid, accountNo, bank, dueAt}
  cancel({tid, amount, reason}) → {cancelTid, cancelledAmount}   // 부분취소 지원
```

## 서비스 (`lib/services/pg-payments.ts`)

| 함수 | 동작 |
|------|------|
| `payByCard` | CREATED/PAYMENT_PENDING → PAID, payments에 tid·원본 응답 기록, 이력 |
| `issueVirtualAccount` | PAYMENT_PENDING 필수, tid·계좌·기한 기록, `payment_due_at` 갱신 |
| `handlePgWebhook` | HMAC-SHA256 서명 검증(`x-pg-signature`) → tid로 결제 조회 → DEPOSITED 시 PAID 전이 (멱등·금액 불일치 거부) |
| `cancelPayment` | 전액→주문 CANCELLED+payment CANCELLED, 부분→PARTIAL_CANCELLED+paidAmount 차감. `payment_cancels` 라인 누적, 취소자·사유·PG 취소키 기록. 무통장은 PG 호출 없이 수동환불 기록 |

## 엔드포인트·UI

- `POST /api/pg/webhook` — PG 콜백 (서명 필수)
- `POST /api/admin/orders/[id]/cancel-payment` — `{amount?, reason}` (관리자)
- `/admin/orders` — PAID/PREPARING 주문에 "결제취소" 버튼(전액/부분)

## 테스트

`tests/pg.test.ts` 6건 — 카드승인 PAID, 가상계좌 발급·콜백 입금, 위조서명 거부, 전액/부분 취소, 미결제 취소 거부.
