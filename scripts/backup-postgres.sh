#!/usr/bin/env bash
set -euo pipefail

# Automated PostgreSQL backup script for Farnavi (no credentials in argv, atomic output)
# Usage: DATABASE_URL="postgresql://..." bash scripts/backup-postgres.sh [backup_dir]

BACKUP_DIR="${1:-./backups}"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +"%Y%m%dT%H%M%SZ")_$$"
OUT_FILE="${BACKUP_DIR}/farnavi_${TIMESTAMP}.dump"
TMP_FILE="${OUT_FILE}.tmp"

if [ -z "${DATABASE_URL:-}" ]; then
  echo "[BACKUP FAIL] DATABASE_URL is not set." >&2
  exit 1
fi

mkdir -p "${BACKUP_DIR}"
trap 'rm -f "${TMP_FILE}"' EXIT

# Parse DATABASE_URL into PG* env vars via Node so credentials never appear in pg_dump argv
eval "$(node -e '
  const u = new URL(process.env.DATABASE_URL);
  const esc = (s) => "'"'"'" + String(s || "").replace(/"'"'"'"/g, "'"'"'\"'"'"'\"'"'"'"'"'"') + "'"'"'";
  console.log("export PGHOST=" + esc(u.hostname));
  console.log("export PGPORT=" + esc(u.port || "5432"));
  console.log("export PGUSER=" + esc(decodeURIComponent(u.username || "")));
  console.log("export PGPASSWORD=" + esc(decodeURIComponent(u.password || "")));
  console.log("export PGDATABASE=" + esc(u.pathname.replace(/^\//, "")));
')"

echo "[BACKUP] Writing PostgreSQL custom dump to ${OUT_FILE}..."
pg_dump --format=custom --no-owner --no-acl --file="${TMP_FILE}"
mv -f "${TMP_FILE}" "${OUT_FILE}"

SIZE_BYTES=$(wc -c < "${OUT_FILE}")
echo "[BACKUP OK] ${OUT_FILE} (${SIZE_BYTES} bytes)"

find "${BACKUP_DIR}" -type f -name "farnavi_*.dump" -mtime "+${RETENTION_DAYS}" -delete || true
