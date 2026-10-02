# 후불/월마감(Net Terms) + 여신 한도 인터페이스 (M3-6)

2차 고도화 대비 DB/서비스 인터페이스. `payment_method = 'NET_TERMS'`.

공고에서는 후불·월마감을 미확정/별도 견적 항목으로 둔다. 현재 서비스와 주문 API는 정책이 설정된 계정의 NET_TERMS 주문을 지원하지만 장바구니 주문 UI는 BANK_TRANSFER만 전송한다. 따라서 로그인 계정 설명에서 후불 결제를 사용 가능한 화면 기능으로 소개하지 않는다. 한도 5,000만/Net 30 프리셋은 2차 서비스 테스트용이며 계약상 1차 납품 확정을 의미하지 않는다. [범위 정합성 기록](demo-commerce-scope.md) 참고.

## 스키마

`accounts.credit_limit`(NULL=미사용), `accounts.credit_term_days`(월마감/결제일까지 일수)

## 서비스 (`lib/services/credit.ts`)

| 함수 | 동작 |
|------|------|
| `setCreditPolicy` | 관리자가 거래처별 한도·기간 설정 |
| `accountCreditStatus` | `{creditLimit, outstanding(미결제 NET_TERMS 주문 합계 — 취소/환불 제외), available}` |
| `assertCreditAvailable` | 주문 금액 ≤ 잔여 한도 확인 — 정책 없거나 초과 시 throw |

`createOrderFromCart`에서 `paymentMethod: NET_TERMS` 선택 시: 정책 없으면 거부, 한도 초과 시 거부, `payment_due_at = +termDays`일(월마감 기산).

## 테스트

`tests/net-terms.test.ts` 3건 — 정책 미설정 거부, 한도 내 주문+미수금 반영, 한도 초과 거부.
