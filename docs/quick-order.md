# 퀵 오더 패드 + 장바구니 (M2-1)

## 구현

- `/quick-order` — 테이블 그리드형 퀵 오더 패드: 전 상품에 수량 입력 → "일괄 담기". 행별 MOQ·배수 실시간 표시(클라이언트) + 서버 재검증
- 장바구니 서비스(`lib/services/cart.ts`): 회원당 1카트, 동일 상품 수량 누적 후 재검증, 해결 단가 기준 라인/합계 금액
- `/cart` — 장바구니 화면(수정·삭제는 API), Nav에 퀵오더·장바구니 링크

## API

```
POST /api/cart/items   {productId, qty}        — 단건 담기
POST /api/cart/bulk    {items:[{productId,qty}]} — 행별 검증, 유효 행만 담고 오류 행 반환
GET  /api/cart                               — 해결 단가 적용 상세
PATCH /api/cart        {itemId, qty}           — 수량 변경(재검증)
DELETE /api/cart       {itemId}                — 삭제
```

모든 진입점은 `canOrder`(승인 거래처) 게이트 + `validateQty`(RULE-M1/M2) 서버 재검증.

## 규칙 적용

- RULE-M1/M2: 수량 ≥ moq ∧ 수량 mod multiple = 0 — `lib/validation.ts` 단일 구현, API·퀵오더·(이후 CSV) 공유
- 누적 수량도 재검증 (카트 10 + 추가 2 = 12 → 배수 위반 거부)
- 카트 합계 = 해결 단가 기준 공급가 + 부가세 + 배송비 (RULE-V4)

## 테스트

`tests/cart.test.ts` 10건 — MOQ/배수 경계(AC-12~15), 누적 재검증, 합계 계산, 삭제.
