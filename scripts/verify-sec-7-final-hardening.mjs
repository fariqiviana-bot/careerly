#!/usr/bin/env node
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { spawn, execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PORT = 3091;
const BASE = "http://127.0.0.1:" + PORT;
const SECRET = "whsec_sec7_live_hardening_test_secret_32";
const CRON_SECRET = "sec7_cron_secret_distinct_24_chars_long_7777";
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "farnavi-sec7-"));
const dbFile = path.join(tmpDir, "sec7.db");
const dbUrl = "file:" + dbFile.replace(/\\/g, "/");

const env = {
  ...process.env,
  NODE_ENV: "production",
  PORT: String(PORT),
  HOSTNAME: "127.0.0.1",
  DATABASE_URL: dbUrl,
  DIRECT_URL: dbUrl,
  APP_URL: BASE,
  NEXT_PUBLIC_APP_URL: BASE,
  BILLING_WEBHOOK_SECRET: SECRET,
  ADMIN_API_SECRET: "sec7_admin_secret_at_least_24_chars_long_1111",
  CRON_SECRET,
  ALLOW_DEMO_AUTH: "false",
};

execSync("npx prisma db push --skip-generate --accept-data-loss", { env, stdio: "pipe" });
const nextBin = path.resolve("node_modules/next/dist/bin/next");
const server = spawn(process.execPath, Array.of(nextBin, "start", "-H", "127.0.0.1", "-p", String(PORT)), {
  env,
  stdio: Array.of("ignore", "pipe", "pipe"),
});
let serverLogs = "";
server.stdout.on("data", (d) => { serverLogs += d.toString(); });
server.stderr.on("data", (d) => { serverLogs += d.toString(); });

async function waitForServer(timeoutMs = 30000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(BASE + "/api/health");
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error("Server did not start:\n" + serverLogs);
}

function signStripe(rawBody) {
  const ts = Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac("sha256", SECRET).update(ts + "." + rawBody).digest("hex");
  return "t=" + ts + ",v1=" + sig;
}

async function sendStripeWebhook(payload) {
  const raw = JSON.stringify(payload);
  const res = await fetch(BASE + "/api/billing/webhook", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "stripe-signature": signStripe(raw),
    },
    body: raw,
  });
  const json = await res.json().catch(() => ({}));
  return { status: res.status, json };
}

try {
  await waitForServer();
  process.env.DATABASE_URL = dbUrl;
  const { PrismaClient } = await import("@prisma/client");
  const prisma = new PrismaClient({ datasources: { db: { url: dbUrl } } });

  // Register user and extract session cookie
  const email = "sec7-pro@example.com";
  const regRes = await fetch(BASE + "/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE },
    body: JSON.stringify({ email, password: "StrongPassword!777", name: "Sec7 User" }),
  });
  assert.equal(regRes.status, 201, "register failed");
  const rawCookie = regRes.headers.get("set-cookie") || "";
  const cookie = rawCookie.split(";").at(0) || "";
  assert.ok(cookie.includes("="), "missing session cookie");
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });

  // 1. H2a: One-time pass $0 with payment_status=trialing must be rejected
  const passZero = await sendStripeWebhook({
    id: "evt_sec7_pass_zero_1",
    type: "checkout.session.completed",
    created: Math.floor(Date.now() / 1000),
    data: {
      object: {
        client_reference_id: user.id,
        payment_status: "trialing",
        amount_total: 0,
        currency: "usd",
        metadata: { userId: user.id, sku: "pass_30d" },
      },
    },
  });
  assert.equal(passZero.status, 200);
  assert.equal(passZero.json.action, "ignored-unpaid-status");
  const afterPassZero = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.equal(afterPassZero.plan, "free");
  console.log("[PASS] 1. H2a: One-time pass $0 + trialing rejected (user stays free)");

  // 1b. Fail-closed: Stripe customer.subscription.created with status=incomplete and no amount MUST NOT grant Pro
  const subIncomplete = await sendStripeWebhook({
    id: "evt_sec7_sub_incomplete_1",
    type: "customer.subscription.created",
    created: Math.floor(Date.now() / 1000),
    data: {
      object: {
        id: "sub_sec7_incomplete",
        status: "incomplete",
        metadata: { userId: user.id, sku: "monthly_pro" },
      },
    },
  });
  assert.equal(subIncomplete.status, 200);
  assert.equal(subIncomplete.json.action, "ignored-unpaid-status");
  const afterIncomplete = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.equal(afterIncomplete.plan, "free");

  // 1c. Fail-closed: checkout.session.completed with missing payment_status / amount MUST NOT grant Pro
  const checkoutMissing = await sendStripeWebhook({
    id: "evt_sec7_checkout_missing_1",
    type: "checkout.session.completed",
    created: Math.floor(Date.now() / 1000),
    data: {
      object: {
        client_reference_id: user.id,
        metadata: { userId: user.id, sku: "monthly_pro" },
      },
    },
  });
  assert.equal(checkoutMissing.status, 200);
  assert.equal(checkoutMissing.json.action, "ignored-unpaid-status");
  const afterMissing = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.equal(afterMissing.plan, "free");
  console.log("[PASS] 1b-c. Fail-closed: incomplete subscription & missing-payment checkout rejected");

  // 2. H2b: Subscription $0 with subscriptionStatus=trialing must be allowed
  const subTrial = await sendStripeWebhook({
    id: "evt_sec7_sub_trial_1",
    type: "customer.subscription.created",
    created: Math.floor(Date.now() / 1000) + 1,
    data: {
      object: {
        id: "sub_sec7_new_active",
        status: "trialing",
        amount_paid: 0,
        currency: "usd",
        current_period_end: Math.floor(Date.now() / 1000) + 14 * 86400,
        metadata: { userId: user.id, sku: "monthly_pro" },
      },
    },
  });
  assert.equal(subTrial.status, 200);
  assert.notEqual(subTrial.json.action, "ignored-invalid-amount");
  const afterSubTrial = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.equal(afterSubTrial.plan, "monthly_pro");
  assert.equal(afterSubTrial.billingSubscriptionId, "sub_sec7_new_active");
  console.log("[PASS] 2. H2b: Subscription $0 + subscriptionStatus=trialing activated monthly_pro");

  // 3. H3: Refund with mismatched subscriptionId must be ignored; matching subscriptionId revokes
  const staleRefund = await sendStripeWebhook({
    id: "evt_sec7_refund_stale_1",
    type: "charge.refunded",
    created: Math.floor(Date.now() / 1000) + 2,
    data: {
      object: {
        subscription: "sub_sec7_old_stale",
        metadata: { userId: user.id },
      },
    },
  });
  assert.equal(staleRefund.status, 200);
  assert.equal(staleRefund.json.action, "ignored-mismatched-subscription");
  const afterStaleRefund = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.equal(afterStaleRefund.plan, "monthly_pro");

  const matchRefund = await sendStripeWebhook({
    id: "evt_sec7_refund_match_1",
    type: "charge.refunded",
    created: Math.floor(Date.now() / 1000) + 3,
    data: {
      object: {
        subscription: "sub_sec7_new_active",
        metadata: { userId: user.id },
      },
    },
  });
  assert.equal(matchRefund.status, 200);
  assert.equal(matchRefund.json.action, "revoked-refund");
  const afterMatchRefund = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.equal(afterMatchRefund.plan, "free");
  console.log("[PASS] 3. H3: Refund with mismatched subId ignored; matching subId revoked");

  // 4. H1: Pro user with exhausted AI quota falls back to deterministic parser in /api/jobs/parse-text
  const futureDate = new Date(Date.now() + 30 * 86400 * 1000);
  await prisma.user.update({
    where: { id: user.id },
    data: { plan: "monthly_pro", proUntil: futureDate, entitlementExpiresAt: futureDate, aiWordsUsed: 999999, aiQuotaResetAt: futureDate },
  });
  const parseRes = await fetch(BASE + "/api/jobs/parse-text", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE, Cookie: cookie },
    body: JSON.stringify({
      text: "Senior Backend Engineer at Acme Corp. Requirements: TypeScript, PostgreSQL, Next.js, Node.js, AWS, Docker, 5+ years experience building APIs.",
      jobTitle: "Senior Backend Engineer",
      company: "Acme Corp",
    }),
  });
  assert.equal(parseRes.status, 200);
  const parseJson = await parseRes.json();
  assert.equal(parseJson.mode, "deterministic");
  const afterParse = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.equal(afterParse.aiWordsUsed, 999999);
  console.log("[PASS] 4. H1: Exhausted Pro quota on /api/jobs/parse-text fell back cleanly to deterministic");

  // 5. M1: Oversized JSON payloads rejected with 413 on telemetry, defensibility, jobs/parse-text, export/pdf
  const telBig = await fetch(BASE + "/api/telemetry/event", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE },
    body: JSON.stringify({ event: "landing_view", meta: { pad: "x".repeat(20 * 1024) } }),
  });
  assert.equal(telBig.status, 413, "telemetry >16KB should return 413");

  const defBig = await fetch(BASE + "/api/ai/defensibility", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE, Cookie: cookie },
    body: JSON.stringify({ jobTitle: "x".repeat(270 * 1024), proposals: Array.of() }),
  });
  assert.equal(defBig.status, 413, "defensibility >256KB should return 413");

  const jobBig = await fetch(BASE + "/api/jobs/parse-text", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE, Cookie: cookie },
    body: JSON.stringify({ text: "x".repeat(270 * 1024) }),
  });
  assert.equal(jobBig.status, 413, "jobs/parse-text >256KB should return 413");

  const pdfBig = await fetch(BASE + "/api/export/pdf", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE, Cookie: cookie },
    body: JSON.stringify({ fileName: "x".repeat(4200 * 1024) }),
  });
  assert.equal(pdfBig.status, 413, "export/pdf >4MB should return 413");
  console.log("[PASS] 5. M1: 413 PAYLOAD_TOO_LARGE enforced on telemetry, defensibility, jobs/parse-text, export/pdf");

  // 6. M4: Maintenance cleanup prunes expired McpOAuthCode and McpAccessToken
  const pastDate = new Date(Date.now() - 2 * 86400 * 1000);
  await prisma.mcpOAuthCode.create({
    data: {
      codeHash: crypto.randomBytes(32).toString("hex"),
      userId: user.id,
      redirectUri: BASE + "/cb",
      codeChallenge: "abc123",
      expiresAt: pastDate,
    },
  });
  await prisma.mcpAccessToken.create({
    data: {
      tokenHash: crypto.randomBytes(32).toString("hex"),
      userId: user.id,
      expiresAt: pastDate,
    },
  });
  const dryRes = await fetch(BASE + "/api/internal/maintenance/cleanup?dryRun=1", {
    method: "POST",
    headers: { Authorization: "Bearer " + CRON_SECRET, "Content-Type": "application/json" },
    body: "{}",
  });
  assert.equal(dryRes.status, 200);
  const dryJson = await dryRes.json();
  assert.ok(dryJson.counts.prunedMcpOAuthCodes >= 1, "dryRun should count expired MCP codes");
  assert.ok(dryJson.counts.prunedMcpAccessTokens >= 1, "dryRun should count expired MCP tokens");

  const runRes = await fetch(BASE + "/api/internal/maintenance/cleanup", {
    method: "POST",
    headers: { Authorization: "Bearer " + CRON_SECRET, "Content-Type": "application/json" },
    body: "{}",
  });
  assert.equal(runRes.status, 200);
  assert.equal(await prisma.mcpOAuthCode.count({ where: { userId: user.id } }), 0);
  assert.equal(await prisma.mcpAccessToken.count({ where: { userId: user.id } }), 0);
  console.log("[PASS] 6. M4: Maintenance cleanup dryRun + live prune removed expired MCP codes & tokens");

  // 7. M2 & M3 static verification
  const gcb = fs.readFileSync("app/api/auth/google/callback/route.ts", "utf8");
  assert.ok(gcb.includes("revokeAllUserMcpCredentials(user.id)"), "google callback missing MCP revocation");
  const mediaSrc = fs.readFileSync("app/api/media/[id]/route.ts", "utf8");
  assert.ok(mediaSrc.includes("private, max-age=3600, must-revalidate"), "media route missing private cache header");
  console.log("[PASS] 7. M2 & M3: Google OAuth MCP revocation and private media Cache-Control verified");

  await prisma.$disconnect();
  console.log("ALL SEC-7 FINAL LAUNCH HARDENING CHECKS PASSED (7/7).");
} finally {
  server.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 400));
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
}
process.exit(0);
