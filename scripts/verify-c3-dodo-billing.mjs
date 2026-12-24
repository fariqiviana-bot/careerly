import assert from "node:assert/strict";
import crypto from "node:crypto";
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
    `${basePath}.json`,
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
    if (specifier === "next/headers") {
      return { url: "farnavi-mock:next-headers", shortCircuit: true };
    }
    if (specifier === "next/server") {
      return nextResolve("next/server.js", context);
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
  load(url, context, nextLoad) {
    if (url === "farnavi-mock:next-headers") {
      return {
        format: "module",
        source: `
          export async function cookies() {
            return {
              get(name) {
                const tok = globalThis.__c3_dodo_sessionToken;
                return name === "farnavi_session" && tok ? { name, value: tok } : undefined;
              },
            };
          }
          export async function headers() {
            return new Headers();
          }
        `,
        shortCircuit: true,
      };
    }
    if (url.startsWith("file:") && url.endsWith(".json")) {
      const raw = fs.readFileSync(fileURLToPath(url), "utf8");
      return { format: "module", source: `export default ${raw};`, shortCircuit: true };
    }
    return nextLoad(url, context);
  },
});

const envKeys = [
  "BILLING_PROVIDER",
  "DODO_PAYMENTS_ENVIRONMENT",
  "DODO_PAYMENTS_API_KEY",
  "DODO_PAYMENTS_WEBHOOK_KEY",
  "DODO_PRODUCT_ID_PASS_30D",
  "DODO_PRODUCT_ID_PASS_90D",
  "DODO_PRODUCT_ID_MONTHLY",
  "DODO_PRODUCT_ID_YEARLY",
  "APP_URL",
];
const savedEnv = Object.fromEntries(envKeys.map((k) => [k, process.env[k]]));
const origFetch = globalThis.fetch;

const rawSecretBytes = crypto.randomBytes(24);
const webhookKey = `whsec_${rawSecretBytes.toString("base64")}`;

process.env.BILLING_PROVIDER = "dodo";
process.env.DODO_PAYMENTS_ENVIRONMENT = "test_mode";
process.env.DODO_PAYMENTS_API_KEY = "dodo_test_api_key_verify_12345";
process.env.DODO_PAYMENTS_WEBHOOK_KEY = webhookKey;
process.env.DODO_PRODUCT_ID_PASS_30D = "pdt_pass_30d_test";
process.env.DODO_PRODUCT_ID_PASS_90D = "pdt_pass_90d_test";
process.env.DODO_PRODUCT_ID_MONTHLY = "pdt_monthly_pro_test";
process.env.DODO_PRODUCT_ID_YEARLY = "pdt_yearly_pro_test";
process.env.APP_URL = "https://farnavi.com";

const { NextRequest } = await import("next/server");
const { prisma } = await import("@/lib/server/prisma");
const { createSessionForUser } = await import("@/lib/server/auth");
const { cancelBillingSubscriptionForUser, cancelRemoteSubscription } = await import("@/lib/server/billing-webhook");
const { POST: webhookPost } = await import("@/app/api/billing/webhook/route");
const { POST: checkoutPost } = await import("@/app/api/billing/checkout/route");
const { POST: portalPost } = await import("@/app/api/billing/portal/route");

assert.equal(cancelRemoteSubscription, cancelBillingSubscriptionForUser);

function signStandardWebhook(webhookId, timestampSec, rawBody, secret = webhookKey) {
  const keyBytes = secret.startsWith("whsec_")
    ? Buffer.from(secret.slice(6), "base64")
    : Buffer.from(secret, "utf8");
  const sig = crypto
    .createHmac("sha256", keyBytes)
    .update(`${webhookId}.${timestampSec}.${rawBody}`)
    .digest("base64");
  return `v1,${sig}`;
}

function makeDodoWebhookReq(webhookId, timestampSec, payloadObj, opts = {}) {
  const rawBody = typeof opts.rawBody === "string" ? opts.rawBody : JSON.stringify(payloadObj);
  const sig = opts.signature ?? signStandardWebhook(webhookId, timestampSec, rawBody);
  return new NextRequest("http://127.0.0.1:3000/api/billing/webhook", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "webhook-id": webhookId,
      "webhook-timestamp": String(timestampSec),
      "webhook-signature": sig,
    },
    body: rawBody,
  });
}

function makeAuthPostReq(url, body, ipSuffix) {
  return new NextRequest(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": `198.51.100.${ipSuffix}`,
    },
    body: JSON.stringify(body),
  });
}

const createdUserIds = [];
const createdEventIds = [];
const runTag = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

try {
  const userEmail = `c3-dodo-${runTag}@farnavi.test`;
  const user = await prisma.user.create({
    data: {
      email: userEmail,
      name: "C3 Dodo Verify",
      plan: "free",
      aiWordsUsed: 0,
    },
  });
  createdUserIds.push(user.id);
  const session = await createSessionForUser(user.id);
  globalThis.__c3_dodo_sessionToken = session.token;

  const custId = `cus_dodo_${runTag}`;
  const subId = `sub_dodo_${runTag}`;
  const nowSec = Math.floor(Date.now() / 1000);

  // 1. Standard Webhooks HMAC-SHA256 verification: tampered body -> 401, stale timestamp (>300s) -> 401
  const passEvId = `msg_dodo_pass_${runTag}`;
  const passPayload = {
    business_id: "bus_farnavi_test",
    type: "payment.succeeded",
    timestamp: new Date(nowSec * 1000).toISOString(),
    data: {
      payment_id: `pay_${runTag}`,
      total_amount: 1500,
      currency: "USD",
      status: "succeeded",
      product_cart: [{ product_id: "pdt_pass_30d_test", quantity: 1 }],
      customer: { customer_id: custId, email: userEmail, name: "C3 Dodo Verify" },
      metadata: { userId: user.id },
    },
  };

  const validRaw = JSON.stringify(passPayload);
  const validSig = signStandardWebhook(passEvId, nowSec, validRaw);
  const tamperedRes = await webhookPost(
    makeDodoWebhookReq(passEvId, nowSec, passPayload, {
      rawBody: validRaw.replace("pdt_pass_30d_test", "pdt_pass_90d_test"),
      signature: validSig,
    })
  );
  assert.equal(tamperedRes.status, 401, "Tampered Standard Webhooks body must return 401");

  const staleTs = nowSec - 360;
  const staleRes = await webhookPost(makeDodoWebhookReq(`msg_dodo_stale_${runTag}`, staleTs, passPayload));
  assert.equal(staleRes.status, 401, "Stale Standard Webhooks timestamp (>300s) must return 401");
  console.log("[PASS] 1. Standard Webhooks HMAC-SHA256 rejected tampered body (401) & stale >300s timestamp (401)");

  // 2. Dodo payment.succeeded (pass_30d resolved via product_cart product_id) + duplicate webhook-id idempotency
  createdEventIds.push(passEvId);
  const passRes = await webhookPost(makeDodoWebhookReq(passEvId, nowSec, passPayload));
  assert.equal(passRes.status, 200);
  const passJson = await passRes.json();
  assert.equal(passJson.action, "activated-pass_30d");

  const uAfterPass = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.equal(uAfterPass.plan, "pass_30d");
  assert.equal(uAfterPass.billingProvider, "dodo");
  assert.equal(uAfterPass.billingCustomerId, custId);
  assert.equal(uAfterPass.billingStatus, "paid_pass");
  assert.ok(uAfterPass.entitlementExpiresAt && uAfterPass.entitlementExpiresAt.getTime() > Date.now() + 29 * 86400 * 1000);

  const dupRes = await webhookPost(makeDodoWebhookReq(passEvId, nowSec, passPayload));
  assert.equal(dupRes.status, 200);
  const dupJson = await dupRes.json();
  assert.equal(dupJson.duplicate, true);
  assert.equal(dupJson.action, "ignored-duplicate");
  console.log("[PASS] 2. Dodo payment.succeeded granted 30d Pass via product_id fallback (provider=dodo) & duplicate webhook-id ignored");

  // 2b. Verify Pass holder upgrading to monthly_pro is NOT blocked by 409 ALREADY_SUBSCRIBED
  const fetchCalls = [];
  globalThis.fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input.toString();
    fetchCalls.push({ url, method: init?.method || "GET", headers: init?.headers, body: init?.body });
    if (url.endsWith("/checkouts")) {
      return new Response(
        JSON.stringify({ checkout_url: "https://test.checkout.dodopayments.com/session/chk_123", session_id: "chk_123" }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (url.includes("/customer-portal/session")) {
      return new Response(
        JSON.stringify({ link: "https://test.customer.dodopayments.com/portal/prt_123" }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (url.includes("/subscriptions/")) {
      return new Response(JSON.stringify({ subscription_id: subId, status: "cancelled" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response("Not Found", { status: 404 });
  };

  const passUpgradeCheckout = await checkoutPost(
    makeAuthPostReq("http://127.0.0.1:3000/api/billing/checkout", { sku: "monthly_pro" }, 21)
  );
  assert.equal(passUpgradeCheckout.status, 200, "Pass holder upgrading to monthly_pro must NOT be blocked");
  const checkoutJson = await passUpgradeCheckout.json();
  assert.equal(checkoutJson.provider, "dodo");
  assert.equal(checkoutJson.url, "https://test.checkout.dodopayments.com/session/chk_123");
  assert.equal(fetchCalls[0].url, "https://test.dodopayments.com/checkouts");
  const checkoutBody = JSON.parse(String(fetchCalls[0].body));
  assert.equal(checkoutBody.product_cart[0].product_id, "pdt_monthly_pro_test");
  assert.equal(checkoutBody.metadata.userId, user.id);
  assert.equal(checkoutBody.metadata.sku, "monthly_pro");

  // 3. Dodo subscription.active -> past_due (preserves aiWordsUsed) -> cancelled + out-of-order stale rejection
  const t1 = nowSec + 10;
  const subActiveEvId = `msg_dodo_active_${runTag}`;
  createdEventIds.push(subActiveEvId);
  const subActiveRes = await webhookPost(
    makeDodoWebhookReq(subActiveEvId, nowSec, {
      business_id: "bus_farnavi_test",
      type: "subscription.active",
      timestamp: new Date(t1 * 1000).toISOString(),
      data: {
        subscription_id: subId,
        product_id: "pdt_monthly_pro_test",
        status: "active",
        next_billing_date: new Date(Date.now() + 31 * 86400 * 1000).toISOString(),
        customer: { customer_id: custId, email: userEmail },
        metadata: { userId: user.id, sku: "monthly_pro" },
      },
    })
  );
  assert.equal(subActiveRes.status, 200);
  const uActive = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.equal(uActive.plan, "monthly_pro");
  assert.equal(uActive.billingStatus, "active");
  assert.equal(uActive.billingSubscriptionId, subId);

  // 5b. Duplicate active recurring subscription checkout MUST return 409 ALREADY_SUBSCRIBED
  const dupCheckoutRes = await checkoutPost(
    makeAuthPostReq("http://127.0.0.1:3000/api/billing/checkout", { sku: "yearly_pro" }, 22)
  );
  assert.equal(dupCheckoutRes.status, 409);
  const dupCheckoutJson = await dupCheckoutRes.json();
  assert.equal(dupCheckoutJson.code, "ALREADY_SUBSCRIBED");

  // 6. POST /api/billing/portal under billingProvider="dodo"
  const portalRes = await portalPost(makeAuthPostReq("http://127.0.0.1:3000/api/billing/portal", {}, 23));
  assert.equal(portalRes.status, 200);
  const portalJson = await portalRes.json();
  assert.equal(portalJson.url, "https://test.customer.dodopayments.com/portal/prt_123");
  const portalCall = fetchCalls.find((c) => c.url.includes("/customer-portal/session"));
  assert.ok(
    portalCall && portalCall.url.startsWith(`https://test.dodopayments.com/customers/${encodeURIComponent(custId)}/customer-portal/session`),
    `Unexpected portal URL: ${portalCall?.url}`
  );

  // 7. GDPR cancelRemoteSubscription / cancelBillingSubscriptionForUser for billingProvider="dodo"
  const cancelRes = await cancelRemoteSubscription(uActive);
  assert.equal(cancelRes.ok, true);
  assert.equal(cancelRes.action, "canceled");
  const cancelCall = fetchCalls.find((c) => c.method === "PATCH" && c.url.includes(`/subscriptions/${encodeURIComponent(subId)}`));
  assert.ok(cancelCall, "Expected PATCH /subscriptions/{id} call for Dodo cancel");
  assert.equal(cancelCall.url, `https://test.dodopayments.com/subscriptions/${encodeURIComponent(subId)}`);
  assert.deepEqual(JSON.parse(String(cancelCall.body)), { status: "cancelled" });
  console.log("[PASS] 5-7. Dodo checkout (Pass upgrade allowed, active sub -> 409 ALREADY_SUBSCRIBED), portal & GDPR PATCH cancel verified");

  // Continue lifecycle check: record aiWordsUsed=750, then send subscription.past_due -> words preserved
  await prisma.user.update({ where: { id: user.id }, data: { aiWordsUsed: 750 } });
  const t2 = nowSec + 20;
  const pastDueEvId = `msg_dodo_pastdue_${runTag}`;
  createdEventIds.push(pastDueEvId);
  const pastDueRes = await webhookPost(
    makeDodoWebhookReq(pastDueEvId, nowSec, {
      business_id: "bus_farnavi_test",
      type: "subscription.past_due",
      timestamp: new Date(t2 * 1000).toISOString(),
      data: {
        subscription_id: subId,
        status: "past_due",
        customer: { customer_id: custId, email: userEmail },
      },
    })
  );
  assert.equal(pastDueRes.status, 200);
  const uPastDue = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.equal(uPastDue.billingStatus, "past_due");
  assert.equal(uPastDue.aiWordsUsed, 750, "past_due grace period must preserve aiWordsUsed");

  // Duplicate recurring checkout MUST be blocked (409) during past_due without calling Dodo /checkouts
  const checkoutsBeforePastDue = fetchCalls.filter((c) => c.url.endsWith("/checkouts")).length;
  const pastDueCheckoutRes = await checkoutPost(
    makeAuthPostReq("http://127.0.0.1:3000/api/billing/checkout", { sku: "monthly_pro" }, 24)
  );
  assert.equal(pastDueCheckoutRes.status, 409, "past_due checkout must return 409 ALREADY_SUBSCRIBED");
  const pastDueCheckoutJson = await pastDueCheckoutRes.json();
  assert.equal(pastDueCheckoutJson.code, "ALREADY_SUBSCRIBED");
  assert.match(pastDueCheckoutJson.error, /payment method update/i);
  assert.equal(
    fetchCalls.filter((c) => c.url.endsWith("/checkouts")).length,
    checkoutsBeforePastDue,
    "past_due blocked checkout must not call Dodo /checkouts"
  );

  // Transition to subscription.on_hold -> duplicate recurring checkout MUST also return 409 without calling Dodo /checkouts
  const t2Hold = nowSec + 25;
  const onHoldEvId = `msg_dodo_onhold_${runTag}`;
  createdEventIds.push(onHoldEvId);
  const onHoldRes = await webhookPost(
    makeDodoWebhookReq(onHoldEvId, nowSec, {
      business_id: "bus_farnavi_test",
      type: "subscription.on_hold",
      timestamp: new Date(t2Hold * 1000).toISOString(),
      data: {
        subscription_id: subId,
        status: "on_hold",
        customer: { customer_id: custId, email: userEmail },
      },
    })
  );
  assert.equal(onHoldRes.status, 200);
  const uOnHold = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.equal(uOnHold.billingStatus, "on_hold");
  const checkoutsBeforeOnHold = fetchCalls.filter((c) => c.url.endsWith("/checkouts")).length;
  const onHoldCheckoutRes = await checkoutPost(
    makeAuthPostReq("http://127.0.0.1:3000/api/billing/checkout", { sku: "yearly_pro" }, 25)
  );
  assert.equal(onHoldCheckoutRes.status, 409, "on_hold checkout must return 409 ALREADY_SUBSCRIBED");
  const onHoldCheckoutJson = await onHoldCheckoutRes.json();
  assert.equal(onHoldCheckoutJson.code, "ALREADY_SUBSCRIBED");
  assert.match(onHoldCheckoutJson.error, /payment method update/i);
  assert.equal(
    fetchCalls.filter((c) => c.url.endsWith("/checkouts")).length,
    checkoutsBeforeOnHold,
    "on_hold blocked checkout must not call Dodo /checkouts"
  );

  // Send subscription.cancelled -> downgrades to free
  const t3 = nowSec + 30;
  const cancelEvId = `msg_dodo_cancel_${runTag}`;
  createdEventIds.push(cancelEvId);
  const subCancelRes = await webhookPost(
    makeDodoWebhookReq(cancelEvId, nowSec, {
      business_id: "bus_farnavi_test",
      type: "subscription.cancelled",
      timestamp: new Date(t3 * 1000).toISOString(),
      data: {
        subscription_id: subId,
        status: "cancelled",
        customer: { customer_id: custId, email: userEmail },
      },
    })
  );
  assert.equal(subCancelRes.status, 200);
  const uCanceled = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.equal(uCanceled.plan, "free");
  assert.equal(uCanceled.billingStatus, "canceled");

  // Once canceled, recurring checkout for monthly_pro MUST succeed (200) and call Dodo /checkouts
  const checkoutsBeforeCanceled = fetchCalls.filter((c) => c.url.endsWith("/checkouts")).length;
  const canceledCheckoutRes = await checkoutPost(
    makeAuthPostReq("http://127.0.0.1:3000/api/billing/checkout", { sku: "monthly_pro" }, 26)
  );
  assert.equal(canceledCheckoutRes.status, 200, "canceled user checkout must succeed with 200");
  const canceledCheckoutJson = await canceledCheckoutRes.json();
  assert.equal(canceledCheckoutJson.provider, "dodo");
  assert.equal(canceledCheckoutJson.url, "https://test.checkout.dodopayments.com/session/chk_123");
  assert.equal(fetchCalls.filter((c) => c.url.endsWith("/checkouts")).length, checkoutsBeforeCanceled + 1);

  // Out-of-order stale subscription.active (t2 < t3) MUST be ignored by lastBillingEventAt monotonicity
  const staleOrderEvId = `msg_dodo_stale_order_${runTag}`;
  createdEventIds.push(staleOrderEvId);
  const staleOrderRes = await webhookPost(
    makeDodoWebhookReq(staleOrderEvId, nowSec, {
      business_id: "bus_farnavi_test",
      type: "subscription.active",
      timestamp: new Date(t2 * 1000).toISOString(),
      data: {
        subscription_id: subId,
        product_id: "pdt_monthly_pro_test",
        status: "active",
        customer: { customer_id: custId, email: userEmail },
      },
    })
  );
  assert.equal(staleOrderRes.status, 200);
  const staleOrderJson = await staleOrderRes.json();
  assert.equal(staleOrderJson.action, "ignored-stale");
  const uStillFree = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.equal(uStillFree.plan, "free");
  console.log("[PASS] 3. Dodo lifecycle subscription.active -> past_due (words=750 preserved) -> cancelled + out-of-order stale ignored");

  // 4. Dodo refund.succeeded and dispute.opened immediately revoke Pro access
  const t4 = nowSec + 40;
  const reactivate1EvId = `msg_dodo_react1_${runTag}`;
  createdEventIds.push(reactivate1EvId);
  await webhookPost(
    makeDodoWebhookReq(reactivate1EvId, nowSec, {
      business_id: "bus_farnavi_test",
      type: "subscription.active",
      timestamp: new Date(t4 * 1000).toISOString(),
      data: {
        subscription_id: subId,
        product_id: "pdt_yearly_pro_test",
        status: "active",
        customer: { customer_id: custId, email: userEmail },
      },
    })
  );
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).plan, "yearly_pro");

  const refundEvId = `msg_dodo_refund_${runTag}`;
  createdEventIds.push(refundEvId);
  const refundRes = await webhookPost(
    makeDodoWebhookReq(refundEvId, nowSec, {
      business_id: "bus_farnavi_test",
      type: "refund.succeeded",
      timestamp: new Date((t4 + 5) * 1000).toISOString(),
      data: {
        customer: { customer_id: custId, email: userEmail },
        subscription_id: subId,
      },
    })
  );
  assert.equal(refundRes.status, 200);
  assert.equal((await refundRes.json()).action, "revoked-refund");
  const uRefunded = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.equal(uRefunded.plan, "free");
  assert.equal(uRefunded.billingStatus, "refunded");

  const t5 = nowSec + 50;
  const reactivate2EvId = `msg_dodo_react2_${runTag}`;
  createdEventIds.push(reactivate2EvId);
  await webhookPost(
    makeDodoWebhookReq(reactivate2EvId, nowSec, {
      business_id: "bus_farnavi_test",
      type: "subscription.active",
      timestamp: new Date(t5 * 1000).toISOString(),
      data: {
        subscription_id: subId,
        product_id: "pdt_yearly_pro_test",
        status: "active",
        customer: { customer_id: custId, email: userEmail },
      },
    })
  );
  assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).plan, "yearly_pro");

  const disputeEvId = `msg_dodo_dispute_${runTag}`;
  createdEventIds.push(disputeEvId);
  const disputeRes = await webhookPost(
    makeDodoWebhookReq(disputeEvId, nowSec, {
      business_id: "bus_farnavi_test",
      type: "dispute.opened",
      timestamp: new Date((t5 + 5) * 1000).toISOString(),
      data: {
        customer: { customer_id: custId, email: userEmail },
        subscription_id: subId,
      },
    })
  );
  assert.equal(disputeRes.status, 200);
  assert.equal((await disputeRes.json()).action, "revoked-dispute");
  const uDisputed = await prisma.user.findUniqueOrThrow({ where: { id: user.id } });
  assert.equal(uDisputed.plan, "free");
  assert.equal(uDisputed.billingStatus, "disputed");
  console.log("[PASS] 4. Dodo refund.succeeded & dispute.opened immediately revoked Pro -> free (refunded / disputed)");

  console.log("ALL C3-P0-1 DODO PAYMENTS REAL-PRISMA VERIFICATION CHECKS PASSED.");
} finally {
  globalThis.fetch = origFetch;
  globalThis.__c3_dodo_sessionToken = undefined;
  for (const k of envKeys) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }

  if (createdEventIds.length > 0) {
    await prisma.billingWebhookEvent.deleteMany({ where: { eventId: { in: createdEventIds } } }).catch(() => {});
  }
  if (createdUserIds.length > 0) {
    await prisma.session.deleteMany({ where: { userId: { in: createdUserIds } } }).catch(() => {});
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } }).catch(() => {});
  }
  await prisma.$disconnect();
}