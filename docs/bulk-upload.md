# 대량 업로드/다운로드 (M4-1)

## 상품 CSV upsert

- 컬럼: `sku,name,base_price,moq,order_multiple,stock_qty,status`
- SKU 기준 upsert — 신규 등록·기존 갱신, 변경 시 검색 outbox 이벤트 적재
- `parseProductCsv` — 행별 오류 리포트(빈 base_price는 NaN 처리해 거부)
- `POST /api/admin/products/bulk {csv}`

## 거래처별 특단가 매트릭스

- 컬럼: `business_number,sku,price,valid_from,valid_until`
- 사업자번호→거래처, SKU→상품 매핑, 행별 오류 리포트
- 다건 등록 시 최신 `valid_from` 우선 적용 (RULE-P1 우선순위)
- `POST /api/admin/special-prices/bulk`, `GET /api/admin/special-prices/export`(다운로드)
- `/admin/bulk` — 업로드 2종 + 특단가 CSV 다운로드 버튼

## 테스트

`tests/bulk-upload.test.ts` 4건 — 파싱/upsert/갱신, 특단가 반영(1순위), 행 오류,보내기.
