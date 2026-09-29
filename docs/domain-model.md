# 도메인 데이터 모델 (M0-2)

> PostgreSQL ERD + 불변 스냅샷 테이블 설계. 구현체: `db/schema.ts` (drizzle-orm).
> 규칙 ID는 `docs/business-rules.md` 참조.

## ERD

```mermaid
erDiagram
    member_grades ||--o{ accounts : "grade_id"
    accounts ||--o{ members : "account_id"
    accounts ||--o{ special_prices : ""
    accounts ||--o{ quotes : ""
    accounts ||--o{ orders : ""
    member_grades ||--o{ grade_prices : ""
    categories ||--o{ products : ""
    products ||--o{ grade_prices : ""
    products ||--o{ special_prices : ""
    products ||--o{ cart_items : ""
    products ||--o{ quote_items : ""
    products ||--o{ order_items : ""
    products ||--o{ price_change_logs : ""
    members ||--o| carts : ""
    carts ||--o{ cart_items : ""
    quotes ||--o{ quote_items : ""
    quotes ||--o{ orders : "전환"
    orders ||--o{ order_items : "불변 스냅샷"
    orders ||--o{ order_status_histories : ""
    quotes ||--o{ quote_status_histories : ""
    orders ||--o{ payments : ""
    payments ||--o{ payment_cancels : ""
    orders ||--o{ shipments : ""
    members ||--o{ approval_histories : ""
    accounts ||--o{ inquiries : ""
```

## 테이블 그룹

| 그룹 | 테이블 | 비고 |
|------|--------|------|
| 거래처·회원 | `accounts`, `members`, `member_grades`, `approval_histories` | 사업자등록번호 unique, 승인 상태머신 |
| 상품·단가 | `categories`, `products`, `grade_prices`, `special_prices`, `price_change_logs` | RULE-P1 우선순위의 3계층 |
| 장바구니 | `carts`, `cart_items` | 회원당 1카트 `(member_id unique)` |
| 견적 | `quotes`, `quote_items`, `quote_status_histories` | quote_items는 ISSUED 시점 스냅샷 |
| 주문 | `orders`, `order_items`, `order_status_histories` | order_items 불변 스냅샷 |
| 결제·배송 | `payments`, `payment_cancels`, `shipments` | 부분취소는 payment_cancels 라인 누적 |
| 동기화·알림 | `outbox_events`, `email_outbox` | M1-5 Outbox, M3-4 메일 |
| 고객지원 | `notices`, `faqs`, `inquiries` | M3-5 |
| 설정 | `settings` | 배송비·무료기준 등 테넌트 설정 |

## 불변 스냅샷 설계 (RULE-P6)

`order_items`·`quote_items`는 확정 시점의 `sku`/`product_name`/`unit`/`unit_price`/`tax_type`을 복제한다.

- `updated_at` 컬럼이 없다 — 애플리케이션에 수정 경로를 두지 않는다
- `order_items.moq`/`order_multiple`은 검증 근거 보존용 스냅샷
- 상품 삭제는 하드딜리트가 아니라 `products.status = DISCONTINUED` 소프트 처리 (스냅샷 FK 보호)

## 단가 3계층 (RULE-P1~P3)

```
special_prices (account×product, 유효기간 내 최신)
  └─ fallback → grade_prices (grade×product, 1:1 unique)
       └─ fallback → products.base_price
```

- `grade_prices`: `(grade_id, product_id)` 유니크 — 등급×상품 1건
- `special_prices`: 복수 이력 허용, `(account_id, product_id, valid_from, valid_until)` 조회 인덱스. 적용건은 `valid_from` 최신

## 주요 인덱스

| 인덱스 | 용도 |
|--------|------|
| `orders_idempotency_uq` | 멱등키 중복 주문 방지 (RULE-Q4) |
| `orders_account_idx (account_id, status)` | 거래처별 주문 목록 (RULE-Q5 격리) |
| `quotes_account_idx (account_id, status)` | 거래처별 견적 목록 |
| `special_prices_lookup_idx` | 단가 조회 최적 경로 |
| `outbox_unpublished_idx (published_at, id)` | 미발행 이벤트 스캔 (NULL 선행) |
| `order_status_histories_order_idx` | 전이 이력 조회 |
| `products_name_idx` | 상품명 검색 보조 (M1-4 FTS 추가 예정) |

## 금액 컬럼 규약

- 모든 금액은 `integer` KRW (RULE-P7), 부가세 별도 공급가 기준 (RULE-V2)
- 합계: `supply_total` + `vat_total` + `shipping_fee` = `grand_total` (RULE-V4)

## 마이그레이션

`npm run db:generate` → `drizzle/` SQL 생성, `npm run db:migrate`로 적용.
초기 DDL은 `drizzle/0000_*.sql`에 커밋한다.
