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
- `GET /api/search/suggest?q=` — 자동완성 제안 상위 8건 (`{suggestions:[{sku,name}]}`)
- `/products?q=` — 목록 페이지 검색창 (`components/search-box.tsx`: 150ms 디바운스 자동완성, combobox/listbox ARIA, ↑↓·Enter·Esc 내비)
- `Highlight` (components/ui.tsx) — 검색어 일치 구간 `<mark>` 하이라이트. 상품 그리드의 SKU·상품명·매칭 카테고리와 자동완성 제안 항목에 적용. 상품 검색 입력은 최대 760px 폭, 52px 높이 (모바일 48px). input은 자동완성 `position:relative` 래퍼 안에 중첩되어 flex 아이템이 아니므로 `.search-bar input { width: 100% }`로 래퍼 너비를 채운다 (2026-10-02 수정 — 래퍼만 늘어나 입력이 기본 너비로 남던 버그). 래퍼에는 `.search-bar > div { min-width: 0 }`를 적용해 좁은 컨테이너 재사용 시에도 축소 가능하다. 모바일(≤640px)에서는 입력 font-size 16px로 iOS 포커스 자동확대를 막고, 자동완성 항목의 긴 상품명은 말줄임(ellipsis) 처리한다. 검색 버튼은 기본 `.btn`(type=submit)을 쓰고 `.product-search { align-items: stretch }`로 입력 높이에 맞춰 늘어난다 — `.btn.sm`(min-height 36px·font 13px)이 `.product-search > button`보다 specificity가 높아 버튼이 작게 렌더링되던 문제를 sm 클래스 제거로 해소하고, 패딩은 `.product-search > .btn`으로 조정한다
- `scripts/reindex.ts` — 전체 재색인(부트스트랩/복구용). Outbox 누락 등으로 색인이 밀리면 재실행. 2026-10-01 점검에서 활성 상품 3,126건 중 72건이 검색 색인에서 누락됐다. 전체 3,224건을 재색인한 뒤 활성 상품의 색인 누락은 0건이다. `scripts/seed.ts`도 시드 상품을 즉시 색인해 새 데이터가 검색에서 빠지지 않게 한다. 카테고리로 검색한 그리드 결과는 상품명 아래에 매칭 카테고리를 표시하고 검색어를 강조한다.

## 테스트

`tests/search.test.ts` 5건 — 한글 부분검색, SKU 검색, 카테고리 검색, 미매칭, 재색인·삭제 반영.
`tests/search-suggest.test.tsx` 13건 — 자동완성 API·하이라이트·상품 페이지 combobox 렌더링·검색창 회귀(너비·래퍼 축소·버튼 크기/높이·말줄임·모바일 폰트). `scripts/check-site-chrome.mjs`가 실제 렌더링에서 입력·버튼 높이 일치(데스크톱 52px·모바일 48px)를 검증한다.

## 데이터 그리드 (TanStack)

- `components/data-grid.tsx` — `@tanstack/react-table` 기반 `DataGrid`. `cols`/`rows` API는 이전 카드 그리드와 동일, `rows[].sort[]` 명시 정렬값 또는 셀 문자열 숫자 자동 추출, 헤더 클릭 정렬·`aria-sort`, `role=grid/row/columnheader/gridcell` 마크업
- `app/` 내 `<table>` 사용은 `tests/data-grid.test.tsx`가 구조적으로 금지
