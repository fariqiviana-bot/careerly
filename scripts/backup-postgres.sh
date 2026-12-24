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

echo "[BACKUP] Writing PostgreSQL custom dump to ${OUT_FILE}..."
TMP_FILE="${TMP_FILE}" node - << 'NODE_EOF'
const { execFileSync } = require("node:child_process");
const rawUrl = process.env.DATABASE_URL || "";
let u;
try {
  u = new URL(rawUrl);
} catch (err) {
  console.error("[BACKUP FAIL] Invalid DATABASE_URL:", err.message);
  process.exit(1);
}
if (!/^postgres(ql)?:$/i.test(u.protocol)) {
  console.error("[BACKUP FAIL] DATABASE_URL must use postgres:// or postgresql:// protocol.");
  process.exit(1);
}
const dbName = decodeURIComponent(u.pathname.replace(/^\//, ""));
if (!u.hostname || !dbName) {
  console.error("[BACKUP FAIL] DATABASE_URL missing hostname or database name.");
  process.exit(1);
}
const env = {
  ...process.env,
  PGHOST: u.hostname,
  PGPORT: u.port || "5432",
  PGUSER: decodeURIComponent(u.username || ""),
  PGPASSWORD: decodeURIComponent(u.password || ""),
  PGDATABASE: dbName,
};
const sslMode = u.searchParams.get("sslmode");
if (sslMode) env.PGSSLMODE = sslMode;
execFileSync("pg_dump", ["--format=custom", "--no-owner", "--no-acl", "--file=" + process.env.TMP_FILE], {
  env,
  stdio: "inherit",
});
NODE_EOF

mv -f "${TMP_FILE}" "${OUT_FILE}"

SIZE_BYTES=$(wc -c < "${OUT_FILE}")
echo "[BACKUP OK] ${OUT_FILE} (${SIZE_BYTES} bytes)"

find "${BACKUP_DIR}" -type f -name "farnavi_*.dump" -mtime "+${RETENTION_DAYS}" -delete || true
