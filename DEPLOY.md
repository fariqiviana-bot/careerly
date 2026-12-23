# Farnavi Production Deployment & Recovery Runbook

## 1. Build Docker Image (PostgreSQL + Baked Production Origin)
```bash
docker build \
  --build-arg DB_PROVIDER=postgresql \
  --build-arg NEXT_PUBLIC_APP_URL=https://www.farnavi.com \
  -t farnavi:prod .
```

## 2. Required Production Environment Variables
- `DATABASE_URL` & `DIRECT_URL` (managed PostgreSQL 16)
- `APP_URL=https://www.farnavi.com` and `NEXT_PUBLIC_APP_URL=https://www.farnavi.com`
- `ADMIN_API_SECRET` (>= 24 chars, distinct from `CRON_SECRET`)
- `CRON_SECRET` (>= 24 chars)
- `TRUST_CLOUDFLARE=true` (only behind Cloudflare) or `TRUST_PROXY=true` (only behind trusted reverse proxy)
- `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` (shared rate limiting)
- `RESEND_API_KEY` & `EMAIL_FROM` (verified domain with SPF/DKIM/DMARC)
- Payment provider keys (`DODO_API_KEY` + webhook secret, or `STRIPE_SECRET_KEY` + `STRIPE_WEBHOOK_SECRET`)

Validate before starting:
```bash
NODE_ENV=production node scripts/check-prod-env.mjs
```

## 3. Startup & Migrations
Container entrypoint runs `check-prod-env.mjs`, applies pending Prisma migrations automatically when `AUTO_MIGRATE=true`, and starts Next.js as PID 1.

## 4. Automated Backups & Verified Restore
- Backup (daily via cron/host scheduler):
  `DATABASE_URL="$DIRECT_URL" BACKUP_DIR=/var/backups/farnavi ./scripts/backup-postgres.sh`
- Restore test into staging database:
  `pg_restore --clean --if-exists --no-owner --dbname="$STAGING_DATABASE_URL" /var/backups/farnavi/farnavi_YYYYMMDDTHHMMSSZ.dump`
