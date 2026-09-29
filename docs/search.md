# 상품 검색 인덱스 (M1-4)

## 백엔드 결정

공고는 OpenSearch 2.x + Nori 형태소 분석기를 명시한다. 데모에서는 **PostgreSQL `product_index` 테이블(pg_trgm + tsvector)**로 구현하고, `lib/search.ts`의 함수 시그니처를 백엔드 중립으로 유지해 운영 시 OpenSearch 어댑터로 교체한다.

| 항목 | 공고(OpenSearch) | 데모(PostgreSQL) |
|------|------------------|-------------------|
| 토큰화 | Nori 형태소 분석 | `to_tsvector('simple')` 공백 토큰화 |
| 부분문자열 | ngram 필터 | `pg_trgm` similarity + ILIKE |
| 인덱스 | B2B 상품 인덱스 매핑 | `product_index` 테이블(doc tsvector STORED) |
| 동기화 | Transactional Outbox | `outbox_events` (M1-5) |

## 매핑 (OpenSearch 이관 시 그대로 사용)

```json
{
  "mappings": {
    "properties": {
      "product_id": { "type": "keyword" },
      "sku": { "type": "keyword", "fields": { "trigram": { "type": "text", "analyzer": "ngram" } } },
      "name": { "type": "text", "analyzer": "nori_mixed" },
      "category": { "type": "keyword" }
    }
  }
}
```

## API

- `indexProduct(db, {productId, sku, name, category})` — upsert 색인
- `removeFromIndex(db, productId)` — 삭제
- `searchProducts(db, {query, limit})` — FTS rank·trgm 유사도 가중 스코어 정렬
- `GET /api/search?q=` — 검색 결과(단가는 뷰어 권한 적용)
- `/products?q=` — 목록 페이지 검색창
- `scripts/reindex.ts` — 전체 재색인(부트스트랩/복구용)

## 테스트

`tests/search.test.ts` 5건 — 한글 부분검색, SKU 검색, 카테고리 검색, 미매칭, 재색인·삭제 반영.
