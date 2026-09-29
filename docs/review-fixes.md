# 3-에이전트 리뷰 지적 반영 (post-M4-5)

## 치명 → 수정

- **멱등키 타 거래처 노출** — `findByIdempotency`가 accountId 검증, 불일치 시 거부. 유니크 충돌 시 재조회로 RULE-Q4 동시성 보장
- **멱등키 API 필수화** — `POST /api/orders`에 idempotencyKey 없으면 400, 클라이언트는 세션당 UUID 생성
- **PG 취소/승인 순서** — `cancelPayment`: DB 예약·전이 선반영 → PG 호출 → 실패 시 보상 트랜잭션. `payByCard`: payments 행 `processing:*` 마커 선점 후 PG 승인 — 이중승인 차단
- **견적 전환 상태 이력** — `toStatus` 하드코딩 `CREATED` → 실제 `o.status`(PAYMENT_PENDING) + payments 행·입금기한 누락 수정
- **webhook fail-closed** — 운영에서 `PG_WEBHOOK_SECRET` 미설정 시 예외
- **견적 만료 전이 조건부 UPDATE** — ISSUED 조건 추가(전환 레이스 덮어쓰기 방지)

## 중요 → 수정

- **RULE-V4 배송비 부가세** — `calcShippingVat`(10% 별도과세), `orders/shipping_vat`·`quotes/shipping_vat` 컬럼 추가(migration 0004), 합계/UI/테스트 반영
- **RULE-M4 전체거부** — `addToCartMany` 단일 트랜잭션 적용(부분적용 불가)
- **RULE-P2 캐시** — 특단가 존재 조합은 캐시 제외(만료 경계 오노출 방지) + `validFrom <= at` 경계값 포함
- **RULE-P5/P1** — `/api/cart` GET에 `canOrder` 게이트, `/api/search`에 해결 단가 적용
- **RULE-P8 감사이력** — 대량 업로드(기준가·특단가)에 `price_change_logs` + 캐시 무효화
- **RBAC UI** — 관리자 페이지 7곳 `requireRole` 적용
- **여신 검증** — 주문 TX 내 `FOR UPDATE` 계정 락 + CANCELLED/REFUNDED 제외
- **VA 중복발급** — pgTid 조건부 갱신
- **유효기간 KST** — `validUntil`을 KST 달력일로 통일

## 알려진 한계(문서화)

- `nextDocNo` 채번 행 락은 트랜잭션 기간 동안 일자별 직렬화 — 데모 볼륨에서는 허용, 고부하 시 별도 sequence 테이블 분리 필요
- 무통장 취소는 `cancelPayment`가 `payment_cancels`에 환불 기록을 남기는 설계 — `manualRefund`는 RETURNED 건 전용
