# 견적(RFQ)·주문 전환 (M2-4, M2-5)

## 플로우

```
장바구니 ──견적요청──▶ quotes(REQUESTED) + quote_items(요청시점 단가 스냅샷)
                        │ 관리자 /admin/quotes/[id] 에서 단가 조정·배송비·유효기간
                        ▼
                   quotes(ISSUED) — 확정 단가·합계 확정
                        │ 거래처 "주문 전환"
                        ▼
                   orders(CREATED) + order_items(불변 스냅샷 복제) + quotes(CONVERTED)

장바구니 ──주문하기──▶ orders(PAYMENT_PENDING|CREATED) + order_items + payments(PENDING)
```

## 구현 파일

| 파일 | 역할 |
|------|------|
| `lib/services/quotes.ts` | `submitQuoteFromCart`(스냅샷+카트비움), `issueQuote`(단가조정·합계확정·조건부 UPDATE) |
| `lib/services/orders.ts` | `createOrderFromCart`, `createOrderFromQuote`(만료 자동 EXPIRED, SM-C6 1회전환) |
| API | `/api/quotes`, `/api/quotes/[id]/convert`, `/api/orders`, `/api/admin/quotes/[id]/issue` |
| 화면 | `/cart`(견적요청·주문하기), `/quotes`, `/quotes/[id]`(주문전환), `/orders`, `/orders/[id]`, `/admin/quotes`, `/admin/quotes/[id]`(작성기) |

## 규칙·제약 반영

- RULE-Q2 번호 채번 `Q-/PO-YYYYMMDD-####` (일련 리셋)
- RULE-Q4 멱등키 — 동일 키 재요청은 기존 주문 반환 (AC-19)
- RULE-Q3 무통장 → PAYMENT_PENDING + payment_due_at = 생성+48h
- RULE-P6 불변 스냅샷 — order_items에 sku/품명/단가/세율/MOQ·배수 복제, 상품 단가 변경 영향 없음 (AC-06)
- RULE-Q1·AC-17 유효기간 경과 견적 전환 시도 → EXPIRED 전이(별도 커밋) 후 거절
- RULE-Q5·AC-20 타 거래처 견적 전환 차단
- SM-C6 조건부 UPDATE로 견적당 1회 전환 보장

## 테스트

`tests/quotes.test.ts` 4건 + `tests/orders.test.ts` 7건 (AC-06/17/19/20, 48h 기한, 멱등키, 스냅샷 불변).
