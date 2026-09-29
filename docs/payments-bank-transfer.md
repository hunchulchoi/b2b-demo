# 무통장 입금 + 수동 확인 + 48h 자동취소 (M3-1)

## 구현

- `confirmBankTransfer(db, orderId, adminId, {depositorName})` — PAYMENT_PENDING→PAID 조건부 UPDATE(SM-C7), payments PAID+입금자명+확인자, 전이 이력
- `sweepExpiredPayments(db)` — `payment_due_at` 경과 PAYMENT_PENDING → CANCELLED + payments CANCELLED + 이력 + `email_outbox` 자동취소 알림 적재(M3-4 연동 지점)
- `POST /api/admin/orders/[id]/confirm-payment`, `POST /api/internal/sweep`, `scripts/sweep.ts` (cron용 — outbox drain도 함께 수행)
- `/admin/orders` — 입금대기 주문에 "입금확인" 버튼

## 규칙

- RULE-Q3: 무통장·가상계좌 주문은 생성 시 `payment_due_at = +48h`(settings `payment.bank_transfer_hours`)
- 기한 경과 sweep → 자동 취소. 입금 확인은 PENDING 상태에서만 가능(조건부 UPDATE 동시성)

## 테스트

`tests/payments.test.ts` 3건 — 입금확인 전이·payments 반영·이력, 비대상 상태 거부, 기한경과만 취소+메일 적재(AC-18).
