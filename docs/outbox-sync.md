# 검색 동기화 파이프라인 — Transactional Outbox (M1-5)

## 흐름

```
상품 쓰기 트랜잭션
  ├─ products upsert / soft-delete
  ├─ price_change_logs (기준가 변경 시)
  └─ outbox_events insert (published_at NULL)
        │
        ▼ drainOutbox()  (scripts/drain.ts | POST /api/internal/drain-outbox)
  product_index upsert / delete  → published_at = now()
```

- `enqueueOutbox(tx, ev)` — 엔티티 변경과 **같은 트랜잭션**으로 적재. 커밋되면 이벤트도 확정, 롤백되면 함께 롤백 → 불일치 없음
- `drainOutbox(db)` — `published_at IS NULL` 스캔, `FOR UPDATE SKIP LOCKED`로 워커 병렬 안전, 처리 후 발행 마킹. 멱등(재실행 시 재처리 없음)
- 상품 삭제는 하드딜리트가 아닌 `DISCONTINUED` + 인덱스 제거 이벤트 (스냅샷 FK 보호)

## 운영 모델

- 데모: 수동/스크립트 drain (`npm run` 으로 `scripts/drain.ts`, 또는 관리자 API)
- 운영: 워커 프로세스 주기 폴링 또는 LISTEN/NOTIFY 트리거 — outbox 스키마·drain 함수 그대로 사용 가능

## 파일

| 파일 | 역할 |
|------|------|
| `lib/outbox.ts` | `enqueueOutbox` / `drainOutbox` |
| `lib/services/products.ts` | `upsertProduct`(가격이력+outbox 포함) / `deleteProduct` |
| `scripts/drain.ts` | 배치 drain CLI |
| `app/api/internal/drain-outbox` | 관리자 수동 drain |

## 테스트

`tests/outbox.test.ts` 5건 — 트랜잭션 적재, drain→검색 가능, 미색인 시 미검색, 삭제 반영, 멱등.
