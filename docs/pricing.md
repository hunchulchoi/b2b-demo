# 단가 연산 엔진 (M1-6)

## resolvePrice(db, accountId, productId, at?)

RULE-P1~P3 구현. 우선순위: **SPECIAL(특단가) → GRADE(등급단가) → BASE(기준가)**, 반환 `{price, source}`.

1. `special_prices`에서 `account×product` + `valid_from < at < valid_until` 중 `valid_from` 최신 1건
2. 없으면 거래처 `grade_id`로 `grade_prices` 조회
3. 없으면 `products.base_price`

## 캐시

데모는 인프로세스 TTL Map(30s). 운영은 Redis 어댑터로 교체 — `resolvePrice` 시그니처 유지.
무효화: `invalidatePrice(accountId, productId)` / `invalidateProductPrices(productId)` — `setGradePrice`/`setSpecialPrice`/`upsertProduct(기준가)` 변경 시 자동 호출.

## 금액 계산 (RULE-V·S)

- `calcVat(supply, taxType)` — 라인별 `round(공급가×0.1)`, 면세 0
- `calcLineAmounts(lines)` — `[{supplyAmount, vatAmount}]`
- `calcShippingFee(db, accountId, supplyTotal)` — settings 기본값(3,000원/10만 무료) → 거래처 override

## 단가 변경 이력 (RULE-P8)

- `setGradePrice` — upsert + GRADE 로그(before/after·actor·사유)
- `setSpecialPrice` — insert(이력형) + SPECIAL 로그
- `upsertProduct`의 기준가 변경 → BASE 로그 (M1-5에서 구현)

## 적용 지점

`/api/products`, `/products` 페이지 — 승인 뷰어는 해결 단가(특단가 반영) 노출, 비인가는 블라인드(M1-2 유지).

## 테스트

`tests/pricing.test.ts` 11건 — AC-01/02/03/04/07/08/09/10/11 + 이력 로그.
