# 견적·주문 상태 머신 (M0-3)

> 구현체: `lib/state-machine.ts`. 모든 전이는 `assert*Transition`으로 검증하고
> `*_status_histories` 테이블에 이력을 남긴다.

## 1. 견적 (Quote / RFQ)

```mermaid
stateDiagram-v2
    [*] --> REQUESTED: 거래처 견적 요청
    REQUESTED --> ISSUED: 관리자 견적서 발행
    REQUESTED --> REJECTED: 관리자 반려
    REQUESTED --> CANCELLED: 거래처 취소
    REQUESTED --> EXPIRED: 응답 지연 만료
    ISSUED --> CONVERTED: 주문 전환
    ISSUED --> EXPIRED: 유효기간 경과 (RULE-Q1, 기본 14일)
    CONVERTED --> [*]
    EXPIRED --> [*]
    REJECTED --> [*]
    CANCELLED --> [*]
```

| 전이 | 트리거 | 부가 조건 |
|------|--------|-----------|
| REQUESTED→ISSUED | 관리자 견적 작성 확정 | 단가 스냅샷·유효기간·배송비 확정, `issued_by/issued_at` 기록 |
| ISSUED→CONVERTED | 거래처 주문 전환 | `valid_until` 이내여야 함 — 경과 시 EXPIRED 후 거절(AC-17) |
| REQUESTED→REJECTED | 관리자 반려 | `admin_note` 사유 필수 |
| *→EXPIRED | 배치 | `valid_until < today`인 REQUESTED/ISSUED 건 |

## 2. 주문 (Order)

```mermaid
stateDiagram-v2
    [*] --> CREATED: 주문 생성
    CREATED --> PAYMENT_PENDING: 무통장/가상계좌 선택
    CREATED --> PAID: 카드 즉시승인
    CREATED --> CANCELLED: 주문자/관리자 취소
    PAYMENT_PENDING --> PAID: 입금 확인 (수동/PG 콜백)
    PAYMENT_PENDING --> CANCELLED: 48h 미입금 자동취소 (RULE-Q3)
    PAID --> PREPARING: 상품 준비 시작
    PAID --> CANCELLED: 결제 취소(환불)
    PREPARING --> SHIPPED: 송장 등록·발송
    PREPARING --> CANCELLED: 출고 전 취소
    SHIPPED --> DELIVERED: 배송 완료
    SHIPPED --> RETURNED: 반품 회수
    DELIVERED --> RETURNED: 반품 접수·완료
    CANCELLED --> REFUNDED: 유료 취소 환불 확정
    RETURNED --> REFUNDED: 반품 환불 확정
    REFUNDED --> [*]
```

| 전이 | 트리거 | 부가 조건 |
|------|--------|-----------|
| CREATED→PAYMENT_PENDING | 결제수단=BANK_TRANSFER/VIRTUAL_ACCOUNT | `payment_due_at = created + 48h` |
| PAYMENT_PENDING→PAID | 입금확인(관리자 수동 또는 가상계좌 콜백) | `payments.status=PAID` 동시 갱신 |
| PAID→CANCELLED | 취소 | PG 결제는 `payment_cancels` 환불 선행 |
| PREPARING→SHIPPED | 송장 등록 | `shipments.tracking_no` 필수 |
| SHIPPED→DELIVERED | 배송완료(수동/스케줄) | `delivered_at` 기록 |
| DELIVERED/SHIPPED→RETURNED | 반품 | 환불 처리는 payments 연동 |
| CANCELLED/RETURNED→REFUNDED | 환불 | 관리자 수동환불(payment REFUNDED) 선행 |

## 3. 비정상 전이·중복 방지 제약조건

| ID | 제약 | 구현 |
|----|------|------|
| SM-C1 | 정의되지 않은 전이는 `InvalidTransitionError`로 거부 | `lib/state-machine.ts` 테이블 기반 |
| SM-C2 | 종결 상태(`CONVERTED/EXPIRED/REJECTED/CANCELLED`, 주문 `REFUNDED`)에서 전이 불가 | 전이 맵 빈 배열 |
| SM-C3 | 역행 불가 — PAID→PAYMENT_PENDING, ISSUED→REQUESTED 등 | 전이 맵에 역방향 미정의 |
| SM-C4 | 중복 주문 방지 — `orders.idempotency_key` unique (RULE-Q4) | DB 유니크 + 동일 키 재요청 시 기존 주문 반환 |
| SM-C5 | 전이 이력 필수 — `order_status_histories`/`quote_status_histories`에 from/to/actor/reason | 전이 함수가 같은 트랜잭션에서 insert |
| SM-C6 | 주문 전환은 견적당 1회 — `orders.quote_id` + `quotes.status=CONVERTED` 원자 갱신 | 전환 시 `ISSUED` 조건부 update |
| SM-C7 | 동시 전이 경쟁 — 상태 변경은 `UPDATE ... WHERE status = :from` 조건부 갱신, 영향 0행이면 충돌로 간주 | 낙관적 상태 검증 |
