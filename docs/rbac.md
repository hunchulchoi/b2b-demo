# RBAC 역할 분리 (M4-3)

## 역할 — `members.role`

| 역할 | 권한 |
|------|------|
| SUPER_ADMIN | 전 권한 |
| OPERATOR | 운영 — 가입승인·견적·주문·송장·문의·상품/특단가 대량·공지/FAQ |
| ACCOUNTANT | 정산 — 입금확인·결제취소·수동환불·매출/미수금·여신·자동취소 배치 |
| BUYER | 거래처 구매자 — 관리자 기능 없음 |

## 구현

- `lib/rbac.ts` — `can(role, action)` 매트릭스 + `requireRole(action)` 세션 게이트
- 모든 관리자 변경 API가 `requireRole` 적용:
  members·quotes·orders·shipments·inquiries·content·bulk → 운영
  payments(입금확인)·refunds(결제취소/환불)·analytics·credit·sweep → 정산
- 관리자 목록 페이지는 `requireAdmin`(열람 허용) — 변경은 API에서 액션별 차단

## 테스트

`tests/rbac.test.ts` 4건 — 역할별 허용/거부 매트릭스.
