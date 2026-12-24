#!/usr/bin/env node
// Fail-fast production environment validator (P0-5 / R2)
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

if (strict && !reqVar("DIRECT_URL")) {
  errors.push("DIRECT_URL is required in production for Prisma migrations.");
}

const appUrl = reqVar("APP_URL") || reqVar("NEXT_PUBLIC_APP_URL");
if (!appUrl) {
  errors.push("APP_URL or NEXT_PUBLIC_APP_URL is required in production.");
} else if (strict && (!appUrl.startsWith("https://") || /localhost|127\.0\.0\.1/i.test(appUrl))) {
  errors.push(`APP_URL/NEXT_PUBLIC_APP_URL must be a public https:// origin in production (got: ${appUrl}).`);
}

const hasLowEntropy = (val) => {
  if (!val) return true;
  if (new Set(val).size < 8) return true;
  return /(changeme|placeholder|replace_me|your_secret|test_secret|example)/i.test(val);
};

const adminSecret = reqVar("ADMIN_API_SECRET");
const cronSecret = reqVar("CRON_SECRET");
if (strict) {
  if (adminSecret.length < 24 || hasLowEntropy(adminSecret)) {
    errors.push("ADMIN_API_SECRET must be at least 24 high-entropy characters (>=8 distinct chars) in production.");
  }
  if (cronSecret.length < 24 || hasLowEntropy(cronSecret)) {
    errors.push("CRON_SECRET must be at least 24 high-entropy characters (>=8 distinct chars) in production.");
  }
  if (adminSecret && cronSecret && adminSecret === cronSecret) {
    errors.push("ADMIN_API_SECRET must be distinct from CRON_SECRET.");
  }
  if (reqVar("ALLOW_DEMO_AUTH").toLowerCase() === "true") {
    errors.push("ALLOW_DEMO_AUTH=true is forbidden in production.");
  }
  if (reqVar("COOKIE_SECURE").toLowerCase() === "false") {
    errors.push("COOKIE_SECURE=false is forbidden in production.");
  }
}

const hasDodo = Boolean(reqVar("DODO_PAYMENTS_API_KEY"));
const hasStripe = Boolean(reqVar("STRIPE_SECRET_KEY"));
if (hasDodo && strict && !reqVar("DODO_PAYMENTS_WEBHOOK_KEY")) {
  errors.push("DODO_PAYMENTS_WEBHOOK_KEY is required when DODO_PAYMENTS_API_KEY is set.");
}
if (hasStripe && strict && !reqVar("STRIPE_WEBHOOK_SECRET")) {
  errors.push("STRIPE_WEBHOOK_SECRET is required when STRIPE_SECRET_KEY is set.");
}

if (!hasDodo && !hasStripe) {
  warnings.push("No payment provider key (DODO_PAYMENTS_API_KEY or STRIPE_SECRET_KEY) configured.");
}
if (!reqVar("AI_API_KEY") && !reqVar("DEEPSEEK_API_KEY") && !reqVar("OPENROUTER_API_KEY") && !reqVar("OPENAI_API_KEY") && !reqVar("GEMINI_API_KEY") && !reqVar("ANTHROPIC_API_KEY")) {
  warnings.push("No AI provider API key configured (AI features will be unavailable).");
}
if (!reqVar("RESEND_API_KEY")) {
  warnings.push("RESEND_API_KEY is unset (transactional emails will not be delivered).");
}
if (!reqVar("UPSTASH_REDIS_REST_URL") || !reqVar("UPSTASH_REDIS_REST_TOKEN")) {
  warnings.push("Upstash Redis is unset (rate limits fall back to per-instance memory).");
}

for (const w of warnings) console.warn(`[ENV WARN] ${w}`);

if (errors.length > 0 && strict) {
  for (const e of errors) console.error(`[ENV FAIL] ${e}`);
  process.exit(1);
}

console.log(`[ENV OK] Mode=${strict ? "production-strict" : "dev"} warnings=${warnings.length}`);
