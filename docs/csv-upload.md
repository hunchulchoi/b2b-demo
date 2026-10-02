# CSV 대량 발주 업로드 (M2-2)

구매자 CSV 발주는 데모 확장 기능이다. 개발 계획 M2에는 포함되어 있으나 공고의 관리자 상품·주문 엑셀 관리와는 별개의 기능이며, 계약상 MVP 포함 여부는 별도 합의가 필요하다. 홈과 퀵오더의 파일 선택 버튼 옆에 같은 안내를 표시한다. 파서·API·진입점은 시연용으로 유지한다. [범위 정합성 기록](demo-commerce-scope.md) 참고.

## 포맷

```csv
sku,qty
FST-M8-30,100
ELC-BRK-20A,15
```

- 헤더(`sku,`/`품목`/`상품`/`코드` 시작 첫 행) 자동 스킵, BOM·CRLF·공백 처리
- 동일 SKU 복수 행은 합산 후 검증

## 검증 — RULE-M4 전체 거부

1. 행 파싱 오류(수량 비정수/음수) 수집
2. SKU 조회 — 미등록·비활성 상품 오류
3. 합산 수량으로 `validateQty`(MOQ·배수) 검증
4. **오류가 1건도 있으면 아무것도 담지 않고** `{errors:[{rowNo,sku,qty,reason}]}` 리포트 반환 (오발주 방지)

## API·UI

```
POST /api/cart/upload   multipart file 또는 {csv: "..."}
  → 200 {added} | 400 {error, errors[]}
```

- `/quick-order` 헤더의 "CSV 업로드 (데모)" 버튼 → 파일 선택 → 오류 시 행 단위 리포트 테이블 표시

## 테스트

`tests/csv-upload.test.ts` 8건 — 파서(헤더/BOM/무헤더/비정수), AC-16 오류 리포트, 미등록 SKU, 동일 SKU 합산, 비정수 수량.
