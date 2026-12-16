import assert from "node:assert/strict";
import fs from "node:fs";
import module from "node:module";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function resolveLocalFile(basePath) {
  const candidates = [
    basePath,
    `${basePath}.ts`,
    `${basePath}.tsx`,
    `${basePath}.js`,
    `${basePath}.mjs`,
    path.join(basePath, "index.ts"),
    path.join(basePath, "index.tsx"),
    path.join(basePath, "index.js"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) {
      return pathToFileURL(c).href;
    }
  }
  return null;
}

module.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/server" || specifier === "next/headers") {
      return nextResolve(`${specifier}.js`, context);
    }
    if (specifier.startsWith("@/")) {
      const target = resolveLocalFile(path.join(rootDir, specifier.slice(2)));
      if (target) return { url: target, shortCircuit: true };
    }
    if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
      const parentDir = path.dirname(fileURLToPath(context.parentURL));
      const target = resolveLocalFile(path.resolve(parentDir, specifier));
      if (target) return { url: target, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});

const origFetch = globalThis.fetch;
const origResendKey = process.env.RESEND_API_KEY;
const origWebhookSecret = process.env.BILLING_WEBHOOK_SECRET;
const origCronSecret = process.env.CRON_SECRET;
const origAppUrl = process.env.APP_URL;

process.env.RESEND_API_KEY = "re_test_p1_2_mock_key";
process.env.BILLING_WEBHOOK_SECRET = "whsec_p1_2_verify_secret_12345";
process.env.APP_URL = "https://farnavi.com";

const sentEmails = [];
globalThis.fetch = async (input, init) => {
  const url = String(input);
  if (url === "https://api.resend.com/emails") {
    const body = JSON.parse(String(init?.body || "{}"));
    sentEmails.push(body);
    return new Response(JSON.stringify({ id: `email_${sentEmails.length}` }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }
  return origFetch(input, init);
};

const { NextRequest } = await import("next/server");
const { prisma } = await import("@/lib/server/prisma");
const { computeStripeSignatureHeader } = await import("@/lib/server/billing-webhook");
const { POST: webhookPost } = await import("@/app/api/billing/webhook/route");
const { POST: cronPost, GET: cronGet } = await import("@/app/api/cron/renewal-reminders/route");
const { default: robots } = await import("@/app/robots");
const { default: sitemap } = await import("@/app/sitemap");

const ONE_HOUR_MS = 60 * 60 * 1000;
const runId = `p1_2_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const createdUserIds = [];
const createdEventIds = [];

try {
  const now = Date.now();
  const proUntil72h = new Date(now + 72 * ONE_HOUR_MS);
  const initialWatermark = new Date(now + 1000);

  const subUser = await prisma.user.create({
    data: {
      email: `${runId}_sub@verify.farnavi.local`,
      name: "Subscriber User",
      plan: "monthly_pro",
      proUntil: proUntil72h,
      entitlementExpiresAt: proUntil72h,
      billingProvider: "stripe",
      billingCustomerId: `cus_${runId}_sub`,
      billingSubscriptionId: `sub_${runId}_sub`,
      billingStatus: "active",
      lastBillingEventAt: initialWatermark,
    },
  });
  createdUserIds.push(subUser.id);

  const passUser = await prisma.user.create({
    data: {
      email: `${runId}_pass@verify.farnavi.local`,
      name: "Pass User",
      plan: "pass_30d",
      proUntil: proUntil72h,
      entitlementExpiresAt: proUntil72h,
      billingProvider: "stripe",
      billingCustomerId: `cus_${runId}_pass`,
      billingSubscriptionId: null,
      billingStatus: "paid_pass",
    },
  });
  createdUserIds.push(passUser.id);

  const canceledUser = await prisma.user.create({
    data: {
      email: `${runId}_canceled@verify.farnavi.local`,
      name: "Canceled User",
      plan: "monthly_pro",
      proUntil: proUntil72h,
      entitlementExpiresAt: proUntil72h,
      billingProvider: "stripe",
      billingCustomerId: `cus_${runId}_canceled`,
      billingSubscriptionId: `sub_${runId}_canceled`,
      billingStatus: "canceled",
    },
  });
  createdUserIds.push(canceledUser.id);

  // 1. Signed invoice.upcoming webhook sends 1 email and does NOT mutate User state/watermark
  const upcomingEventId = `evt_${runId}_upcoming`;
  createdEventIds.push(upcomingEventId);
  const upcomingPayload = JSON.stringify({
    id: upcomingEventId,
    type: "invoice.upcoming",
    created: Math.floor((now - 60_000) / 1000), // intentionally older than watermark to prove non-mutation
    data: {
      object: {
        customer: subUser.billingCustomerId,
        subscription: subUser.billingSubscriptionId,
        amount_due: 1900,
        currency: "usd",
        next_payment_attempt: Math.floor(proUntil72h.getTime() / 1000),
      },
    },
  });
  const sigHeader = computeStripeSignatureHeader(upcomingPayload, process.env.BILLING_WEBHOOK_SECRET);
  const whRes = await webhookPost(
    new NextRequest("http://localhost:3000/api/billing/webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "stripe-signature": sigHeader,
      },
      body: upcomingPayload,
    })
  );
  assert.equal(whRes.status, 200);
  const whData = await whRes.json();
  assert.equal(whData.ok, true);
  assert.equal(whData.action, "renewal-reminder-sent");
  assert.equal(sentEmails.length, 1);
  assert.equal(sentEmails[0].to[0], subUser.email);
  assert.ok(sentEmails[0].text.includes("$19.00 USD"), "Email must include formatted amount");
  assert.ok(sentEmails[0].text.includes("https://farnavi.com/settings"), "Email must include /settings manage link");
  assert.ok(sentEmails[0].html.includes("https://farnavi.com/settings"), "HTML email must include /settings manage link");

  const subAfterWh = await prisma.user.findUnique({ where: { id: subUser.id } });
  assert.equal(subAfterWh.plan, "monthly_pro");
  assert.equal(subAfterWh.proUntil.getTime(), proUntil72h.getTime());
  assert.equal(subAfterWh.lastBillingEventAt.getTime(), initialWatermark.getTime());
  console.log("[PASS] 1. Signed invoice.upcoming webhook sent email with $19.00 USD + /settings link and kept User state intact");

  // 2. Replaying same invoice.upcoming eventId is idempotent and sends 0 additional emails
  const replaySig = computeStripeSignatureHeader(upcomingPayload, process.env.BILLING_WEBHOOK_SECRET);
  const replayRes = await webhookPost(
    new NextRequest("http://localhost:3000/api/billing/webhook", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "stripe-signature": replaySig,
      },
      body: upcomingPayload,
    })
  );
  assert.equal(replayRes.status, 200);
  const replayData = await replayRes.json();
  assert.equal(replayData.duplicate, true);
  assert.equal(replayData.action, "ignored-duplicate");
  assert.equal(sentEmails.length, 1);
  console.log("[PASS] 2. Duplicate invoice.upcoming replay blocked idempotently (0 extra emails)");

  // 3. Cron endpoint auth: 503 when CRON_SECRET unset, 401 when wrong/missing
  delete process.env.CRON_SECRET;
  const unconfiguredRes = await cronPost(
    new NextRequest("http://localhost:3000/api/cron/renewal-reminders", { method: "POST" })
  );
  assert.equal(unconfiguredRes.status, 503);

  process.env.CRON_SECRET = "cron_p1_2_verify_secret_98765";
  const missingAuthRes = await cronGet(
    new NextRequest("http://localhost:3000/api/cron/renewal-reminders", { method: "GET" })
  );
  assert.equal(missingAuthRes.status, 401);

  const wrongAuthRes = await cronPost(
    new NextRequest("http://localhost:3000/api/cron/renewal-reminders", {
      method: "POST",
      headers: { Authorization: "Bearer wrong-secret" },
    })
  );
  assert.equal(wrongAuthRes.status, 401);
  console.log("[PASS] 3. Cron auth enforces 503 when unconfigured and 401 on missing/wrong Bearer token");

  // 4. Cron sends 1 email to active monthly_pro, skips pass_30d and canceled, and deduplicates on 2nd run
  const cycleDay = proUntil72h.toISOString().slice(0, 10);
  createdEventIds.push(`cron:renewal-reminder:${subUser.id}:${cycleDay}`);

  const cronRes1 = await cronPost(
    new NextRequest("http://localhost:3000/api/cron/renewal-reminders", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
    })
  );
  assert.equal(cronRes1.status, 200);
  const cronData1 = await cronRes1.json();
  assert.equal(cronData1.ok, true);
  assert.ok(cronData1.sent >= 1);

  const subCronEmails = sentEmails.slice(1).filter((m) => m.to[0] === subUser.email);
  const passCronEmails = sentEmails.slice(1).filter((m) => m.to[0] === passUser.email);
  const canceledCronEmails = sentEmails.slice(1).filter((m) => m.to[0] === canceledUser.email);
  assert.equal(subCronEmails.length, 1);
  assert.equal(passCronEmails.length, 0);
  assert.equal(canceledCronEmails.length, 0);

  const emailCountBeforeRun2 = sentEmails.length;
  const cronRes2 = await cronGet(
    new NextRequest("http://localhost:3000/api/cron/renewal-reminders", {
      method: "GET",
      headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` },
    })
  );
  assert.equal(cronRes2.status, 200);
  const cronData2 = await cronRes2.json();
  assert.equal(cronData2.sent, 0);
  assert.ok(cronData2.skippedDuplicate >= 1);
  assert.equal(sentEmails.length, emailCountBeforeRun2);
  console.log("[PASS] 4. Cron reminded active monthly_pro, skipped pass_30d & canceled, and deduplicated 2nd run");

  // 5. robots.ts and sitemap.ts validation
  const robotsObj = robots();
  assert.ok(Array.isArray(robotsObj.rules) && robotsObj.rules.length > 0);
  const rule = robotsObj.rules[0];
  for (const priv of ["/api/", "/print/", "/s/", "/settings"]) {
    assert.ok(rule.disallow.includes(priv), `robots.ts must disallow ${priv}`);
  }
  assert.equal(robotsObj.sitemap, "https://farnavi.com/sitemap.xml");

  const sitemapEntries = sitemap();
  const urls = new Set(sitemapEntries.map((e) => e.url));
  for (const pub of ["/", "/pricing", "/templates", "/checker", "/tools", "/help"]) {
    const expectedUrl = pub === "/" ? "https://farnavi.com/" : `https://farnavi.com${pub}`;
    assert.ok(urls.has(expectedUrl), `sitemap.ts must include ${expectedUrl}`);
  }
  console.log("[PASS] 5. app/robots.ts and app/sitemap.ts expose valid rules and canonical public URLs");
  console.log("ALL P1-2 RENEWAL REMINDER & SEO VERIFICATION CHECKS PASSED.");
} finally {
  globalThis.fetch = origFetch;
  if (origResendKey === undefined) delete process.env.RESEND_API_KEY;
  else process.env.RESEND_API_KEY = origResendKey;
  if (origWebhookSecret === undefined) delete process.env.BILLING_WEBHOOK_SECRET;
  else process.env.BILLING_WEBHOOK_SECRET = origWebhookSecret;
  if (origCronSecret === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = origCronSecret;
  if (origAppUrl === undefined) delete process.env.APP_URL;
  else process.env.APP_URL = origAppUrl;

  if (createdEventIds.length > 0) {
    await prisma.billingWebhookEvent.deleteMany({ where: { eventId: { in: createdEventIds } } }).catch(() => {});
  }
  if (createdUserIds.length > 0) {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
  }
  await prisma.$disconnect().catch(() => {});
}
