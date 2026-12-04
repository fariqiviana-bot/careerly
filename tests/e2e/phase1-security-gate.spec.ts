import { test, expect } from "@playwright/test";
import crypto from "node:crypto";
import fs from "node:fs";
import { PrismaClient } from "@prisma/client";

function ensureEnv() {
  if (!fs.existsSync(".env")) return;
  for (const line of fs.readFileSync(".env", "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
}

test.describe("Phase 1 Security Gate (P0 Auth, Session Hash, CSRF, CSP, Rate Limit)", () => {
  test.setTimeout(90_000);

  test("1. All private API routes reject unauthenticated calls with 401 (zero demo fallback)", async ({ request }) => {
    const privateEndpoints: Array<{ method: "GET" | "POST" | "PATCH" | "PUT" | "DELETE"; url: string; data?: any }> = [
      { method: "GET",    url: "/api/documents" },
      { method: "POST",   url: "/api/documents", data: { title: "No Auth" } },
      { method: "GET",    url: "/api/documents/nonexistent" },
      { method: "PATCH",  url: "/api/documents/nonexistent", data: { title: "Hack" } },
      { method: "DELETE", url: "/api/documents/nonexistent" },
      { method: "POST",   url: "/api/documents/nonexistent/duplicate" },
      { method: "GET",    url: "/api/documents/nonexistent/share" },
      { method: "POST",   url: "/api/documents/nonexistent/share", data: { active: true } },
      { method: "GET",    url: "/api/documents/nonexistent/versions" },
      { method: "POST",   url: "/api/documents/nonexistent/versions", data: { label: "x" } },
      { method: "GET",    url: "/api/master-profile" },
      { method: "PUT",    url: "/api/master-profile", data: { summary: "x" } },
      { method: "POST",   url: "/api/master-profile", data: { action: "sync-contact-to-all", contact: {} } },
      { method: "GET",    url: "/api/tracker" },
      { method: "POST",   url: "/api/tracker", data: { title: "Dev", company: "Co" } },
      { method: "GET",    url: "/api/interviews" },
      { method: "POST",   url: "/api/interviews", data: { title: "Dev", company: "Co" } },
      { method: "POST",   url: "/api/analyze", data: { content: {} } },
      { method: "POST",   url: "/api/editor/auto-fit", data: { content: {} } },
      { method: "POST",   url: "/api/export/docx", data: { content: { name: "Test" } } },
      { method: "POST",   url: "/api/export/bundle", data: { content: { name: "Test" } } },
      { method: "POST",   url: "/api/export/txt", data: { content: { name: "Test" } } },
      { method: "POST",   url: "/api/import/parse", data: { text: "Some resume text longer than twenty chars" } },
      { method: "GET",    url: "/api/ai/status" },
      { method: "POST",   url: "/api/ai/bullet", data: { role: "Engineer" } },
      { method: "POST",   url: "/api/ai/summary", data: { content: {} } },
      { method: "POST",   url: "/api/ai/chat", data: { message: "hi", content: {} } },
      { method: "POST",   url: "/api/ai/cover-letter", data: { content: {} } },
      { method: "POST",   url: "/api/ai/tailor", data: { content: {}, jobDescription: "Senior Engineer with TypeScript experience" } },
      { method: "POST",   url: "/api/ai/translate", data: { content: {}, targetLanguage: "German" } },
    ];

    for (const ep of privateEndpoints) {
      const res = await request.fetch(ep.url, {
        method: ep.method,
        ...(ep.data ? { data: ep.data } : {}),
      });
      expect(res.status(), `Expected 401 on ${ep.method} ${ep.url}, got ${res.status()}`).toBe(401);
    }

    // Production mode must disable /api/auth/demo unless ALLOW_DEMO_AUTH=true
    const demoRes = await request.post("/api/auth/demo");
    expect(demoRes.status(), "POST /api/auth/demo must be 403 in production").toBe(403);

    // Hardcoded cross-tenant slug fallback must be closed
    const cvRes = await request.get("/api/cv/viana-fariqi");
    expect(cvRes.status()).toBe(404);
  });

  test("2. Session token is hashed with SHA-256 in DB & cookie has HttpOnly + SameSite=Lax", async ({ browser }) => {
    ensureEnv();
    const prisma = new PrismaClient();
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const ts = Date.now();
    const email = `sec_hash_${ts}@farnavi.test`;

    try {
      const reg = await page.request.post("/api/auth/register", {
        data: { name: "Hash Auditor", email, password: "StrongPassword123!" },
      });
      expect(reg.status()).toBe(201);

      const setCookie = reg.headers()["set-cookie"] || "";
      expect(setCookie.toLowerCase()).toContain("httponly");
      expect(setCookie.toLowerCase()).toContain("samesite=lax");

      const m = setCookie.match(/farnavi_session=([^;]+)/);
      expect(m, "Missing farnavi_session cookie").toBeTruthy();
      const rawToken = m![1];
      const expectedHash = crypto.createHash("sha256").update(rawToken).digest("hex");

      const sessionRow = await prisma.session.findUnique({ where: { tokenHash: expectedHash } });
      expect(sessionRow, "Session must be stored by SHA-256 tokenHash").toBeTruthy();
      expect(sessionRow!.tokenHash).toBe(expectedHash);
      expect(sessionRow!.tokenHash).not.toBe(rawToken);
      expect(sessionRow!.tokenHash.length).toBe(64);
    } finally {
      await ctx.close();
      await prisma.$disconnect();
    }
  });

  test("3. CSRF Origin/Sec-Fetch-Site protection + CSP & Security Headers", async ({ request }) => {
    // Security headers on page response
    const home = await request.get("/login");
    expect(home.status()).toBe(200);
    const h = home.headers();
    expect(h["content-security-policy"]).toContain("default-src 'self'");
    expect(h["content-security-policy"]).toContain("object-src 'none'");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("SAMEORIGIN");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");

    // Cross-origin POST blocked with 403 by middleware
    const badOrigin = await request.post("/api/auth/login", {
      headers: { origin: "https://attacker.evil" },
      data: { email: "a@b.com", password: "x" },
    });
    expect(badOrigin.status()).toBe(403);

    // Cross-site fetch metadata blocked with 403 by middleware
    const crossSite = await request.post("/api/documents", {
      headers: { "sec-fetch-site": "cross-site" },
      data: { title: "CSRF" },
    });
    expect(crossSite.status()).toBe(403);
  });

  test("4. ShareLink enforces expiresAt (410) & redacts full contact PII when showContact=false", async ({ browser }) => {
    ensureEnv();
    const prisma = new PrismaClient();
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const ts = Date.now();
    const docId = `sec-share-${ts}`;

    try {
      const reg = await page.request.post("/api/auth/register", {
        data: { name: "Share Owner", email: `sec_share_${ts}@farnavi.test`, password: "StrongPassword123!" },
      });
      expect(reg.status()).toBe(201);

      const cr = await page.request.post("/api/documents", {
        data: {
          id: docId,
          title: "Private Contact Resume",
          seriesId: "11",
          content: {
            name: "Nadia Rahimi",
            email: "secret@example.com",
            phone: "555-999-1111",
            location: "Seattle, WA",
            linkedin: "linkedin.com/in/secret-profile",
            website: "https://secret.dev",
          },
        },
      });
      expect(cr.status()).toBe(201);

      const sh = await page.request.post(`/api/documents/${docId}/share`, {
        data: { active: true, showContact: false },
      });
      expect(sh.status()).toBe(201);
      const { share } = await sh.json();

      // Public read redacts all contact fields including linkedin & website
      const anonCtx = await browser.newContext();
      const pubRes = await anonCtx.request.get(`/api/share/${share.token}`);
      expect(pubRes.status()).toBe(200);
      const pubData = await pubRes.json();
      expect(pubData.document.content.email).toBe("hidden@private.link");
      expect(pubData.document.content.linkedin).toBe("");
      expect(pubData.document.content.website).toBe("");

      // Expire the link -> must return 410 Gone
      await prisma.shareLink.update({
        where: { id: share.id },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });
      const expRes = await anonCtx.request.get(`/api/share/${share.token}`);
      expect(expRes.status()).toBe(410);

      await anonCtx.close();
    } finally {
      await ctx.close();
      await prisma.$disconnect();
    }
  });

  test("5. Login rate limit returns 429 & resists X-Forwarded-For spoofing", async ({ request }) => {
    const email = `rl_probe_${Date.now()}@farnavi.test`;
    for (let i = 0; i < 10; i++) {
      const r = await request.post("/api/auth/login", {
        headers: { "x-forwarded-for": `203.0.113.${i + 1}` },
        data: { email, password: "wrong-password" },
      });
      expect(r.status()).toBe(401);
    }

    const blocked = await request.post("/api/auth/login", {
      headers: { "x-forwarded-for": "198.51.100.99" },
      data: { email, password: "wrong-password" },
    });
    expect(blocked.status()).toBe(429);
    expect(Number(blocked.headers()["retry-after"] || 0)).toBeGreaterThan(0);
  });
});
