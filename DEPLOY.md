# Farnavi Production Deployment Guide

## 1. Required Production Environment Variables
Copy `.env.example` to `.env.production` and set:
- `NODE_ENV=production`
- `DATABASE_URL` (PostgreSQL connection URL) and `DIRECT_URL` (direct PostgreSQL URL for Prisma migrations)
- `APP_URL` and `NEXT_PUBLIC_APP_URL` (exact public `https://` origin, e.g. `https://farnavi.com`)
- `ADMIN_API_SECRET` (>= 24 random chars) and `CRON_SECRET` (>= 24 random chars, distinct from `ADMIN_API_SECRET`)
- `ALLOW_DEMO_AUTH=false` and `COOKIE_SECURE=true`
- `TRUST_CLOUDFLARE=true` (ONLY behind Cloudflare) OR `TRUST_PROXY=true` (ONLY behind nginx/Caddy that strips client-supplied proxy headers)
- `DODO_PAYMENTS_API_KEY` + `DODO_PAYMENTS_WEBHOOK_KEY` (or `STRIPE_SECRET_KEY` + `STRIPE_WEBHOOK_SECRET`)
- `RESEND_API_KEY` + verified `EMAIL_FROM` domain (SPF/DKIM/DMARC configured)
- `UPSTASH_REDIS_REST_URL` + `UPSTASH_REDIS_REST_TOKEN` (recommended for multi-instance rate limiting)

Validate before deploying:
```bash
set -a && source .env.production && set +a && NODE_ENV=production node scripts/check-prod-env.mjs
```

## 2. Build & Run with Docker
```bash
docker build \
  --build-arg NEXT_PUBLIC_APP_URL=https://farnavi.com \
  -t farnavi:release-1 .

docker run -d \
  --name farnavi-web \
  --restart unless-stopped \
  --env-file .env.production \
  -v farnavi_storage:/app/.farnavi-storage \
  -p 3000:3000 \
  farnavi:release-1
```

On startup the container automatically runs:
1. `node scripts/check-prod-env.mjs` (exits immediately if required secrets or unsafe flags are detected)
2. `npx prisma migrate deploy` (when `AUTO_MIGRATE=true`, default)
3. `next start -H 0.0.0.0`

Verify health:
```bash
curl -fsS https://farnavi.com/api/health
```

## 3. Rollback Procedure
Tag every release image (`farnavi:release-N`) and take a database backup before migrating:
```bash
docker stop farnavi-web && docker rm farnavi-web
docker run -d --name farnavi-web --restart unless-stopped --env-file .env.production -v farnavi_storage:/app/.farnavi-storage -p 3000:3000 farnavi:release-PREVIOUS
```

## 4. Automated Backups & Restore Drill
Run daily via cron:
```bash
DATABASE_URL="$DIRECT_URL" bash scripts/backup-postgres.sh /var/backups/farnavi
```

Verify restore on a staging database:
```bash
pg_restore --clean --if-exists --no-owner --no-acl --dbname="$STAGING_DATABASE_URL" /var/backups/farnavi/farnavi_YYYYMMDDTHHMMSSZ_PID.dump
```
