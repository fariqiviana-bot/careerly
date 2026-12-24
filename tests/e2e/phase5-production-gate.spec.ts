import { test, expect } from "@playwright/test";
import sharp from "sharp";
import { scrubPiiString, sanitizeLogMeta } from "../../lib/server/logger";

test.describe("Phase 5 Production Gate (Healthcheck, PII-Safe Logger, 22-Route AuthZ Matrix, Offline/Conflict, Mobile Studio)", () => {
  test.setTimeout(120_000);

  test("1. Healthcheck (/api/health), PII-Free Structured Logger & Branded 404", async ({ request }) => {
    // 1a. Unauthenticated /api/health returns minimal ok payload; detailed metrics require ADMIN_API_SECRET in production
    const hPub = await request.get("/api/health");
    expect(hPub.status()).toBe(200);
    expect(hPub.headers()["cache-control"]).toContain("no-store");
    const adminSecret = process.env.ADMIN_API_SECRET || "";
    const hRes = await request.get("/api/health", adminSecret ? { headers: { Authorization: `Bearer ${adminSecret}` } } : undefined);
    expect(hRes.status()).toBe(200);
    expect(hRes.headers()["cache-control"]).toContain("no-store");
    const h = await hRes.json();
    expect(h.status).toBe("ok");
    expect(h.checks.database.status).toBe("up");
    expect(typeof h.checks.database.latencyMs).toBe("number");
    expect(h.uptimeSeconds).toBeGreaterThanOrEqual(0);
    // Must never leak secrets or DB connection strings
    const rawHealth = JSON.stringify(h);
    expect(rawHealth).not.toContain("DATABASE_URL");
    expect(rawHealth).not.toContain("whsec_");

    // 1b. Structured logger scrubs emails, phones, tokens & sensitive keys
    const scrubbed = scrubPiiString(
      "Failed for aria@example.com phone +1 (415) 555-8921 Bearer eyJhbGciOiJIUzI1NiJ9.secret.sig hex 0123456789abcdef0123456789abcdef"
    );
    expect(scrubbed).not.toContain("aria@example.com");
    expect(scrubbed).not.toContain("555-8921");
    expect(scrubbed).not.toContain("eyJhbGciOiJIUzI1NiJ9");
    expect(scrubbed).not.toContain("0123456789abcdef0123456789abcdef");
    expect(scrubbed).toContain("[REDACTED_EMAIL]");
    expect(scrubbed).toContain("[REDACTED_PHONE]");

    const cleanMeta = sanitizeLogMeta({
      userId: "usr_123",
      email: "user@secret.org",
      password: "MyPassword123!",
      content: { summary: "Private resume content" },
      statusCode: 500,
    }) as Record<string, any>;
    expect(cleanMeta.userId).toBe("usr_123");
    expect(cleanMeta.email).toBe("[REDACTED]");
    expect(cleanMeta.password).toBe("[REDACTED]");
    expect(cleanMeta.content).toBe("[REDACTED]");
    expect(cleanMeta.statusCode).toBe(500);

    // 1c. Branded 404 page
    const notFound = await request.get("/this-route-definitely-does-not-exist-404");
    expect(notFound.status()).toBe(404);
    const nfHtml = await notFound.text();
    expect(nfHtml).toContain("Page not found");
  });

  test("2. Negative Authorization Matrix across 22+ API Endpoints (401 Anon, 403 Free, 403/404 Non-Owner, 200 Owner)", async ({ browser }) => {
    const ts = Date.now();
    const anonCtx = await browser.newContext();
    const freeCtx = await browser.newContext();
    const proCtx = await browser.newContext();

    try {
      // Register User A (Free) & User B (Pro/Trial Owner)
      expect(
        (
          await freeCtx.request.post("/api/auth/register", {
            data: { name: "Matrix Free", email: `p5_free_${ts}@farnavi.test`, password: "StrongPassword123!" },
          })
        ).status()
      ).toBe(201);

      expect(
        (
          await proCtx.request.post("/api/auth/register", {
            data: { name: "Matrix Owner", email: `p5_owner_${ts}@farnavi.test`, password: "StrongPassword123!" },
          })
        ).status()
      ).toBe(201);
      expect((await proCtx.request.post("/api/billing/trial/start")).status()).toBe(200);

      // Seed Owner (User B) resources: document, version, share, tracker, interview, media asset
      const docId = `p5-owner-doc-${ts}`;
      expect(
        (
          await proCtx.request.post("/api/documents", {
            data: { id: docId, title: "Owner Executive CV", seriesId: "2", content: { name: "Matrix Owner" } },
          })
        ).status()
      ).toBe(201);

      const verRes = await proCtx.request.post(`/api/documents/${docId}/versions`, { data: { label: "v1" } });
      expect(verRes.status()).toBe(201);
      const versionId = (await verRes.json()).version.id;

      const trkRes = await proCtx.request.post("/api/tracker", {
        data: { title: "Staff Engineer", company: "Stripe", status: "applied" },
      });
      expect(trkRes.status()).toBe(201);
      const trackerId = (await trkRes.json()).item.id;

      const intRes = await proCtx.request.post("/api/interviews", {
        data: { title: "Staff Engineer", company: "Stripe", answers: [] },
      });
      expect(intRes.status()).toBe(201);
      const interviewId = (await intRes.json()).item.id;

      const imgBuf = await sharp({
        create: { width: 20, height: 20, channels: 3, background: { r: 20, g: 40, b: 80 } },
      })
        .jpeg()
        .toBuffer();
      const medRes = await proCtx.request.post("/api/media/upload", {
        multipart: { kind: "photo", documentId: docId, file: { name: "owner.jpg", mimeType: "image/jpeg", buffer: imgBuf } },
      });
      expect(medRes.status()).toBe(201);
      const mediaId = (await medRes.json()).asset.id;

      // A. Unauthenticated -> MUST return 401 across private routes
      const anonChecks: Array<[string, "GET" | "POST" | "PATCH" | "DELETE", any?]> = [
        ["/api/documents", "GET"],
        ["/api/documents", "POST", { id: "x", title: "x", seriesId: "11", content: {} }],
        [`/api/documents/${docId}`, "GET"],
        [`/api/documents/${docId}`, "PATCH", { title: "hack" }],
        [`/api/documents/${docId}`, "DELETE"],
        [`/api/documents/${docId}/duplicate`, "POST"],
        [`/api/documents/${docId}/versions`, "GET"],
        [`/api/documents/${docId}/versions/${versionId}/restore`, "POST"],
        [`/api/documents/${docId}/share`, "GET"],
        [`/api/documents/${docId}/share`, "POST", {}],
        ["/api/tracker", "GET"],
        [`/api/tracker/${trackerId}`, "PATCH", { status: "offer" }],
        ["/api/interviews", "GET"],
        [`/api/interviews/${interviewId}`, "DELETE"],
        ["/api/master-profile", "GET"],
        ["/api/account/export", "GET"],
        ["/api/me/entitlements", "GET"],
        ["/api/billing/entitlements", "GET"],
        ["/api/ai/status", "GET"],
        ["/api/ai/bullet", "POST", { role: "Engineer" }],
        ["/api/export/docx", "POST", { seriesId: "11", content: { name: "x" } }],
        ["/api/export/bundle", "POST", { seriesId: "11", content: { name: "x" } }],
        ["/api/export/pdf", "POST", { seriesId: "11", content: { name: "x" } }],
        ["/api/export/txt", "POST", { content: { name: "x" } }],
        ["/api/analyze", "POST", { content: { name: "x" } }],
        ["/api/import/parse", "POST", { text: "Sample resume text long enough to validate" }],
        [`/api/media/${mediaId}`, "DELETE"],
      ];

      for (const [url, method, data] of anonChecks) {
        const res = await anonCtx.request.fetch(url, { method, ...(data ? { data } : {}) });
        expect(res.status(), `Anon ${method} ${url} must be 401`).toBe(401);
      }

      // B. Non-Owner (User A) accessing User B's resources -> MUST return 403 or 404
      const crossUserChecks: Array<[string, "GET" | "POST" | "PATCH" | "DELETE", any?]> = [
        [`/api/documents/${docId}`, "GET"],
        [`/api/documents/${docId}`, "PATCH", { title: "Hijacked" }],
        [`/api/documents/${docId}`, "DELETE"],
        [`/api/documents/${docId}/duplicate`, "POST"],
        [`/api/documents/${docId}/versions`, "GET"],
        [`/api/documents/${docId}/versions/${versionId}/restore`, "POST"],
        [`/api/documents/${docId}/share`, "GET"],
        [`/api/documents/${docId}/share`, "POST", {}],
        [`/api/tracker/${trackerId}`, "PATCH", { status: "rejected" }],
        [`/api/tracker/${trackerId}`, "DELETE"],
        [`/api/interviews/${interviewId}`, "DELETE"],
        [`/api/media/${mediaId}`, "DELETE"],
      ];

      for (const [url, method, data] of crossUserChecks) {
        const res = await freeCtx.request.fetch(url, { method, ...(data ? { data } : {}) });
        expect([403, 404], `Cross-user ${method} ${url} must be 403/404, got ${res.status()}`).toContain(res.status());
      }

      // C. Free User accessing Pro-only endpoints -> MUST return 403
      const freeBlockedChecks: Array<[string, any]> = [
        ["/api/export/docx", { seriesId: "11", content: { name: "Free" } }],
        ["/api/export/bundle", { seriesId: "11", content: { name: "Free" } }],
        ["/api/export/pdf", { seriesId: "2", content: { name: "Free" } }],
        ["/api/ai/cover-letter", { content: { name: "Free" }, jobTitle: "Eng", company: "Acme" }],
        ["/api/ai/chat", { message: "Improve my resume", content: { name: "Free" } }],
        ["/api/ai/tailor", { content: { name: "Free" }, jobTitle: "Eng", company: "Acme", jobDescription: "React TypeScript Node.js Engineer role" }],
        ["/api/ai/translate", { content: { name: "Free" }, targetLanguage: "French" }],
      ];
      for (const [url, data] of freeBlockedChecks) {
        const res = await freeCtx.request.post(url, { data });
        expect(res.status(), `Free POST ${url} must be 403`).toBe(403);
      }

      // D. Owner (User B) retains full authorized access -> 200
      expect((await proCtx.request.get(`/api/documents/${docId}`)).status()).toBe(200);
      expect((await proCtx.request.get(`/api/documents/${docId}/versions`)).status()).toBe(200);
      expect((await proCtx.request.get("/api/tracker")).status()).toBe(200);
      expect((await proCtx.request.get("/api/interviews")).status()).toBe(200);
      expect((await proCtx.request.get("/api/account/export")).status()).toBe(200);
    } finally {
      await anonCtx.close();
      await freeCtx.close();
      await proCtx.close();
    }
  });

  test("3. Studio Resilience: Offline Queue + Manual Retry, 409 Conflict Check, Zero Base64 in localStorage & Mobile 390px Layout", async ({ browser }) => {
    const ts = Date.now();
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      expect(
        (
          await ctx.request.post("/api/auth/register", {
            data: { name: "Resilience Tester", email: `p5_res_${ts}@farnavi.test`, password: "StrongPassword123!" },
          })
        ).status()
      ).toBe(201);

      const docId = `p5-res-doc-${ts}`;
      const createRes = await ctx.request.post("/api/documents", {
        data: {
          id: docId,
          title: "Initial Mobile CV",
          seriesId: "11",
          content: {
            name: "Resilience Tester",
            role: "Product Engineer",
            email: `p5_res_${ts}@farnavi.test`,
            photoUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
          },
        },
      });
      expect(createRes.status()).toBe(201);
      const initialUpdatedAt = (await createRes.json()).document.updatedAt;

      // 3a. Verify 409 Conflict detection on stale expectedUpdatedAt (two-tab edit conflict)
      await new Promise((r) => setTimeout(r, 80));
      const tab1Update = await ctx.request.patch(`/api/documents/${docId}`, {
        data: { title: "Tab 1 Updated Title", expectedUpdatedAt: initialUpdatedAt },
      });
      expect(tab1Update.status()).toBe(200);
      const tab2Conflict = await ctx.request.patch(`/api/documents/${docId}`, {
        data: { title: "Tab 2 Stale Write", expectedUpdatedAt: initialUpdatedAt },
      });
      expect(tab2Conflict.status()).toBe(409);

      // 3b. Open Studio in mobile viewport (390x844) -> verify Edit/Preview switcher & no major horizontal overflow
      const page = await ctx.newPage();
      await page.goto(`/editor/${docId}`, { waitUntil: "networkidle" });
      await expect(page.getByTestId("mobile-pane-switcher")).toBeVisible();

      // Switch to Live Preview on mobile & back to Editor
      await page.getByTestId("mobile-pane-preview").click();
      await expect(page.getByTestId("mobile-pane-preview")).toHaveAttribute("data-active", "true");
      await expect(page.locator("section.ed-canvas")).toBeVisible();
      await page.getByTestId("mobile-pane-edit").click();

      const overflowPx = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflowPx, `Mobile studio horizontal overflow too large: ${overflowPx}px`).toBeLessThanOrEqual(8);

      // 3c. Verify localStorage NEVER stores Base64 data:image/ strings (#22)
      const hasBase64InLs = await page.evaluate(() => {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (!k) continue;
          const v = localStorage.getItem(k) || "";
          if (v.includes("data:image/")) return true;
        }
        return false;
      });
      expect(hasBase64InLs).toBe(false);

      // 3d. Simulate Offline during edit -> Offline Retry button appears -> go Online -> recovers & persists to DB (#23)
      await ctx.setOffline(true);
      await page.evaluate(() => window.dispatchEvent(new Event("offline")));
      await expect(page.getByTestId("save-retry-btn")).toBeVisible({ timeout: 5000 });

      // Edit title while offline
      const titleInput = page.locator('input[value="Tab 1 Updated Title"]').first();
      await titleInput.fill("Offline Recovered Title");

      // Bring network back online -> online listener flushes queued save
      await ctx.setOffline(false);
      await page.evaluate(() => window.dispatchEvent(new Event("online")));
      await expect(page.getByTestId("save-retry-btn")).toBeHidden({ timeout: 10_000 });

      // Confirm DB persisted the edit made while offline
      await expect
        .poll(
          async () => {
            const r = await ctx.request.get(`/api/documents/${docId}`);
            const j = await r.json();
            return j?.document?.title;
          },
          { timeout: 10_000 }
        )
        .toBe("Offline Recovered Title");
    } finally {
      await ctx.close();
    }
  });
});