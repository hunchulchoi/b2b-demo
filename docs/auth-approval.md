# 기업 회원가입 + 관리자 승인/반려 (M1-1)

## 구현 범위

- 기업 회원가입: 기업명·사업자등록번호(10자리)·대표자·사업자등록증 첨부 + 담당자 이메일/비밀번호
- 가입 시 `accounts`·`members` 모두 `PENDING` (단일 트랜잭션)
- 관리자 승인/반려 API + `/admin/members` 화면
- 처리 시 `approval_histories`에 action·actor·reason 기록, 반려는 사유 필수
- 이미 처리된 회원 재처리 차단 (`PENDING`이 아니면 거부)

## 파일 맵

| 파일 | 역할 |
|------|------|
| `lib/auth.ts` | scrypt 비밀번호 해시, HMAC 세션 토큰 |
| `lib/session.ts` | `getSession()`·`requireAdmin()` 서버 헬퍼 |
| `lib/services/registration.ts` | `registerCompany`·`approveMember`·`rejectMember` |
| `app/api/auth/signup` | multipart 가입, 사업자등록증 → `data/uploads/` |
| `app/api/auth/login`, `logout` | 세션 쿠키 발급/삭제 |
| `app/api/admin/members/[id]/decision` | `{action: approve|reject, reason}` |
| `app/signup`, `app/login`, `app/admin/members` | 화면 |

## API

```
POST /api/auth/signup   multipart: companyName businessNumber representative memberName email password businessLicense(file)
POST /api/auth/login    {email, password} → b2b_session 쿠키(7일)
POST /api/auth/logout
POST /api/admin/members/:id/decision  {action: "approve"|"reject", reason}  (관리자만)
```

## 보안 메모

- 비밀번호: scrypt(salt 16B, keylen 32) + timingSafeEqual
- 세션: base64url(payload+exp).HMAC-SHA256 쿠키, `SESSION_SECRET` 환경변수 (미설정 시 dev 기본값)
- 첨부파일: 10MB 제한, UUID 파일명으로 `data/uploads/` 저장 (경로 살입 방지)
- 검증: 사업자번호 10자리, 이메일·사업자번호 중복 차단, 비밀번호 8자+

## 테스트

`tests/auth.test.ts`(해시/토큰 4건), `tests/registration.test.ts`(가입·승인·반려 8건, 실DB), `tests/login-quick.test.tsx`(테스트 계정 가로 그리드, B2B 배경, 빠른 로그인, 인증 API, 권한 분기 13건).

## 데모 테스트 계정

데모 및 평가 편의를 위해 `/login` 페이지에 3종 테스트 계정 빠른 로그인(최고관리자, 승인 거래처, 승인 대기 거래처) 원클릭 프리셋을 제공합니다. 상세 명세는 `docs/test-accounts-login.md`를 참고하십시오.

