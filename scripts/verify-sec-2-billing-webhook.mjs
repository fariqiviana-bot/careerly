#!/usr/bin/env node
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { spawn, execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const PORT = 3097;
const BASE = "http://127.0.0.1:" + PORT;
const SECRET = "whsec_sec2_live_billing_test_secret_32ch";
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "farnavi-sec2-"));
const dbFile = path.join(tmpDir, "sec2.db");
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
  ADMIN_API_SECRET: "sec2_admin_secret_at_least_24_chars_long_1111",
  CRON_SECRET: "sec2_cron_secret_distinct_24_chars_long_2222",
  ALLOW_DEMO_AUTH: "false",
};

execSync("npx prisma db push --skip-generate --accept-data-loss", { env, stdio: "pipe" });
const nextBin = path.resolve("node_modules/next/dist/bin/next");
const server = spawn(process.execPath, [nextBin, "start", "-H", "127.0.0.1", "-p", String(PORT)], {
  env,
  stdio: ["ignore", "pipe", "pipe"],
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
  throw new Error("Server failed to boot:\n" + serverLogs);
}

async function sendSignedWebhook(payloadObj) {
  const raw = JSON.stringify(payloadObj);
  const ts = Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac("sha256", SECRET).update(ts + "." + raw).digest("hex");
  const r = await fetch(BASE + "/api/billing/webhook", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "stripe-signature": "t=" + ts + ",v1=" + sig,
    },
    body: raw,
  });
  assert.equal(r.status, 200, "Webhook HTTP status expected 200, got " + r.status);
  return r.json();
}

async function getTier(cookie) {
  const r = await fetch(BASE + "/api/me/entitlements", { headers: { Cookie: cookie } });
  assert.equal(r.status, 200);
  return r.json();
}

try {
  await waitForServer();
  const email = "sec2_" + Date.now() + "@example.com";
  const rReg = await fetch(BASE + "/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: BASE },
    body: JSON.stringify({ name: "Sec2 Tester", email, password: "StrongPassword8!" }),
  });
  assert.equal(rReg.status, 201);
  const regBody = await rReg.json();
  const userId = regBody.user.id;
  const m = (rReg.headers.get("set-cookie") || "").match(/farnavi_session=([^;]+)/);
  const cookie = "farnavi_session=" + m.at(1);
  const baseTs = Math.floor(Date.now() / 1000);

  // 1. invoice.payment_failed on a Free user must NEVER grant 3-day Pro
  const w1 = await sendSignedWebhook({
    id: "evt_sec2_1",
    type: "invoice.payment_failed",
    created: baseTs,
    data: { object: { customer: "cus_sec2", subscription: "sub_fake_1", metadata: { userId, sku: "monthly_pro" } } },
  });
  assert.equal(w1.action, "ignored-unpaid-grace");
  assert.equal((await getTier(cookie)).tier, "free");
  console.log("[PASS 1] invoice.payment_failed on Free user did NOT grant Pro (tier=free)");

  // 2. checkout.session.completed with payment_status=unpaid must NOT grant Pro
  const w2 = await sendSignedWebhook({
    id: "evt_sec2_2",
    type: "checkout.session.completed",
    created: baseTs + 1,
    data: { object: { payment_status: "unpaid", amount_total: 1500, currency: "usd", metadata: { userId, sku: "pass_30d" } } },
  });
  assert.equal(w2.action, "ignored-unpaid-status");
  assert.equal((await getTier(cookie)).tier, "free");
  console.log("[PASS 2] unpaid checkout.session.completed blocked (tier=free)");

  // 3. Wrong amount ($1.00 for $15 pass_30d) must NOT grant Pro
  const w3 = await sendSignedWebhook({
    id: "evt_sec2_3",
    type: "checkout.session.completed",
    created: baseTs + 2,
    data: { object: { payment_status: "paid", amount_total: 100, currency: "usd", metadata: { userId, sku: "pass_30d" } } },
  });
  assert.equal(w3.action, "ignored-invalid-amount");
  assert.equal((await getTier(cookie)).tier, "free");
  console.log("[PASS 3] underpaid $1.00 webhook for $15 pass_30d blocked (tier=free)");

  // 4. Wrong currency (eur) must NOT grant Pro
  const w4 = await sendSignedWebhook({
    id: "evt_sec2_4",
    type: "checkout.session.completed",
    created: baseTs + 3,
    data: { object: { payment_status: "paid", amount_total: 1500, currency: "eur", metadata: { userId, sku: "pass_30d" } } },
  });
  assert.equal(w4.action, "ignored-invalid-currency");
  assert.equal((await getTier(cookie)).tier, "free");
  console.log("[PASS 4] wrong-currency EUR webhook blocked (tier=free)");

  // 5. Valid paid monthly_pro ($12.00 USD) activates Pro
  const w5 = await sendSignedWebhook({
    id: "evt_sec2_5",
    type: "checkout.session.completed",
    created: baseTs + 4,
    data: { object: { payment_status: "paid", amount_total: 1200, currency: "usd", customer: "cus_sec2", subscription: "sub_active_1", metadata: { userId, sku: "monthly_pro" } } },
  });
  assert.equal(w5.action, "upgraded-pro");
  assert.equal((await getTier(cookie)).tier, "pro");
  console.log("[PASS 5] valid paid $12.00 USD monthly_pro activated Pro cleanly");

  // 6. Mismatched old subscription cancel must NOT revoke active sub_active_1
  const w6 = await sendSignedWebhook({
    id: "evt_sec2_6",
    type: "customer.subscription.deleted",
    created: baseTs + 5,
    data: { object: { id: "sub_old_999", customer: "cus_sec2", metadata: { userId } } },
  });
  assert.equal(w6.action, "ignored-mismatched-subscription");
  assert.equal((await getTier(cookie)).tier, "pro");
  console.log("[PASS 6] stale/mismatched subscription cancel ignored (active Pro preserved)");

  console.log("\n=== ALL 6/6 SEC-2 BILLING WEBHOOK PROBES PASSED ===");
} finally {
  server.kill("SIGTERM");
  await new Promise((r) => setTimeout(r, 500));
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
}
process.exit(0);
