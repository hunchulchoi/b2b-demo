# 송장 일괄 등록 + 배송추적 (M3-3)

## 구현

- `registerShipments(db, adminId, rows)` — 행별 독립 처리. PAID 주문은 PREPARING 자동 경유 후 SHIPPED. 행 오류는 `{orderNo, reason}` 수집
- `trackingUrlFor(courier, trackingNo)` — 택배사 조회 링크 템플릿 (CJ대한통운/한진/롯데/로젠/우체국, 미등록 택배사는 null)
- `POST /api/admin/shipments/bulk` — `{csv}` 또는 `{rows}` 입력
- `/admin/shipments` — textarea CSV 일괄 등록 + 오류 리포트
- `/orders/[id]` — 송장번호 + "배송추적 ↗" 링크 표시

## 상태 규칙

- 미결제(CREATED/PAYMENT_PENDING) 발송 불가
- PAID → (자동 PREPARING) → SHIPPED, 이력 2건 기록
- DELIVERED/RETURNED는 추후 운영 배치에서 전이
