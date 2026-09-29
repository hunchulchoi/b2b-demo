# 폐쇄몰 접근 제어 + 단가 블라인드 (M1-2)

## 규칙 (RULE-P5, RULE-Q5)

- 상품 카탈로그는 누구나 열람 가능하나, **단가는 승인된 거래처 소속 회원과 관리자만** 볼 수 있다
- 주문·견적·장바구니 등 거래 행위는 `canOrder` = member APPROVED ∧ account APPROVED
- 비인가 요청은 가격 필드를 `null`로 마스킹 + `priceHidden: true` — 서버에서 값 자체를 내려보내지 않는다

## 구현

| 파일 | 역할 |
|------|------|
| `lib/access.ts` | `canViewPrices`·`canOrder`·`serializeProduct`·`maskProduct` |
| `lib/viewer.ts` | 세션 → `Viewer` 변환 |
| `app/api/products/route.ts` | 상품 목록 API — 직렬화 시 뷰어 권한 반영 |
| `app/products/page.tsx` | 목록 화면 — 비인가 시 "승인 후 공개" 배지 |

## 권한 매트릭스

| 뷰어 | 단가 | 주문 |
|------|------|------|
| 비로그인 | ✕ | ✕ |
| PENDING/REJECTED/SUSPENDED | ✕ | ✕ |
| APPROVED(BUYER) | ✓ | ✓ |
| 관리자(3역할) | ✓ | 관리자 화면 경로 |

## 검증

- `tests/access-control.test.ts` 7건 — 뷰어 상태×권한 매트릭스
- 스모크: `GET /api/products` 익명 호출 시 `price:null, priceHidden:true` 확인
