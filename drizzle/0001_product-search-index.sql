-- M1-4: 상품 검색 인덱스 (데모는 PostgreSQL pg_trgm+tsvector, OpenSearch 어댑터로 교체 가능)
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE TABLE product_index (
  product_id uuid PRIMARY KEY REFERENCES products(id) ON DELETE CASCADE,
  sku varchar(64) NOT NULL,
  name text NOT NULL,
  category text,
  -- 'simple' 설정: 한글 형태소 분석 없이 공백/구두점 토큰화 (Nori 대체는 OpenSearch 어댑터 시)
  doc tsvector GENERATED ALWAYS AS (
    to_tsvector('simple', name || ' ' || sku || ' ' || coalesce(category, ''))
  ) STORED,
  indexed_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX product_index_doc_gin ON product_index USING gin(doc);
CREATE INDEX product_index_name_trgm ON product_index USING gin(name gin_trgm_ops);
CREATE INDEX product_index_sku_trgm ON product_index USING gin(sku gin_trgm_ops);
