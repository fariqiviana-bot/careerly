#!/usr/bin/env bash
set -euo pipefail

# Automated PostgreSQL logical backup (custom format, compressed)
# Usage: DATABASE_URL="postgresql://..." BACKUP_DIR="/backups/farnavi" ./scripts/backup-postgres.sh

: "${DATABASE_URL:?DATABASE_URL must be set}"
BACKUP_DIR="${BACKUP_DIR:-./backups}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT_FILE="${BACKUP_DIR}/farnavi_${STAMP}.dump"

mkdir -p "${BACKUP_DIR}"
pg_dump --format=custom --no-owner --no-privileges --file="${OUT_FILE}" "${DATABASE_URL}"
sha256sum "${OUT_FILE}" > "${OUT_FILE}.sha256"

# Verify archive integrity immediately
pg_restore --list "${OUT_FILE}" >/dev/null
echo "[BACKUP OK] ${OUT_FILE} ($(du -h "${OUT_FILE}" | cut -f1))"

# Prune old backups beyond retention
find "${BACKUP_DIR}" -type f -name "farnavi_*.dump*" -mtime "+${RETENTION_DAYS}" -delete
