# 운영 배포·백업·인계 (M4-5)

## 배포 — Portainer 스택 (devfor.link)

`compose.yaml`은 devfor.link 공용 인프라(postgres/minio/traefik/sablier, 전부 external 네트워크)에
연결되는 Portainer 스택 형식이다. `env_file` 없이 스택 변수(`${VAR}`)로만 주입한다.

```text
Portainer > Stacks > Add stack
  - Repository: 이 Git 리포
  - Compose path: compose.yaml
  - Environment variables: 아래 표 참고
```

배포 후 `https://b2b-demo.devfor.link`으로 접속.
라우팅: Traefik 라벨 `Host(b2b-demo.devfor.link)` + Let's Encrypt + sablier scale-to-zero
(idle 1h 후 stop, 접속 시 자동 wake — 첫 요청은 몇 초 지연).
컨테이너 기동 시 `drizzle-kit migrate && tsx scripts/seed.ts`를 최대 10회 재시도 후 `next start`
(sablier wake 때마다 재실행되지만 둘 다 멱등). 10회 연속 실패 시 컨테이너 Exited — Portainer에서 원인 확인 후 재기동.

### 스택 변수 (Portainer > Environment variables)

필수 (`${VAR:?}` — 미설정 시 배포 즉시 실패):
| 변수 | 용도 |
|------|------|
| `DB_PASSWORD` | 공용 postgres의 `b2b_demo` 계정 비밀번호 (URL-safe 문자만) |
| `SESSION_SECRET` | 세션 HMAC 서명 키 — 강한 랜덤 값 |
| `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY` | 공용 MinIO `b2b-demo` 버킷 키 |
| `PG_WEBHOOK_SECRET` | PG 웹훅 서명 검증 키 — 기본값 주입 금지(위조 콜백 방지) |
| `ADMIN_PASSWORD` | 최고관리자 초기 비밀번호 — 강한 값 필수 |

선택 (기본값 있음):
| 변수 | 기본값 |
|------|--------|
| `DB_USER` / `DB_NAME` | `b2b_demo` / `b2b_demo` |
| `APP_BASE_URL` | `https://b2b-demo.devfor.link` |
| `APP_PORT` | `3010` (127.0.0.1 로컬 바인딩, Traefik과 무관) |
| `PG_VENDOR` | `mock` |
| `ADMIN_EMAIL` | `admin@b2b.demo` |
| `S3_*` / `AWS_*` | MinIO `http://minio:9000`, 버킷 `b2b-demo` — `AWS_*`는 미설정 시 `S3_*`에서 파생 |
| `OPENSEARCH_*` | `http://opensearch-nori:9200` (검색 백엔드 교체 대비, 현재 코드 미사용) |
| `TRAEFIK_HOST` | `b2b-demo.devfor.link` |
| `TRAEFIK_NETWORK` / `POSTGRES_NETWORK` / `MINIO_NETWORK` / `OPENSEARCH_NETWORK` | `traefik_default` / `postgres_default` / `minio_default` / `opensearch_opensearch-net` |
| `UPLOADS_VOLUME` | `b2b-demo-uploads` (업로드 파일 named volume) |
| `UPLOAD_DIR` | `data/uploads` (= `/app/data/uploads`) |

주의: `.env`의 `AWS_ENDPOINT=http://localhost:9000` 같은 localhost 값은
로컬 개발용이다. 스택 변수에는 컨테이너 호스트명(`minio`, `postgres`, `opensearch-nori`)을 쓴다.

## CD — 태그 push 시 자동 리빌드

```
git tag vX.Y.Z && git push origin vX.Y.Z
  → Forgejo repo webhook (id 18, events=push, branch_filter=refs/tags/*)
  → POST https://portainer.devfor.link/api/stacks/webhooks/7671a8d2-37ac-44fa-bca2-86c3d8fb17f7
  → Portainer stack 21: git pull + build + redeploy
```

- 스택은 `refs/heads/main`을 추적 — 태그는 트리거일 뿐 배포 대상은 main HEAD.
- `AutoUpdate.ForceUpdate=true` + `ForcePullImage=true` — 같은 커밋에 태그만 붙여도 항상 리빌드.
- 커밋만 push하면 배포되지 않는다 — 커밋+태그 순서가 릴리스 표준 절차.
- webhook URL의 uuid는 인증 없는 트리거 엔드포인트 — 외부 노출 금지.
- 수동 재배포: Portainer UI → Stacks → b2b-demo → Pull and redeploy, 또는 webhook URL에 POST (204=수락).
- 주의: Portainer `POST /api/stacks/{id}/git`은 body의 `env`를 통째로 교체한다.
  API로 git 설정 변경 시 기존 `Env`를 GET해 그대로 포함할 것.

## 로컬 검증 (컨테이너 실행 없이)

```bash
SESSION_SECRET=x docker compose config --quiet   # 필수 변수 채운 상태로 렌더링 확인
docker compose config                            # 필수 변수 누락 시 에러 확인
```

## 인프라 사전 조건

- 공용 postgres에 `b2b_demo` DB·유저 생성 완료(확인됨), MinIO `b2b-demo` 버킷·키 발급
- `conf/traefik/dynamic.yml`에 `sablier-b2b-demo` 미들웨어 등록됨(추가 완료)
- `b2b-demo.devfor.link` DNS → 이 호스트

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

## 2026-10-26 Node.js 보안 패치

- Dockerfile의 deps/build/run 베이스를 `node:26.12.1-alpine`으로 고정했다.
- 같은 Node.js 메이저 안에서 보안 패치 버전을 적용한다.
- 이미지 리빌드 후 실제 컨테이너의 `node --version`과 서비스 상태를 확인한다.
- 검증: 고정 베이스의 `node --version` → `v26.12.1`; `git diff --check` 통과. 전체 앱 빌드는 배포 리빌드에서 확인한다.

### 추가 운영 의존성 보안 패치

- Next.js를 같은 메이저의 `15.5.28`으로 고정하고, SWC·이미지 처리 의존성의 잠금 버전을 함께 갱신했다.
- Next.js 15가 요구하는 취약 PostCSS는 `next`에만 적용되는 `postcss: 8.5.28` override로 교체했다.
- `--package-lock-only --ignore-scripts`로 갱신했다. 테스트를 추가하거나 실행하지 않았으며, 최종 앱 빌드는 Portainer 재배포에서 확인한다.
- 갱신 후 `npm audit --omit=dev`: critical 0 / high 0 / moderate 0건.
