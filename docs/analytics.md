# 매출·거래처 대시보드 (M4-2)

## `lib/services/analytics.ts`

- `salesSummary(db, {from,to,accountId})` — 매출(PAID~DELIVERED만)·결제완료 건수·전체 주문수(취소/환불 제외)
- `accountSales(db, {from,to})` — 거래처별 주문수/매출/미수금/최근주문. 미수금 = 살아있는 주문 중 payment 미완료 합계
- `/admin/analytics` — 요약 카드 4종 + 거래처별 테이블, `?days=` 기간 필터(1~365)

## 테스트

`tests/analytics.test.ts` 2건 — 매출은 결제완료만, 거래처별 발주/미수금 분리.
