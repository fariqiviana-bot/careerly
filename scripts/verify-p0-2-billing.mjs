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
    if (specifier === "next/server" || specifier === "next/headers") return nextResolve(`${specifier}.js`, context);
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

const { prisma } = await import("@/lib/server/prisma");
const { processNormalizedBillingEvent } = await import("@/lib/server/billing-webhook");
const {
  claimOneTimeTrial,
  FREE_SEMANTIC_AUDITS_LIMIT,
  getUserEntitlements,
  userToBillingAccount,
} = await import("@/lib/server/entitlements");
const { resolveEntitlements } = await import("@/lib/billing/entitlements");

const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const runId = `p0_2_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
const testEmail = `${runId}@verify.farnavi.local`;
const eventIds = [];
const trackEvent = (suffix) => {
  const id = `evt_${runId}_${suffix}`;
  eventIds.push(id);
  return id;
};

let userId = null;

try {
  // Verify Free semantic audit limit parity with PlansModal
  assert.equal(FREE_SEMANTIC_AUDITS_LIMIT, 3, "FREE_SEMANTIC_AUDITS_LIMIT must be 3");
  console.log("[PASS] 0. FREE_SEMANTIC_AUDITS_LIMIT === 3");

  const created = await prisma.user.create({
    data: { email: testEmail, name: "P0-2 Verify User", plan: "free" },
  });
  userId = created.id;

  // 1. Concurrent Promise.all of 5 atomic trial claims -> strictly 1 succeeds, 4 fail with 409 / count=0
  const trialResults = await Promise.all(
    Array.from({ length: 5 }, () => claimOneTimeTrial(userId))
  );
  const trialSuccesses = trialResults.filter((r) => r.ok);
  const trialFailures = trialResults.filter((r) => !r.ok);
  assert.equal(trialSuccesses.length, 1, `Expected 1 trial win, got ${trialSuccesses.length}`);
  assert.equal(trialFailures.length, 4, `Expected 4 trial 409s, got ${trialFailures.length}`);
  for (const fail of trialFailures) {
    assert.equal(fail.status, 409);
    assert.equal(fail.count, 0);
  }
  console.log("[PASS] 1. Concurrent 5x trial-start atomic claims: 1 succeeded, 4 failed with 409/count=0");

  // 2. pass_30d webhook -> plan="pass_30d", ~+30d expiry, exportDocx=true, translate=false
  const t1 = Date.now();
  const res30 = await processNormalizedBillingEvent({
    provider: "stripe",
    eventId: trackEvent("pass30"),
    eventType: "checkout.session.completed",
    userId,
    customerId: `cus_${runId}`,
    sku: "pass_30d",
    paymentStatus: "paid",
    amountPaidCents: 1500,
    currency: "usd",
    eventCreatedAt: t1,
  });
  assert.equal(res30.ok, true);
  assert.equal(res30.action, "activated-pass_30d");

  const u30 = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  assert.equal(u30.plan, "pass_30d");
  assert.equal(u30.billingStatus, "paid_pass");
  const days30 = (u30.entitlementExpiresAt.getTime() - t1) / ONE_DAY_MS;
  assert.ok(days30 >= 29.9 && days30 <= 30.1, `Expected ~30d expiry, got ${days30.toFixed(2)}d`);
  const ent30 = resolveEntitlements(userToBillingAccount(u30), t1);
  const serverEnt30 = getUserEntitlements(u30, t1);
  assert.equal(ent30.can.exportDocx, true);
  assert.equal(ent30.can.translate, false);
  assert.equal(serverEnt30.can.translate, false);
  assert.equal(
    ent30.reasonFor("translate"),
    "Resume translation is included with the 90-day Pass and Monthly Pro."
  );
  console.log(`[PASS] 2. pass_30d webhook: plan=pass_30d, expiry=+${days30.toFixed(2)}d, exportDocx=true, translate=false`);

  // 3. pass_90d stacks on top of pass_30d -> plan="pass_90d", ~+120d expiry, translate=true
  const t2 = t1 + 1000;
  const res90 = await processNormalizedBillingEvent({
    provider: "stripe",
    eventId: trackEvent("pass90"),
    eventType: "checkout.session.completed",
    userId,
    customerId: `cus_${runId}`,
    sku: "pass_90d",
    paymentStatus: "paid",
    amountPaidCents: 3900,
    currency: "usd",
    eventCreatedAt: t2,
  });
  assert.equal(res90.action, "activated-pass_90d");

  const u90 = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  assert.equal(u90.plan, "pass_90d");
  const days120 = (u90.entitlementExpiresAt.getTime() - t1) / ONE_DAY_MS;
  assert.ok(days120 >= 119.9 && days120 <= 120.2, `Expected ~120d stacked expiry, got ${days120.toFixed(2)}d`);
  const ent90 = getUserEntitlements(u90, t2);
  assert.equal(ent90.can.translate, true);
  console.log(`[PASS] 3. pass_90d stacked on pass_30d: plan=pass_90d, expiry=+${days120.toFixed(2)}d, translate=true`);

  // 4. Duplicate eventId -> duplicate:true with zero state mutation
  const dupRes = await processNormalizedBillingEvent({
    provider: "stripe",
    eventId: eventIds[eventIds.length - 1],
    eventType: "checkout.session.completed",
    userId,
    sku: "pass_90d",
    eventCreatedAt: t2 + 500,
  });
  assert.equal(dupRes.duplicate, true);
  assert.equal(dupRes.action, "ignored-duplicate");
  const uAfterDup = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  assert.equal(uAfterDup.entitlementExpiresAt.getTime(), u90.entitlementExpiresAt.getTime());
  console.log("[PASS] 4. Duplicate eventId returned duplicate=true with zero state mutation");

  // 5. Out-of-order replay: subscription.deleted (t=t2+2000) then delayed invoice.paid (t=t2+1500) -> ignored-stale
  const tCancel = t2 + 2000;
  const tDelayedPaid = t2 + 1500;
  const cancelRes = await processNormalizedBillingEvent({
    provider: "stripe",
    eventId: trackEvent("sub_deleted"),
    eventType: "customer.subscription.deleted",
    customerId: `cus_${runId}`,
    eventCreatedAt: tCancel,
  });
  assert.equal(cancelRes.action, "downgraded-free");

  const staleEventId = trackEvent("delayed_invoice_paid");
  const staleRes = await processNormalizedBillingEvent({
    provider: "stripe",
    eventId: staleEventId,
    eventType: "invoice.paid",
    customerId: `cus_${runId}`,
    sku: "monthly_pro",
    eventCreatedAt: tDelayedPaid,
  });
  assert.equal(staleRes.action, "ignored-stale");
  const uAfterStale = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  assert.equal(uAfterStale.plan, "free");
  assert.equal(uAfterStale.entitlementExpiresAt, null);
  const staleRecord = await prisma.billingWebhookEvent.findUniqueOrThrow({
    where: { eventId: staleEventId },
  });
  assert.equal(staleRecord.status, "ignored_stale_out_of_order");
  console.log("[PASS] 5. Out-of-order delayed invoice.paid rejected as ignored-stale; user stayed free");

  // 6. yearly_pro without periodEndIso -> ~+366d expiry, then charge.refunded -> immediate revocation
  const tYearly = tCancel + 1000;
  const yearlyRes = await processNormalizedBillingEvent({
    provider: "stripe",
    eventId: trackEvent("yearly_checkout"),
    eventType: "checkout.session.completed",
    userId,
    customerId: `cus_${runId}`,
    sku: "yearly_pro",
    paymentStatus: "paid",
    amountPaidCents: 7900,
    currency: "usd",
    eventCreatedAt: tYearly,
  });
  assert.equal(yearlyRes.action, "upgraded-pro");
  const uYearly = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  assert.equal(uYearly.plan, "yearly_pro");
  const daysYearly = (uYearly.entitlementExpiresAt.getTime() - tYearly) / ONE_DAY_MS;
  assert.ok(daysYearly >= 365.5 && daysYearly <= 366.5, `Expected ~366d yearly fallback, got ${daysYearly.toFixed(2)}d`);

  const refundRes = await processNormalizedBillingEvent({
    provider: "stripe",
    eventId: trackEvent("charge_refunded"),
    eventType: "charge.refunded",
    userEmail: testEmail,
    eventCreatedAt: tYearly + 500,
  });
  assert.equal(refundRes.action, "revoked-refund");
  const uRefunded = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  assert.equal(uRefunded.plan, "free");
  assert.equal(uRefunded.billingStatus, "refunded");
  assert.equal(uRefunded.proUntil, null);
  assert.equal(uRefunded.entitlementExpiresAt, null);
  console.log(`[PASS] 6. yearly_pro (+${daysYearly.toFixed(1)}d) revoked immediately on charge.refunded -> plan=free, billingStatus=refunded`);

  console.log("ALL P0-2 REAL-PRISMA BILLING VERIFICATION CHECKS PASSED.");
} finally {
  if (eventIds.length > 0) {
    await prisma.billingWebhookEvent.deleteMany({ where: { eventId: { in: eventIds } } });
  }
  if (userId) {
    await prisma.user.deleteMany({ where: { id: userId } });
  }
  await prisma.$disconnect();
}
