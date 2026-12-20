import assert from "node:assert/strict";
import fs from "node:fs";
import module from "node:module";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), "utf8");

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

const { default: sitemap } = await import("@/app/sitemap");
const { default: robots } = await import("@/app/robots");

// 1. Static assertions
const tryPageSrc = read("app/(marketing)/try/page.tsx");
assert.ok(!/^\s*["']use client["']/m.test(tryPageSrc), "app/(marketing)/try/page.tsx must be a Server Component");
assert.ok(tryPageSrc.includes("export const metadata"), "/try page must export metadata");
assert.ok(tryPageSrc.includes('canonical: "/try"'), "/try page must declare canonical /try");
assert.ok(tryPageSrc.includes("serializeJsonLd"), "/try page must use serializeJsonLd");
assert.ok(tryPageSrc.includes("WebApplication"), "/try page must emit WebApplication JSON-LD");

const tryViewSrc = read("components/marketing/try-studio-view.tsx");
assert.ok(tryViewSrc.includes("@/lib/billing/plan-policy"), "try-studio-view.tsx must import from @/lib/billing/plan-policy");
assert.ok(tryViewSrc.includes("FREE_TEMPLATE_COUNT"), "try-studio-view.tsx must use FREE_TEMPLATE_COUNT");
assert.ok(tryViewSrc.includes("PDF_WATERMARK_ON_FREE_TEMPLATES"), "try-studio-view.tsx must use PDF_WATERMARK_ON_FREE_TEMPLATES");
assert.ok(tryViewSrc.includes('farnavi.try.pendingDraft'), "try-studio-view.tsx must use farnavi.try.pendingDraft");
const nonTelemetryFetches = Array.from(tryViewSrc.matchAll(/\bfetch\s*\(\s*([^,\n)]+)/g))
  .map((m) => m[1].trim())
  .filter((arg) => arg !== '"/api/telemetry/event"' && arg !== "'/api/telemetry/event'");
assert.deepEqual(nonTelemetryFetches, [], `try-studio-view.tsx must not make non-telemetry network/API calls: ${nonTelemetryFetches.join(", ")}`);
assert.ok(!tryViewSrc.includes("dangerouslySetInnerHTML"), "try-studio-view.tsx must not use dangerouslySetInnerHTML");
assert.ok(!/\bSeries\s+\d+\b/i.test(tryViewSrc), "try-studio-view.tsx must not expose 'Series X' labels");
assert.ok(!/from-purple|to-cyan|bg-gradient/i.test(tryViewSrc), "try-studio-view.tsx must have zero forbidden gradients");
for (const tid of [
  "try-upfront-terms",
  "try-load-sample-btn",
  "try-clear-blank-btn",
  "try-input-name",
  "try-live-preview",
  "try-save-export-btn",
]) {
  assert.ok(tryViewSrc.includes(`data-testid="${tid}"`), `Missing data-testid="${tid}" in try-studio-view.tsx`);
}

const docsSrc = read("app/(app)/documents/page.tsx");
assert.ok(docsSrc.includes('sp.get("from") !== "try"'), "documents/page.tsx must handle ?from=try handoff");
assert.ok(docsSrc.includes('sessionStorage.removeItem("farnavi.try.pendingDraft")'), "documents/page.tsx must synchronously clear farnavi.try.pendingDraft");
assert.ok(docsSrc.includes("tryHandoffStartedRef"), "documents/page.tsx must ref-guard ?from=try handoff");
assert.ok(docsSrc.includes('data-testid="documents-empty-sample-btn"'), "documents/page.tsx must render documents-empty-sample-btn");

const modalSrc = read("components/studio/create-resume-modal.tsx");
assert.ok(modalSrc.includes('data-testid="create-modal-sample-btn"'), "create-resume-modal.tsx must render create-modal-sample-btn");

const landingSrc = read("components/marketing/landing-page.tsx");
assert.ok(landingSrc.includes('data-testid="hero-try-editor-link"'), "landing-page.tsx must render hero-try-editor-link");

const sitemapPaths = new Set(sitemap().map((e) => new URL(e.url).pathname));
assert.ok(sitemapPaths.has("/try"), "app/sitemap.ts missing /try");
assert.ok(robots().rules[0].allow.includes("/try"), "app/robots.ts must allow /try");
console.log(`[PASS] 1. Static P2-1 checks passed (/try SSR, plan-policy terms, zero non-telemetry fetch/gradients/Series-X, ?from=try handoff, sample CTAs, sitemap=${sitemapPaths.size} paths, robots.ts)`);

// 2. Live (--live) Playwright & Zero-Cookie Crawler Verification
if (process.argv.includes("--live")) {
  const baseUrl = (process.env.APP_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");

  // 2a. Zero-cookie HTTP 200 & SEO metadata on /try
  const ssrRes = await fetch(`${baseUrl}/try`, {
    redirect: "manual",
    headers: { "User-Agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" },
  });
  assert.equal(ssrRes.status, 200, `GET /try expected 200, got ${ssrRes.status}`);
  const html = await ssrRes.text();
  assert.ok(/<title>[^<]+<\/title>/i.test(html), "/try missing <title>");
  assert.ok(/<link[^>]+rel=["']canonical["'][^>]+href=["'][^"']*\/try["']/i.test(html), "/try missing canonical /try");
  assert.ok(/<meta[^>]+property=["']og:title["'][^>]+content=["'][^"']+["']/i.test(html), "/try missing og:title");
  assert.ok(/<h1[\s>][\s\S]*?<\/h1>/i.test(html), "/try missing <h1>");
  assert.ok(!html.includes("Farnavi Member"), "/try leaked <AppShell> chrome");
  assert.ok(!/\bSeries\s+\d+\b/i.test(html.replace(/<script[\s\S]*?<\/script>/gi, "")), "/try leaked 'Series X'");
  const ldBlocks = Array.from(html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi));
  assert.ok(ldBlocks.length >= 1, "/try missing JSON-LD");
  for (const blk of ldBlocks) {
    const parsed = JSON.parse(blk[1]);
    assert.ok(parsed["@context"] && parsed["@type"]);
  }
  console.log("[PASS] 2a. Zero-cookie GET /try returned HTTP 200 with valid canonical, OG, H1, JSON-LD, zero AppShell/Series-X leak");

  const { chromium } = await import("playwright");
  let browser;
  try {
    browser = await chromium.launch();
  } catch {
    try {
      browser = await chromium.launch({ channel: "chrome" });
    } catch {
      browser = await chromium.launch({ channel: "msedge" });
    }
  }

  const testEmail = `p21_try_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@farnavi.test`;
  const testPassword = "StrongPassword123!";
  const testName = "Avery Quinn (Try Test)";

  try {
    // 2b. Mobile 390x844 horizontal overflow check on /try and /
    const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobPage = await mobCtx.newPage();
    for (const mobPath of ["/try", "/"]) {
      const resp = await mobPage.goto(`${baseUrl}${mobPath}`, { waitUntil: "networkidle" });
      assert.equal(resp?.status(), 200, `Mobile GET ${mobPath} failed`);
      const overflow = await mobPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 1, `Mobile 390x844 horizontal overflow on ${mobPath}: ${overflow}px`);
      console.log(`[PASS] 2b. Mobile 390x844 ${mobPath} verified: overflow=${overflow}px`);
    }
    await mobCtx.close();

    // 2c. Desktop unauthenticated /try editing + zero mutating API calls + signup handoff + corrupt storage resilience
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();
    const pageErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const mutatingCalls = [];
    const mutatingListener = (req) => {
      if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method())) return;
      const url = req.url();
      let pathname = "";
      try {
        pathname = new URL(url).pathname;
      } catch {
        return;
      }
      if (pathname.startsWith("/api/") && pathname !== "/api/telemetry/event") {
        mutatingCalls.push(`${req.method()} ${url}`);
      }
    };
    page.on("request", mutatingListener);

    const tryResp = await page.goto(`${baseUrl}/try`, { waitUntil: "networkidle" });
    assert.equal(tryResp?.status(), 200);
    await page.locator('[data-testid="try-upfront-terms"]').waitFor({ state: "visible" });

    // Start Blank -> Load Sample Data toggle
    await page.locator('[data-testid="try-clear-blank-btn"]').click();
    assert.equal(await page.locator('[data-testid="try-input-name"]').inputValue(), "");
    await page.locator('[data-testid="try-load-sample-btn"]').click();
    const sampleNameVal = await page.locator('[data-testid="try-input-name"]').inputValue();
    assert.ok(sampleNameVal.trim().length > 0, "Load Sample Data did not populate name input");

    // Edit name and switch templates -> verify live preview sync
    await page.locator('[data-testid="try-input-name"]').fill(testName);
    await page.waitForTimeout(150);
    const previewText = (await page.locator('[data-testid="try-live-preview"]').textContent()) || "";
    assert.ok(
      previewText.toLowerCase().includes(testName.toLowerCase()),
      `Live preview did not update with "${testName}". Got snippet: ${previewText.slice(0, 160)}`
    );
    await page.locator('[data-testid="try-tpl-12"]').click();
    await page.waitForTimeout(100);
    const previewText12 = (await page.locator('[data-testid="try-live-preview"]').textContent()) || "";
    assert.ok(previewText12.toLowerCase().includes(testName.toLowerCase()), "Switching to Single Column lost edited name");

    assert.deepEqual(mutatingCalls, [], `Unauthenticated /try fired mutating API calls: ${mutatingCalls.join(", ")}`);
    console.log("[PASS] 2c. Unauthenticated /try editing verified: upfront terms visible, Blank/Sample toggle works, live preview synced, 0 non-telemetry mutating /api/ calls");

    // Stop counting mutating calls before deliberate signup
    page.off("request", mutatingListener);

    // 2d. Save & Export Free PDF -> /login?next=%2Fdocuments%3Ffrom%3Dtry -> register -> /editor/[id]
    await page.locator('[data-testid="try-save-export-btn"]').click();
    await page.waitForURL((u) => u.pathname === "/login", { timeout: 15_000 });
    const loginUrl = new URL(page.url());
    assert.equal(loginUrl.searchParams.get("next"), "/documents?from=try", `Unexpected next param: ${page.url()}`);

    await page.getByRole("button", { name: "Create Account" }).first().click();
    await page.getByPlaceholder("Sara Mohammadi").fill("Avery Quinn");
    await page.getByPlaceholder("you@example.com").fill(testEmail);
    await page.locator('input[type="password"]').first().fill(testPassword);
    await page.locator('button[type="submit"]').click();

    await page.waitForURL((u) => /^\/editor\/[^/?#]+/.test(u.pathname), { timeout: 25_000 });
    await page.waitForLoadState("networkidle");

    const remainingDraft = await page.evaluate(() => sessionStorage.getItem("farnavi.try.pendingDraft"));
    assert.equal(remainingDraft, null, "sessionStorage farnavi.try.pendingDraft was not cleared after handoff");

    // Verify persisted name verbatim via API & editor DOM
    const docsRes = await ctx.request.get(`${baseUrl}/api/documents`);
    assert.equal(docsRes.status(), 200);
    const docsJson = await docsRes.json();
    const docsList = Array.isArray(docsJson) ? docsJson : (docsJson.documents || docsJson.items || []);
    const createdDoc = docsList.find((d) => (d.content?.name || "") === testName || (d.title || "").includes(testName));
    assert.ok(createdDoc, `Created document did not preserve "${testName}" verbatim. Found: ${JSON.stringify(docsList.map((d) => ({ title: d.title, name: d.content?.name })))}`);
    assert.equal(createdDoc.content?.name, testName, "content.name mismatch");
    assert.equal(docsList.filter((d) => d.type === "resume" && !d.deletedAt).length, 1, "Expected exactly 1 resume created (no duplicate)");

    const editorBody = (await page.evaluate(() => {
      const inputs = Array.from(document.querySelectorAll("input, textarea")).map((el) => el.value || "").join(" ");
      return `${document.body.textContent || ""} ${inputs}`;
    }));
    assert.ok(editorBody.includes(testName), `Editor DOM did not display "${testName}" verbatim`);
    console.log(`[PASS] 2d. Lossless signup handoff verified: /try -> /login?next=/documents?from=try -> ${new URL(page.url()).pathname}, "${testName}" preserved verbatim, sessionStorage cleared (null), 0 duplicates`);

    // 2e. Corrupt sessionStorage resilience on /documents?from=try
    await page.evaluate(() => sessionStorage.setItem("farnavi.try.pendingDraft", "{corrupt-json"));
    const corruptResp = await page.goto(`${baseUrl}/documents?from=try`, { waitUntil: "networkidle" });
    assert.equal(corruptResp?.status(), 200);
    const afterCorrupt = await page.evaluate(() => sessionStorage.getItem("farnavi.try.pendingDraft"));
    assert.equal(afterCorrupt, null, "Corrupt pendingDraft was not cleared");
    assert.deepEqual(pageErrors, [], `Uncaught pageerror during handoff/corrupt-storage test: ${pageErrors.join(" | ")}`);
    console.log("[PASS] 2e. Corrupt sessionStorage resilience verified: cleared cleanly with 0 uncaught pageerrors");

    // 2f. Verify CreateResumeModal 1-click Sample Data button
    const createBtn = page.getByRole("button", { name: /Create new/i }).first();
    await createBtn.waitFor({ state: "visible", timeout: 10_000 });
    await createBtn.click();
    await page.locator('[data-testid="create-modal-sample-btn"]').waitFor({ state: "visible", timeout: 10_000 });
    console.log("[PASS] 2f. CreateResumeModal hub displays 1-click Sample Data CTA (create-modal-sample-btn)");

    // Cleanup disposable test user via account deletion API
    await ctx.request.delete(`${baseUrl}/api/account`, {
      data: { password: testPassword, confirm: "DELETE" },
    }).catch(() => {});
    await ctx.close();
  } finally {
    await browser.close();
    // Best-effort Prisma cleanup in case /api/account requires different body
    try {
      const { prisma } = await import("@/lib/server/prisma");
      await prisma.user.deleteMany({ where: { email: testEmail } });
      await prisma.$disconnect();
    } catch {
      // ignore if already removed or prisma unavailable in isolated env
    }
  }
}

console.log("ALL P2-1 TRY-FIRST ONBOARDING VERIFICATION CHECKS PASSED.");
process.exit(0);