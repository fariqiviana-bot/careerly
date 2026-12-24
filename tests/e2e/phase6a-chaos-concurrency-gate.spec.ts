import http from "node:http";
import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import { computeStripeSignatureHeader } from "../../lib/server/billing-webhook";
import { callAiJson } from "../../lib/server/ai-client";

const WEBHOOK_SECRET = process.env.BILLING_WEBHOOK_SECRET || "whsec_phase3_test_secret_key";

test.describe("Phase 6A Destructive Chaos & Concurrency Gate (TOCTOU, Herd, Quota Race, PDF Storm, AI Fault Injection)", () => {
  test.setTimeout(150_000);

  test("1. Free 1-Resume + 1-Cover Cap TOCTOU Attack: 10 Simultaneous Resumes, 5 Simultaneous Covers & 3 Simultaneous Duplicates", async ({ browser }) => {
    const ts = Date.now();
    const ctx = await browser.newContext();
    try {
      const reg = await ctx.request.post("/api/auth/register", {
        data: { name: "Race Free User", email: `p6a_free_${ts}@farnavi.test`, password: "StrongPassword123!" },
      });
      expect(reg.status()).toBe(201);

      // Fire 10 simultaneous resume creates at the exact same millisecond -> strictly 1 succeeds, 9 blocked
      const results = await Promise.all(
        Array.from({ length: 10 }, (_, i) =>
          ctx.request.post("/api/documents", {
            data: {
              id: `p6a-race-doc-${ts}-${i}`,
              type: "resume",
              title: `Concurrent Resume ${i}`,
              seriesId: "11",
              content: { name: "Race Free User" },
            },
          })
        )
      );

      const statuses = results.map((r) => r.status());
      const createdCount = statuses.filter((s) => s === 201).length;
      const blockedCount = statuses.filter((s) => s === 403).length;
      const serverErrCount = statuses.filter((s) => s >= 500).length;

      expect(serverErrCount, `Unexpected 5xx under race: ${JSON.stringify(statuses)}`).toBe(0);
      expect(createdCount, `Free user bypassed 1-resume cap! statuses=${JSON.stringify(statuses)}`).toBe(1);
      expect(blockedCount).toBe(9);

      // Fire 5 simultaneous cover letter creates -> strictly 1 succeeds, 4 blocked
      const coverResults = await Promise.all(
        Array.from({ length: 5 }, (_, i) =>
          ctx.request.post("/api/documents", {
            data: {
              id: `p6a-race-cov-${ts}-${i}`,
              type: "cover",
              title: `Concurrent Cover ${i}`,
              seriesId: "11",
              content: { name: "Race Free User" },
            },
          })
        )
      );
      const coverStatuses = coverResults.map((r) => r.status());
      expect(coverStatuses.filter((s) => s >= 500).length).toBe(0);
      expect(coverStatuses.filter((s) => s === 201).length).toBe(1);
      expect(coverStatuses.filter((s) => s === 403).length).toBe(4);

      // Verify DB truth: strictly 2 documents exist (1 resume + 1 cover letter)
      const listRes = await ctx.request.get("/api/documents?fields=summary&limit=20");
      expect(listRes.status()).toBe(200);
      const listJson = await listRes.json();
      expect(listJson.documents.length).toBe(2);

      // Fire 3 simultaneous duplicate calls on existing resume -> ALL 3 must be blocked with 403 PAYWALL_LIMIT_REACHED
      const firstId = listJson.documents[0].id;
      const dupResults = await Promise.all(
        Array.from({ length: 3 }, () => ctx.request.post(`/api/documents/${firstId}/duplicate`))
      );
      for (const r of dupResults) {
        expect(r.status()).toBe(403);
        expect((await r.json()).code).toBe("PAYWALL_LIMIT_REACHED");
      }
    } finally {
      await ctx.close();
    }
  });

  test("2. Billing Webhook Thundering Herd: 10 Simultaneous Identical Events + Malformed/Oversized Payloads", async ({ browser }) => {
    const ts = Date.now();
    const ctx = await browser.newContext();
    try {
      const email = `p6a_wh_${ts}@farnavi.test`;
      const reg = await ctx.request.post("/api/auth/register", {
        data: { name: "Webhook Herd User", email, password: "StrongPassword123!" },
      });
      expect(reg.status()).toBe(201);
      const userId = (await reg.json()).user.id;

      const eventPayload = JSON.stringify({
        id: `evt_herd_${ts}`,
        type: "checkout.session.completed",
        data: {
          object: {
            client_reference_id: userId,
            customer_email: email,
            payment_status: "paid",
            amount_total: 1200,
            currency: "usd",
            current_period_end: Math.floor(Date.now() / 1000) + 30 * 86400,
          },
        },
      });
      const sigHeader = computeStripeSignatureHeader(eventPayload, WEBHOOK_SECRET);

      // Fire 10 simultaneous identical webhooks
      const herd = await Promise.all(
        Array.from({ length: 10 }, () =>
          ctx.request.post("/api/billing/webhook", {
            headers: { "Content-Type": "application/json", "stripe-signature": sigHeader },
            data: eventPayload,
          })
        )
      );

      const bodies: any[] = [];
      for (const r of herd) {
        expect(r.status(), "Webhook herd must never 500").toBe(200);
        bodies.push(await r.json());
      }

      const processed = bodies.filter((b) => b.action === "upgraded-pro" && !b.duplicate);
      const duplicates = bodies.filter((b) => b.duplicate === true && b.action === "ignored-duplicate");
      expect(processed.length).toBe(1);
      expect(duplicates.length).toBe(9);

      // Verify user actually upgraded to Pro
      const entRes = await ctx.request.get("/api/billing/entitlements");
      expect(entRes.status()).toBe(200);
      expect((await entRes.json()).plan).toBe("pro");

      // Corrupt JSON with valid HMAC -> 400 (never 500)
      const corruptBody = "{not-valid-json";
      const corruptSig = computeStripeSignatureHeader(corruptBody, WEBHOOK_SECRET);
      const corruptRes = await ctx.request.post("/api/billing/webhook", {
        headers: { "Content-Type": "application/json", "stripe-signature": corruptSig },
        data: Buffer.from(corruptBody, "utf8"),
      });
      expect(corruptRes.status()).toBe(400);

      // Oversized payload (>512KB) -> 400 (never 500)
      const hugeBody = "x".repeat(520 * 1024);
      const hugeSig = computeStripeSignatureHeader(hugeBody, WEBHOOK_SECRET);
      const hugeRes = await ctx.request.post("/api/billing/webhook", {
        headers: { "Content-Type": "application/json", "stripe-signature": hugeSig },
        data: Buffer.from(hugeBody, "utf8"),
      });
      expect(hugeRes.status()).toBe(400);
    } finally {
      await ctx.close();
    }
  });

  test("3. AI Word Quota TOCTOU Race: 10 Simultaneous Calls with Only 250 Words Remaining (Max 2 Allowed)", async ({ browser }) => {
    const ts = Date.now();
    const ctx = await browser.newContext();
    const prisma = new PrismaClient();
    try {
      const email = `p6a_ai_${ts}@farnavi.test`;
      const reg = await ctx.request.post("/api/auth/register", {
        data: { name: "AI Race User", email, password: "StrongPassword123!" },
      });
      expect(reg.status()).toBe(201);
      const userId = (await reg.json()).user.id;
      expect((await ctx.request.post("/api/billing/trial/start")).status()).toBe(200);

      const entBefore = await (await ctx.request.get("/api/billing/entitlements")).json();
      const trialQuota = Number(entBefore.aiWordsQuota);
      expect(trialQuota).toBeGreaterThanOrEqual(300);

      // Leave strictly 250 words remaining. /api/ai/bullet reserves 90 words -> strictly at most 2 calls (180 words) can succeed.
      const startUsed = trialQuota - 250;
      await prisma.user.update({
        where: { id: userId },
        data: {
          aiWordsUsed: startUsed,
          aiQuotaResetAt: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000),
        },
      });

      const burst = await Promise.all(
        Array.from({ length: 10 }, (_, i) =>
          ctx.request.post("/api/ai/bullet", {
            data: { role: `Engineer ${i}`, company: "Acme", keyword: "TypeScript", count: 2 },
          })
        )
      );

      const statuses = burst.map((r) => r.status());
      const okCount = statuses.filter((s) => s === 200).length;
      const quotaBlockedCount = statuses.filter((s) => s === 429).length;
      const errCount = statuses.filter((s) => s >= 500).length;

      expect(errCount, `Unexpected 5xx in AI quota race: ${JSON.stringify(statuses)}`).toBe(0);
      expect(okCount, `AI quota race leaked! statuses=${JSON.stringify(statuses)}`).toBe(2);
      expect(quotaBlockedCount).toBe(8);

      // Verify DB aiWordsUsed never exceeded trialQuota and reconciled P0-4 post-completion words within 2 * 90 = 180
      const updated = await prisma.user.findUnique({ where: { id: userId }, select: { aiWordsUsed: true } });
      expect(updated?.aiWordsUsed).toBeLessThanOrEqual(trialQuota);
      expect(updated?.aiWordsUsed).toBeGreaterThan(startUsed);
      expect(updated?.aiWordsUsed).toBeLessThanOrEqual(startUsed + 180);
    } finally {
      await prisma.$disconnect();
      await ctx.close();
    }
  });

  test("4. PDF Engine Concurrency Storm (6 Simultaneous Vector Renders) + Clean Recovery", async ({ browser }) => {
    const ts = Date.now();
    const ctx = await browser.newContext();
    try {
      expect(
        (
          await ctx.request.post("/api/auth/register", {
            data: { name: "PDF Storm User", email: `p6a_pdf_${ts}@farnavi.test`, password: "StrongPassword123!" },
          })
        ).status()
      ).toBe(201);
      expect((await ctx.request.post("/api/billing/trial/start")).status()).toBe(200);

      const payload = {
        seriesId: "11",
        paperSize: "a4",
        content: {
          name: "PDF Storm User",
          role: "Principal Systems Engineer",
          email: `p6a_pdf_${ts}@farnavi.test`,
          summary: "Built resilient high-throughput distributed services.",
          experience: [
            { role: "Staff Engineer", company: "CloudScale", period: "2021 - Present", bullets: ["Reduced p99 latency by 45% across 12 regions."] },
          ],
        },
      };

      // Fire 12 simultaneous Vector PDF renders (2 active slots + 8 queue slots = 10; excess must 503 with Retry-After: 3)
      const storm = await Promise.all(
        Array.from({ length: 12 }, () => ctx.request.post("/api/export/pdf", { data: payload }))
      );

      let pdfSuccess = 0;
      let queueFullCount = 0;
      for (const r of storm) {
        const st = r.status();
        expect([200, 503], `PDF storm returned unexpected status ${st}`).toContain(st);
        if (st === 200) {
          const buf = await r.body();
          expect(buf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
          expect(buf.length).toBeGreaterThan(5000);
          pdfSuccess++;
        } else {
          queueFullCount++;
          expect(r.headers()["retry-after"]).toBe("3");
          const body = await r.json();
          expect(body.code).toBe("PDF_QUEUE_FULL");
        }
      }
      expect(pdfSuccess).toBeGreaterThanOrEqual(2);
      expect(queueFullCount).toBeGreaterThanOrEqual(1);

      // Post-storm recovery check: Chromium pool must still be completely healthy
      const after = await ctx.request.post("/api/export/pdf", { data: payload });
      expect(after.status()).toBe(200);
      const afterBuf = await after.body();
      expect(afterBuf.subarray(0, 5).toString("ascii")).toBe("%PDF-");
    } finally {
      await ctx.close();
    }
  });

  test("5. External AI Chaos Fault Injection (Upstream 500 Secret Leak, Malformed JSON, Empty Body, Hard Timeout)", async () => {
    let mode: "500" | "bad-json" | "empty" | "hang" = "500";
    const server = http.createServer((_req, res) => {
      if (mode === "500") {
        res.writeHead(500, { "Content-Type": "text/plain" });
        res.end("SENSITIVE_UPSTREAM_TRACE sk-secret-leak-999999");
        return;
      }
      if (mode === "bad-json") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ choices: [{ message: { content: "{not valid json" } }] }));
        return;
      }
      if (mode === "empty") {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ choices: [] }));
        return;
      }
      // hang mode: delay 2500ms while timeout is 700ms
      setTimeout(() => {
        if (!res.writableEnded) {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ choices: [{ message: { content: '{"ok":true}' } }] }));
        }
      }, 2500);
    });

    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address();
    const port = typeof addr === "object" && addr ? addr.port : 0;

    const prevKey = process.env.AI_API_KEY;
    const prevBase = process.env.AI_BASE_URL;
    const prevTimeout = process.env.AI_TIMEOUT_MS;

    try {
      process.env.AI_API_KEY = "sk-chaos-test-key-123456";
      process.env.AI_BASE_URL = `http://127.0.0.1:${port}/v1`;
      process.env.AI_TIMEOUT_MS = "700";

      // 5a. Upstream 500 must fail safely and NEVER leak upstream body or secret
      mode = "500";
      const r500 = await callAiJson({ messages: [{ role: "user", content: "hi" }] });
      expect(r500.ok).toBe(false);
      if (!r500.ok) {
        expect(r500.reason).toBe("Upstream HTTP 500");
        expect(r500.reason).not.toContain("sk-secret");
        expect(r500.reason).not.toContain("SENSITIVE_UPSTREAM");
      }

      // 5b. Malformed JSON must fail cleanly
      mode = "bad-json";
      const rBad = await callAiJson({ messages: [{ role: "user", content: "hi" }] });
      expect(rBad.ok).toBe(false);

      // 5c. Empty response must fail cleanly
      mode = "empty";
      const rEmpty = await callAiJson({ messages: [{ role: "user", content: "hi" }] });
      expect(rEmpty.ok).toBe(false);

      // 5d. Hard timeout must abort near 700ms (never hang 2500ms)
      mode = "hang";
      const t0 = Date.now();
      const rHang = await callAiJson({ messages: [{ role: "user", content: "hi" }] });
      const elapsed = Date.now() - t0;
      expect(rHang.ok).toBe(false);
      if (!rHang.ok) expect(rHang.reason).toBe("AI timeout");
      expect(elapsed).toBeLessThan(2000);
    } finally {
      if (prevKey === undefined) delete process.env.AI_API_KEY; else process.env.AI_API_KEY = prevKey;
      if (prevBase === undefined) delete process.env.AI_BASE_URL; else process.env.AI_BASE_URL = prevBase;
      if (prevTimeout === undefined) delete process.env.AI_TIMEOUT_MS; else process.env.AI_TIMEOUT_MS = prevTimeout;
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});