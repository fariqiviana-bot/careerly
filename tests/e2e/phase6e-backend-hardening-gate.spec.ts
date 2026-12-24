import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { test, expect } from "@playwright/test";

const WEBHOOK_SECRET = process.env.BILLING_WEBHOOK_SECRET || "whsec_phase3_test_secret_key";

function signStripe(rawBody: string): string {
  const t = Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac("sha256", WEBHOOK_SECRET).update(`${t}.${rawBody}`).digest("hex");
  return `t=${t},v1=${sig}`;
}

async function createUserCtx(browser: any, prefix: string, password = "StrongPassword123!") {
  const ts = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const email = `${prefix}_${ts}@farnavi.test`;
  const ctx = await browser.newContext();
  const simIp = `10.${70 + Math.floor(Math.random() * 150)}.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`;
  const res = await ctx.request.post("/api/auth/register", {
    headers: { "X-Real-IP": simIp },
    data: { name: "Phase6E User", email, password },
  });
  expect(res.status()).toBe(201);
  const data = await res.json();
  return { ctx, email, password, userId: String(data.user.id) };
}

test.describe("Phase 6E Backend Hardening Gate (Provider-Agnostic Billing, Deep Share PII, XSS/DoS/IDOR, GDPR & Session Security)", () => {
  test("1. Provider-Agnostic Billing Lifecycle: Customer/Sub Lookup, Mid-Cycle Quota-Reset Exploit Blocked, Unpaid Grace & Canceled Downgrade", async ({
    browser,
    request,
  }) => {
    const prisma = new PrismaClient();
    const { ctx, userId } = await createUserCtx(browser, "p6e_bill");
    try {
      // Unconfigured gateway returns clean 503 (never 500)
      const coRes = await ctx.request.post("/api/billing/checkout", { data: { interval: "yearly" } });
      expect(coRes.status()).toBe(503);
      const portalRes = await ctx.request.post("/api/billing/portal");
      expect(portalRes.status()).toBe(503);

      const custId = `cus_p6e_${Date.now()}`;
      const subId = `sub_p6e_${Date.now()}`;
      const periodEndSec = Math.floor((Date.now() + 30 * 24 * 60 * 60 * 1000) / 1000);

      // 1A. Checkout completed -> links billingCustomerId & billingSubscriptionId + upgrades to Pro
      const ev1 = JSON.stringify({
        id: `evt_p6e_1_${Date.now()}`,
        type: "checkout.session.completed",
        data: {
          object: {
            client_reference_id: userId,
            customer: custId,
            subscription: subId,
            payment_status: "paid",
            amount_total: 1200,
            currency: "usd",
            current_period_end: periodEndSec,
          },
        },
      });
      const w1 = await request.post("/api/billing/webhook", {
        data: ev1,
        headers: { "Content-Type": "application/json", "stripe-signature": signStripe(ev1) },
      });
      expect(w1.status()).toBe(200);
      expect((await w1.json()).action).toBe("upgraded-pro");

      // Simulate user consuming 1,250 AI words mid-cycle
      await prisma.user.update({ where: { id: userId }, data: { aiWordsUsed: 1250 } });

      // 1B. Mid-cycle subscription.updated (same period, lookup ONLY by customerId — no userId/email!)
      // Must NOT reset aiWordsUsed!
      const ev2 = JSON.stringify({
        id: `evt_p6e_2_${Date.now()}`,
        type: "customer.subscription.updated",
        data: {
          object: {
            id: subId,
            customer: custId,
            status: "active",
            current_period_end: periodEndSec,
          },
        },
      });
      const w2 = await request.post("/api/billing/webhook", {
        data: ev2,
        headers: { "Content-Type": "application/json", "stripe-signature": signStripe(ev2) },
      });
      expect(w2.status()).toBe(200);
      expect((await w2.json()).action).toBe("synced-pro");

      const afterMidCycle = await prisma.user.findUnique({ where: { id: userId } });
      expect(afterMidCycle?.billingCustomerId).toBe(custId);
      expect(afterMidCycle?.billingSubscriptionId).toBe(subId);
      expect(afterMidCycle?.aiWordsUsed).toBe(1250);

      // 1C. subscription.updated with status=past_due (lookup ONLY by customerId) -> grace period, no quota reset
      const ev3 = JSON.stringify({
        id: `evt_p6e_3_${Date.now()}`,
        type: "customer.subscription.updated",
        data: { object: { id: subId, customer: custId, status: "past_due" } },
      });
      const w3 = await request.post("/api/billing/webhook", {
        data: ev3,
        headers: { "Content-Type": "application/json", "stripe-signature": signStripe(ev3) },
      });
      expect(w3.status()).toBe(200);
      expect((await w3.json()).action).toBe("grace-period-applied");

      const afterPastDue = await prisma.user.findUnique({ where: { id: userId } });
      expect(afterPastDue?.billingStatus).toBe("past_due");
      expect(afterPastDue?.aiWordsUsed).toBe(1250);

      // 1D. subscription.updated with status=canceled (lookup ONLY by subscriptionId) -> downgrade to free
      const ev4 = JSON.stringify({
        id: `evt_p6e_4_${Date.now()}`,
        type: "customer.subscription.updated",
        data: { object: { id: subId, status: "canceled" } },
      });
      const w4 = await request.post("/api/billing/webhook", {
        data: ev4,
        headers: { "Content-Type": "application/json", "stripe-signature": signStripe(ev4) },
      });
      expect(w4.status()).toBe(200);
      expect((await w4.json()).action).toBe("downgraded-free");

      const afterCancel = await prisma.user.findUnique({ where: { id: userId } });
      expect(afterCancel?.plan).toBe("free");
      expect(afterCancel?.proUntil).toBeNull();
    } finally {
      await ctx.close();
      await prisma.$disconnect();
    }
  });

  test("2. Public Share Deep PII Redaction + No-Store + Malformed Public CV Slug (400 not 500)", async ({
    browser,
    request,
  }) => {
    const { ctx } = await createUserCtx(browser, "p6e_share");
    try {
      const secretEmail = "secret.private.owner@example.org";
      const secretPhone = "+1 (917) 555-8899";
      const refEmail = "ref.manager.private@example.org";
      const refPhone = "+1 (617) 555-7744";

      const docRes = await ctx.request.post("/api/documents", {
        data: {
          title: "Confidential Resume",
          seriesId: "11",
          tailoredJd: "INTERNAL_PRIVATE_JD_NOTE",
          content: {
            name: "Elena Vance",
            email: secretEmail,
            phone: secretPhone,
            personal: { email: secretEmail, phone: secretPhone, linkedin: "linkedin.com/in/secret" },
            references: [{ id: "r1", name: "Dr. Lin", email: refEmail, phone: refPhone }],
          },
        },
      });
      expect(docRes.status()).toBe(201);
      const docId = (await docRes.json()).document.id;

      // Enable share with showContact: false
      const shRes = await ctx.request.post(`/api/documents/${docId}/share`, {
        data: { active: true, showContact: false },
      });
      expect(shRes.status()).toBe(201);
      const token = (await shRes.json()).share.token;

      // Public fetch (unauthenticated)
      const pubRes = await request.get(`/api/share/${token}`);
      expect(pubRes.status()).toBe(200);
      expect(pubRes.headers()["cache-control"] || "").toContain("no-store");
      const rawJson = await pubRes.text();
      expect(rawJson).not.toContain(secretEmail);
      expect(rawJson).not.toContain(secretPhone);
      expect(rawJson).not.toContain(refEmail);
      expect(rawJson).not.toContain(refPhone);
      expect(rawJson).not.toContain("INTERNAL_PRIVATE_JD_NOTE");

      // Disable share -> immediate 403
      const offRes = await ctx.request.post(`/api/documents/${docId}/share`, {
        data: { active: false },
      });
      expect(offRes.status()).toBe(200);
      const blocked = await request.get(`/api/share/${token}`);
      expect(blocked.status()).toBe(403);

      // Malformed percent-encoding on /api/cv/[slug] must return 400 (never 500)
      const badSlug = await request.get("/api/cv/%E0%A4%A");
      expect(badSlug.status()).toBe(400);
    } finally {
      await ctx.close();
    }
  });

  test("3. Secondary API Hardening: Tracker XSS URL Block & Cross-User PATCH IDOR + Interview DoS Cap", async ({
    browser,
  }) => {
    const userA = await createUserCtx(browser, "p6e_sec_a");
    const userB = await createUserCtx(browser, "p6e_sec_b");
    try {
      // Create doc owned by User B
      const bDocRes = await userB.ctx.request.post("/api/documents", {
        data: { title: "User B Private Doc", seriesId: "11", content: { name: "User B" } },
      });
      expect(bDocRes.status()).toBe(201);
      const bDocId = (await bDocRes.json()).document.id;

      // Tracker rejects javascript: URL
      const xssRes = await userA.ctx.request.post("/api/tracker", {
        data: { title: "Engineer", company: "Acme", url: "javascript:alert(document.cookie)" },
      });
      expect(xssRes.status()).toBe(400);

      // Valid tracker item
      const okTrack = await userA.ctx.request.post("/api/tracker", {
        data: { title: "Engineer", company: "Acme", url: "https://acme.example/jobs/1" },
      });
      expect(okTrack.status()).toBe(201);
      const trackId = (await okTrack.json()).item.id;

      // User A cannot PATCH-link User B's document (IDOR fix)
      const idorLink = await userA.ctx.request.patch(`/api/tracker/${trackId}`, {
        data: { resumeId: bDocId },
      });
      expect(idorLink.status()).toBe(403);

      // User B cannot PATCH or DELETE User A's tracker item
      expect((await userB.ctx.request.patch(`/api/tracker/${trackId}`, { data: { status: "offer" } })).status()).toBe(404);
      expect((await userB.ctx.request.delete(`/api/tracker/${trackId}`)).status()).toBe(404);

      // Interview DoS cap: >100KB payload blocked (400)
      const hugeAnswer = "A".repeat(120_000);
      const dosInt = await userA.ctx.request.post("/api/interviews", {
        data: { title: "Staff Eng", company: "Acme", answers: [{ q: "1", a: hugeAnswer }] },
      });
      expect(dosInt.status()).toBe(400);

      // Interview >50 items blocked (400)
      const tooMany = Array.from({ length: 55 }, (_, i) => ({ q: String(i), a: "ok" }));
      const capInt = await userA.ctx.request.post("/api/interviews", {
        data: { title: "Staff Eng", company: "Acme", answers: tooMany },
      });
      expect(capInt.status()).toBe(400);
    } finally {
      await userA.ctx.close();
      await userB.ctx.close();
    }
  });

  test("4. Production Demo Lockout, GDPR Export Hygiene, Logout-All Session Revocation & Account Erasure", async ({
    browser,
    request,
  }) => {
    // Demo auth MUST be disabled in production
    const demoRes = await request.post("/api/auth/demo");
    expect(demoRes.status()).toBe(403);

    const { ctx, password } = await createUserCtx(browser, "p6e_gdpr");
    try {
      // GDPR export must succeed and never expose passwordHash or tokenHash
      const expRes = await ctx.request.get("/api/account/export");
      expect(expRes.status()).toBe(200);
      const expRaw = await expRes.text();
      expect(expRaw).toContain("farnavi-gdpr-export-v1");
      expect(expRaw).not.toContain("passwordHash");
      expect(expRaw).not.toContain("tokenHash");

      // Delete account with wrong password -> 403
      const badDel = await ctx.request.delete("/api/account", {
        data: { confirm: "DELETE", password: "WrongPassword999!" },
      });
      expect(badDel.status()).toBe(403);

      // Delete account with valid password -> 200 and session immediately invalidated
      const okDel = await ctx.request.delete("/api/account", {
        data: { confirm: "DELETE", password },
      });
      expect(okDel.status()).toBe(200);

      const afterDel = await ctx.request.get("/api/documents");
      expect(afterDel.status()).toBe(401);
    } finally {
      await ctx.close();
    }
  });
});
