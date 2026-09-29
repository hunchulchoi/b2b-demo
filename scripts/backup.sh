#!/usr/bin/env bash
# PostgreSQL 백업 — pg_dump + 보존(기본 14일). cron: 매일 03:00
#   0 3 * * * /app/scripts/backup.sh >> /var/log/b2b-backup.log 2>&1
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
TS="$(date +%Y%m%d-%H%M%S)"
OUT="${BACKUP_DIR}/b2bdemo-${TS}.dump"

mkdir -p "$BACKUP_DIR"

# DATABASE_URL이면 파싱, 아니면 DB_* 개별 변수 사용
if [ -n "${DATABASE_URL:-}" ]; then
  pg_dump --format=custom --file="$OUT" "$DATABASE_URL"
else
  PGPASSWORD="${DB_PASSWORD:?DB_PASSWORD required}" pg_dump \
    --host="${DB_HOST:-localhost}" --port="${DB_PORT:-5432}" \
    --username="${DB_USER:-b2bdemo}" --dbname="${DB_NAME:-b2bdemo}" \
    --format=custom --file="$OUT"
fi

gzip "$OUT"
# 보존기간 초과 백업 삭제
find "$BACKUP_DIR" -name 'b2bdemo-*.dump.gz' -mtime "+${RETENTION_DAYS}" -delete
echo "[backup] ${OUT}.gz 완료 ($(du -h "${OUT}.gz" | cut -f1))"
