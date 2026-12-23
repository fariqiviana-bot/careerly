#!/usr/bin/env node
// Fail-fast production environment validator (P0-5)
const isProd = process.env.NODE_ENV === "production";
const strict = isProd || process.argv.includes("--strict");

const errors = [];
const warnings = [];
const reqVar = (name) => (process.env[name] || "").trim();

const dbUrl = reqVar("DATABASE_URL");
if (!dbUrl) {
  errors.push("DATABASE_URL is required.");
} else if (strict && !/^postgres(ql)?:\/\//i.test(dbUrl)) {
  errors.push("DATABASE_URL must use PostgreSQL (postgresql://) in production.");
}

const appUrl = reqVar("APP_URL") || reqVar("NEXT_PUBLIC_APP_URL");
if (!appUrl) {
  errors.push("APP_URL or NEXT_PUBLIC_APP_URL is required in production.");
} else if (strict && (!appUrl.startsWith("https://") || /localhost|127\.0\.0\.1/i.test(appUrl))) {
  errors.push(`APP_URL/NEXT_PUBLIC_APP_URL must be a public https:// origin in production (got: ${appUrl}).`);
}

const adminSecret = reqVar("ADMIN_API_SECRET");
const cronSecret = reqVar("CRON_SECRET");
if (strict) {
  if (adminSecret.length < 24) {
    errors.push("ADMIN_API_SECRET must be at least 24 characters in production.");
  }
  if (adminSecret && cronSecret && adminSecret === cronSecret) {
    errors.push("ADMIN_API_SECRET must be distinct from CRON_SECRET.");
  }
}

if (!reqVar("RESEND_API_KEY")) warnings.push("RESEND_API_KEY is unset (transactional emails will not be delivered).");
if (!reqVar("UPSTASH_REDIS_REST_URL") || !reqVar("UPSTASH_REDIS_REST_TOKEN")) {
  warnings.push("Upstash Redis is unset (rate limits fall back to per-instance memory).");
}
if (!reqVar("DODO_API_KEY") && !reqVar("STRIPE_SECRET_KEY")) {
  warnings.push("No payment provider key (DODO_API_KEY or STRIPE_SECRET_KEY) configured.");
}

for (const w of warnings) console.warn(`[ENV WARN] ${w}`);

if (errors.length > 0 && strict) {
  for (const e of errors) console.error(`[ENV FAIL] ${e}`);
  process.exit(1);
}

console.log(`[ENV OK] Mode=${strict ? "production-strict" : "dev"} warnings=${warnings.length}`);
