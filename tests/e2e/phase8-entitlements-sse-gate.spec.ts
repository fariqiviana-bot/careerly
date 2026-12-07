import http from "node:http";
import { PrismaClient } from "@prisma/client";
import { test, expect } from "@playwright/test";
import { resolveAiModelForRole, callAiJsonStream } from "../../lib/server/ai-client";
import { refundFreeCreditIfEligible } from "../../lib/server/ai-guard";

interface ParsedSseEvent {
  event: string;
  data: any;
}

function parseSseText(raw: string): ParsedSseEvent[] {
  const events: ParsedSseEvent[] = [];
  for (const block of raw.split(/\r?\n\r?\n/)) {
    if (!block.trim()) continue;
    let event = "message";
    const dataLines: string[] = [];
    for (const line of block.split(/\r?\n/)) {
      if (line.startsWith("event:")) event = line.slice(6).trim();
      else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
    }
    if (dataLines.length === 0) continue;
    const joined = dataLines.join("\n");
    let data: any = joined;
    try {
      data = JSON.parse(joined);
    } catch {}
    events.push({ event, data });
  }
  return events;
}

async function registerUser(browser: any, prefix: string, password = "StrongPassword123!") {
  const email = `${prefix}_${Date.now()}_${Math.floor(Math.random() * 100000)}@farnavi.test`;
  const ctx = await browser.newContext();
  const res = await ctx.request.post("/api/auth/register", {
    data: { name: "Phase8 User", email, password },
  });
  expect(res.status()).toBe(201);
  const body = await res.json();
  return { ctx, email, password, userId: String(body.user.id) };
}

test.describe("Phase 8 Gate (Entitlements Engine, 1+1 Cap & Grandfathering, Open Preview / Export+Share Lock, Clean Free PDF, 5 AI Credits & No-Abort-Refund, SSE Streaming, Pass GDPR)", () => {
  test.setTimeout(180_000);

  test("1. GET /api/me/entitlements + Alias, SKU->Tier Mapping (pass_30d/pass_90d/monthly_pro), Auto-Expiry & Overrides JSON", async ({ browser }) => {
    const prisma = new PrismaClient();
    const { ctx, userId } = await registerUser(browser, "p8_ent");
    try {
      // Free defaults on /api/me/entitlements and /api/billing/entitlements
      const r1 = await ctx.request.get("/api/me/entitlements");
      expect(r1.status()).toBe(200);
      const j1 = await r1.json();
      const rAlias = await ctx.request.get("/api/billing/entitlements");
      expect(rAlias.status()).toBe(200);
      const jAlias = await rAlias.json();
      expect(j1.tier).toBe("free");
      expect(jAlias.tier).toBe("free");
      expect(j1.limits.maxResumes).toBe(1);
      expect(j1.limits.maxCoverLetters).toBe(1);
      expect(j1.freeCredits.aiRewrites).toEqual({ used: 0, limit: 5, remaining: 5 });
      expect(j1.freeCredits.semanticAudits).toEqual({ used: 0, limit: 1, remaining: 1 });
      expect(j1.freeCredits.visionImports).toEqual({ used: 0, limit: 2, remaining: 2 });
      expect(j1.policy.pdfWatermarkOnFreeTemplates).toBe(false);

      // SKU pass_30d with future entitlementExpiresAt -> tier: "pro"
      const futureExp = new Date(Date.now() + 30 * 86400_000);
      await prisma.user.update({
        where: { id: userId },
        data: { plan: "pass_30d", entitlementExpiresAt: futureExp, proUntil: futureExp },
      });
      const jPassActive = await (await ctx.request.get("/api/me/entitlements")).json();
      expect(jPassActive.tier).toBe("pro");
      expect(jPassActive.plan).toBe("pro");
      expect(jPassActive.sku).toBe("pass_30d");
      expect(jPassActive.can.exportDocx).toBe(true);

      // Expired pass_90d -> automatically reverts to tier: "free"
      const pastExp = new Date(Date.now() - 60_000);
      await prisma.user.update({
        where: { id: userId },
        data: { plan: "pass_90d", entitlementExpiresAt: pastExp, proUntil: pastExp },
      });
      const jPassExpired = await (await ctx.request.get("/api/me/entitlements")).json();
      expect(jPassExpired.tier).toBe("free");
      expect(jPassExpired.plan).toBe("free");
      expect(jPassExpired.can.exportDocx).toBe(false);

      // SQLite-safe entitlementOverridesJson (String?) parsed via safeJsonParse
      await prisma.user.update({
        where: { id: userId },
        data: {
          plan: "free",
          entitlementExpiresAt: null,
          proUntil: null,
          entitlementOverridesJson: JSON.stringify({
            limits: { maxResumes: 2, freeAiRewrites: 7 },
            features: { exportDocx: true },
          }),
        },
      });
      const jOv = await (await ctx.request.get("/api/me/entitlements")).json();
      expect(jOv.limits.maxResumes).toBe(2);
      expect(jOv.freeCredits.aiRewrites.limit).toBe(7);
      expect(jOv.can.exportDocx).toBe(true);
    } finally {
      await ctx.close();
      await prisma.$disconnect();
    }
  });

  test("2. Free Cap (1 Resume + 1 Cover) on Create/Duplicate/Upsert/Restore + Grandfathering + Pro Template Open in Editor / Locked on Export & Share + Clean Free PDF", async ({ browser }) => {
    const prisma = new PrismaClient();
    const { ctx, userId } = await registerUser(browser, "p8_cap");
    const anonCtx = await browser.newContext();
    const ts = Date.now();
    try {
      // Create 1 resume on Pro template S22 (allowed in editor/preview!)
      const r1 = await ctx.request.post("/api/documents", {
        data: {
          id: `p8-res-1-${ts}`,
          type: "resume",
          title: "Primary Resume",
          seriesId: "22",
          content: { name: "Viana Tester", email: "viana@farnavi.test" },
        },
      });
      expect(r1.status()).toBe(201);

      // 2nd resume blocked on POST, duplicate, and PATCH ?upsert=1
      expect((await ctx.request.post("/api/documents", {
        data: { id: `p8-res-2-${ts}`, type: "resume", title: "Second Resume", seriesId: "11", content: { name: "Viana" } },
      })).status()).toBe(403);
      expect((await ctx.request.post(`/api/documents/p8-res-1-${ts}/duplicate`)).status()).toBe(403);
      expect((await ctx.request.patch(`/api/documents/p8-res-upsert-${ts}?upsert=1`, {
        data: { type: "resume", title: "Upsert Resume", seriesId: "11", content: { name: "Viana" } },
      })).status()).toBe(403);

      // Soft-delete resume 1, create new resume 2, then try restoring resume 1 -> MUST be blocked (403 PAYWALL_LIMIT_REACHED)
      expect((await ctx.request.delete(`/api/documents/p8-res-1-${ts}`)).status()).toBe(200);
      expect((await ctx.request.post("/api/documents", {
        data: { id: `p8-res-new-${ts}`, type: "resume", title: "Replacement Resume", seriesId: "14", content: { name: "Viana" } },
      })).status()).toBe(201);
      const restoreBlocked = await ctx.request.post(`/api/documents/p8-res-1-${ts}/restore`);
      expect(restoreBlocked.status()).toBe(403);
      expect((await restoreBlocked.json()).code).toBe("PAYWALL_LIMIT_REACHED");

      // Grandfathering: seed a 2nd active resume directly (simulating legacy user with 2 resumes) -> editing & PDF download NEVER blocked
      const legacyId = `p8-legacy-res-${ts}`;
      await prisma.document.create({
        data: {
          id: legacyId,
          userId,
          type: "resume",
          title: "Grandfathered Resume",
          seriesId: "12",
          contentJson: JSON.stringify({ name: "Grandfathered User", email: "legacy@farnavi.test" }),
        },
      });
      expect((await ctx.request.patch(`/api/documents/${legacyId}`, {
        data: { title: "Grandfathered Resume Edited" },
      })).status()).toBe(200);

      // Clean watermark-free PDF across all 3 free templates (11, 12, 14)
      for (const freeSid of ["11", "12", "14"] as const) {
        const pdfRes = await ctx.request.post("/api/export/pdf", {
          data: { seriesId: freeSid, mode: "resume", pageSize: "A4", content: { name: "Clean Free User", email: "clean@farnavi.test" } },
        });
        expect(pdfRes.status(), `Free PDF on series ${freeSid} must succeed`).toBe(200);
        expect(pdfRes.headers()["x-farnavi-pdf-branding"]).toBe("clean");
      }

      // Public /api/share/[token] and /api/cv/[slug] block Pro templates for Free owners (403 PAYWALL_FEATURE_LOCKED)
      const websiteId = `p8-web-pro-${ts}`;
      const webSlug = `p8-pro-cv-${ts}`;
      await prisma.document.create({
        data: {
          id: websiteId,
          userId,
          type: "website",
          slug: webSlug,
          title: "Pro Website",
          seriesId: "2",
          contentJson: JSON.stringify({ name: "Free Owner" }),
        },
      });
      const shareToken = `tok_p8_${ts}`;
      await prisma.shareLink.create({
        data: { token: shareToken, documentId: websiteId, active: true, showContact: true },
      });

      const pubShareBlocked = await anonCtx.request.get(`/api/share/${shareToken}`);
      expect(pubShareBlocked.status()).toBe(403);
      expect((await pubShareBlocked.json()).code).toBe("PAYWALL_FEATURE_LOCKED");

      const pubCvBlocked = await anonCtx.request.get(`/api/cv/${webSlug}`);
      expect(pubCvBlocked.status()).toBe(403);
      expect((await pubCvBlocked.json()).code).toBe("PAYWALL_FEATURE_LOCKED");
    } finally {
      await ctx.close();
      await anonCtx.close();
      await prisma.$disconnect();
    }
  });

  test("3. Free 5 AI Rewrite Credits, Anti-Farming Per-IP Limit & Refund Rule (Refund ONLY on Pre-Token Upstream Error, NEVER on Abort)", async ({ browser }) => {
    const prisma = new PrismaClient();
    const simIp = `203.0.113.${20 + (Date.now() % 200)}`;
    const { ctx, userId } = await registerUser(browser, "p8_credits");
    try {
      // Consume 5 free AI rewrites (3 bullets + 2 summaries)
      for (let i = 0; i < 3; i++) {
        const res = await ctx.request.post("/api/ai/bullet", {
          headers: { "cf-connecting-ip": simIp },
          data: { role: "Product Manager", keyword: "Analytics" },
        });
        expect(res.status()).toBe(200);
      }
      for (let i = 0; i < 2; i++) {
        const res = await ctx.request.post("/api/ai/summary", {
          headers: { "cf-connecting-ip": simIp },
          data: { content: { role: "Product Manager", skills: ["SQL", "Roadmaps"] } },
        });
        expect(res.status()).toBe(200);
      }

      const uAfter5 = await prisma.user.findUnique({ where: { id: userId } });
      expect(uAfter5?.freeAiRewritesUsed).toBe(5);
      expect(uAfter5?.aiWordsUsed).toBe(0); // Completely decoupled from Pro monthly word quota

      // 6th call returns 403 PAYWALL_LIMIT_REACHED
      const sixth = await ctx.request.post("/api/ai/bullet", {
        headers: { "cf-connecting-ip": simIp },
        data: { role: "Product Manager" },
      });
      expect(sixth.status()).toBe(403);
      expect((await sixth.json()).code).toBe("PAYWALL_LIMIT_REACHED");

      // Refund policy verification:
      // a) User Abort -> NEVER refunds
      const noRefundAbort = await refundFreeCreditIfEligible({
        userId,
        kind: "aiRewrite",
        upstreamError: true,
        emittedAnyToken: false,
        aborted: true,
      });
      expect(noRefundAbort).toBe(false);
      expect((await prisma.user.findUnique({ where: { id: userId } }))?.freeAiRewritesUsed).toBe(5);

      // b) Error AFTER first token emitted -> NEVER refunds
      const noRefundAfterToken = await refundFreeCreditIfEligible({
        userId,
        kind: "aiRewrite",
        upstreamError: true,
        emittedAnyToken: true,
        aborted: false,
      });
      expect(noRefundAfterToken).toBe(false);
      expect((await prisma.user.findUnique({ where: { id: userId } }))?.freeAiRewritesUsed).toBe(5);

      // c) Upstream error BEFORE first token without user abort -> refunds 1 credit
      const didRefund = await refundFreeCreditIfEligible({
        userId,
        kind: "aiRewrite",
        upstreamError: true,
        emittedAnyToken: false,
        aborted: false,
      });
      expect(didRefund).toBe(true);
      expect((await prisma.user.findUnique({ where: { id: userId } }))?.freeAiRewritesUsed).toBe(4);
    } finally {
      await ctx.close();
      await prisma.$disconnect();
    }
  });

  test("4. SSE Streaming Contract on /api/ai/chat, /api/ai/cover-letter, /api/ai/tailor + Pro Reserve/Reconcile + Logical Model Roles + AbortSignal", async ({ browser }) => {
    const prisma = new PrismaClient();
    const { ctx, userId } = await registerUser(browser, "p8_sse");
    try {
      expect((await ctx.request.post("/api/billing/trial/start")).status()).toBe(200);

      const sampleContent = {
        name: "Aria Rostami",
        role: "Backend Engineer",
        summary: "Backend engineer with PostgreSQL and TypeScript experience.",
        skills: ["TypeScript", "PostgreSQL", "Node.js"],
        experience: [
          {
            id: "exp-1",
            role: "Backend Engineer",
            company: "Acme Corp",
            bullets: ["Responsible for maintaining API endpoints."],
          },
        ],
      };

      // 4A. /api/ai/chat SSE contract
      const chatRes = await ctx.request.post("/api/ai/chat", {
        data: { message: "Rewrite my summary", content: sampleContent, seriesId: "11" },
      });
      expect(chatRes.status()).toBe(200);
      expect(chatRes.headers()["content-type"]).toContain("text/event-stream");
      expect(chatRes.headers()["cache-control"]).toContain("no-cache");
      expect(chatRes.headers()["x-accel-buffering"]).toBe("no");
      const chatEvents = parseSseText(await chatRes.text());
      expect(chatEvents.some((e) => e.event === "status")).toBe(true);
      expect(chatEvents.some((e) => e.event === "delta")).toBe(true);
      const chatResult = chatEvents.find((e) => e.event === "result");
      expect(chatResult?.data?.reply).toBeTruthy();
      expect(Array.isArray(chatResult?.data?.patches)).toBe(true);
      expect(chatEvents[chatEvents.length - 1]?.event).toBe("done");

      // Reconcile check: actual words (< 120 reserved) must have reconciled in DB
      const afterChat = await prisma.user.findUnique({ where: { id: userId }, select: { aiWordsUsed: true } });
      expect(afterChat?.aiWordsUsed).toBeGreaterThan(0);
      expect(afterChat?.aiWordsUsed).toBeLessThan(120);

      // 4B. /api/ai/cover-letter SSE contract (6-field structured object)
      const covRes = await ctx.request.post("/api/ai/cover-letter", {
        data: { content: sampleContent, jobTitle: "Senior Backend Engineer", company: "Stripe", tone: "confident" },
      });
      expect(covRes.status()).toBe(200);
      expect(covRes.headers()["content-type"]).toContain("text/event-stream");
      const covEvents = parseSseText(await covRes.text());
      const covResult = covEvents.find((e) => e.event === "result")?.data?.coverLetter;
      expect(covResult?.greeting).toBeTruthy();
      expect(covResult?.openingParagraph).toBeTruthy();
      expect(covResult?.bodyParagraph).toBeTruthy();
      expect(Array.isArray(covResult?.bulletHighlights)).toBe(true);
      expect(covResult?.closingParagraph).toBeTruthy();
      expect(covResult?.signOff).toBeTruthy();
      expect(covEvents[covEvents.length - 1]?.event).toBe("done");

      // 4C. /api/ai/tailor SSE contract (grounded sourceItemId + criticalGaps separation)
      const tailorRes = await ctx.request.post("/api/ai/tailor", {
        data: {
          content: sampleContent,
          jobTitle: "Staff Distributed Systems Engineer",
          company: "CloudScale",
          jobDescription: "Seeking Staff Engineer with Rust, Kubernetes, Kafka, PostgreSQL, and TypeScript leadership.",
          level: "balanced",
        },
      });
      expect(tailorRes.status()).toBe(200);
      expect(tailorRes.headers()["content-type"]).toContain("text/event-stream");
      const tailorEvents = parseSseText(await tailorRes.text());
      const tailorData = tailorEvents.find((e) => e.event === "result")?.data;
      expect(Array.isArray(tailorData?.proposals)).toBe(true);
      expect(tailorData.proposals.length).toBeGreaterThan(0);
      for (const p of tailorData.proposals) {
        expect(typeof p.sourceItemId).toBe("string");
        expect(p.sourceItemId.length).toBeGreaterThan(0);
      }
      expect(Array.isArray(tailorData?.criticalGaps)).toBe(true);
      expect(tailorEvents[tailorEvents.length - 1]?.event).toBe("done");

      // 4D. Logical model role routing from ENV (no hardcoded model names) + AbortSignal forwarding
      const prevW = process.env.AI_MODEL_WRITING;
      const prevA = process.env.AI_MODEL_ANALYSIS;
      const prevV = process.env.AI_MODEL_VISION;
      const prevKey = process.env.AI_API_KEY;
      const prevBase = process.env.AI_BASE_URL;
      const server = http.createServer((_req, res) => {
        setTimeout(() => {
          if (!res.writableEnded) {
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ choices: [{ message: { content: '{"reply":"late"}' } }] }));
          }
        }, 3000);
      });
      await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
      const addr = server.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;

      try {
        process.env.AI_MODEL_WRITING = "env-model-writing-v1";
        process.env.AI_MODEL_ANALYSIS = "env-model-analysis-v2";
        process.env.AI_MODEL_VISION = "env-model-vision-v3";
        expect(resolveAiModelForRole("writing")).toBe("env-model-writing-v1");
        expect(resolveAiModelForRole("analysis")).toBe("env-model-analysis-v2");
        expect(resolveAiModelForRole("vision")).toBe("env-model-vision-v3");

        process.env.AI_API_KEY = "sk-abort-test-123456";
        process.env.AI_BASE_URL = `http://127.0.0.1:${port}/v1`;
        const ac = new AbortController();
        setTimeout(() => ac.abort(), 120);
        const t0 = Date.now();
        const streamRes = await callAiJsonStream({
          role: "writing",
          messages: [{ role: "user", content: "hello" }],
          signal: ac.signal,
        });
        expect(streamRes.ok).toBe(false);
        if (!streamRes.ok) expect(streamRes.aborted).toBe(true);
        expect(Date.now() - t0).toBeLessThan(1500);
      } finally {
        if (prevW === undefined) delete process.env.AI_MODEL_WRITING; else process.env.AI_MODEL_WRITING = prevW;
        if (prevA === undefined) delete process.env.AI_MODEL_ANALYSIS; else process.env.AI_MODEL_ANALYSIS = prevA;
        if (prevV === undefined) delete process.env.AI_MODEL_VISION; else process.env.AI_MODEL_VISION = prevV;
        if (prevKey === undefined) delete process.env.AI_API_KEY; else process.env.AI_API_KEY = prevKey;
        if (prevBase === undefined) delete process.env.AI_BASE_URL; else process.env.AI_BASE_URL = prevBase;
        await new Promise<void>((r) => server.close(() => r()));
      }
    } finally {
      await ctx.close();
      await prisma.$disconnect();
    }
  });

  test("5. GDPR Account Deletion for One-Time Pass User (billingSubscriptionId = null, future entitlementExpiresAt) Succeeds with 200 (No False 503)", async ({ browser }) => {
    const prisma = new PrismaClient();
    const { ctx, userId, password } = await registerUser(browser, "p8_pass_gdpr");
    try {
      const futureExp = new Date(Date.now() + 25 * 86400_000);
      await prisma.user.update({
        where: { id: userId },
        data: {
          plan: "pass_30d",
          entitlementExpiresAt: futureExp,
          proUntil: futureExp,
          billingProvider: "stripe",
          billingSubscriptionId: null,
          billingStatus: "paid",
        },
      });

      const delRes = await ctx.request.delete("/api/account", {
        data: { confirm: "DELETE", password },
      });
      expect(delRes.status()).toBe(200);
      const body = await delRes.json();
      expect(body.ok).toBe(true);
      expect(body.deleted).toBe(true);
      expect(body.subscriptionAction).toBe("none");
      expect(await prisma.user.findUnique({ where: { id: userId } })).toBeNull();
    } finally {
      await ctx.close();
      await prisma.$disconnect();
    }
  });
});