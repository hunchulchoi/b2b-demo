# 운영 배포·백업·인계 (M4-5)

## 배포

```bash
# 1) 환경 준비 — .env.production (git 제외)
cp .env.example .env.production && vi .env.production

# 2) 빌드·기동 (Dockerfile + compose)
docker compose build && docker compose up -d

# 3) 마이그레이션 + 시드
npm run db:migrate && npx tsx scripts/seed.ts

# 4) 헬스체크
curl -sf http://localhost:3000/api/health
```

### 필수 환경변수
| 변수 | 용도 |
|------|------|
| `DATABASE_URL` | PostgreSQL 접속 |
| `SESSION_SECRET` | 세션 서명(운영은 강한 랜덤) |
| `APP_BASE_URL` | 외부 도메인 |
| `PG_VENDOR`/`PG_WEBHOOK_SECRET` | 실 PG 연동 시 (기본 mock) |
| `SMTP_*` | 메일 어댑터 교체 시 |

## 백업

`scripts/backup.sh` — pg_dump(custom)+gzip, 보존 `RETENTION_DAYS`(기본 14일).
```bash
0 3 * * * /app/scripts/backup.sh   # cron 매일 03:00
pg_restore -d $DATABASE_URL backups/b2bdemo-YYYYMMDD-HHMMSS.dump.gz  # 복원(복원 전 gunzip)
```

## 주기 배치 (cron)

| 작업 | 명령 | 주기 |
|------|------|------|
| 미입금 자동취소 + outbox drain | `npx tsx scripts/sweep.ts` | 10분 |
| 검색 인덱스 재구축 | `npx tsx scripts/reindex.ts` | 수동/재시도 |
| 미발송 메일 | drainEmails — `scripts/sweep.ts` 내 포함 | 5분 |

## 인계 체크리스트

- [ ] `main` 브랜치 push + `docs/` 최신화 확인
- [ ] Plane 이슈 전부 Done, 문서 페이지 연결
- [ ] 운영 `.env`는 비밀 저장소에만 보관 — 리포에 커밋 금지
- [ ] PG 가맹 승인 후 `PG_VENDOR` 실구현체로 교체 (docs/pg-onboarding.md)
- [ ] 백업 cron 등록 + 1회 복원 리허설
