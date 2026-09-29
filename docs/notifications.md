# 상태 변경 이메일 파이프라인 (M3-4)

## 구조

```
도메인 트랜잭션 ──enqueueEmail──▶ email_outbox (같은 커밋 — 이벤트 유실 없음)
                                        │ drainEmails(db, mailer) — cron/배치
                                        ▼
                                   Mailer.send() → sent_at 마킹 (멱등)
```

- `lib/services/notify.ts` — `enqueueEmail(tx, {memberId, eventType, refId, subject, body})`, `drainEmails`
- `lib/mailer.ts` — `Mailer` 인터페이스 + `ConsoleMailer`(데모). 운영 SMTP/SES 어댑터로 교체

## 이벤트 매핑

| 이벤트 | 발생 지점 |
|--------|-----------|
| ORDER_CREATED | 주문 생성(무통장은 입금기한 안내 포함) |
| ORDER_PAID | 무통장 입금확인 |
| ORDER_SHIPPED | 송장 등록(추적링크 포함) |
| ORDER_CANCELLED | 관리자 결제취소(전액) |
| ORDER_AUTO_CANCELLED | 48h 기한초과 자동취소 |
| QUOTE_ISSUED | 관리자 견적 발행 |

## 테스트

`tests/notifications.test.ts` 3건 — 이벤트 적재(동일 tx), drain 발송+sent_at, 멱등.
