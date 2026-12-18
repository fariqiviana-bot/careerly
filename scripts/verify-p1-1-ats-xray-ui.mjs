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

// 1. Static route, SEO & security hygiene checks
const pageSrc = read("app/(marketing)/ats-xray/page.tsx");
const viewSrc = read("components/marketing/ats-xray-view.tsx");
const loginSrc = read("app/login/page.tsx");
const docsSrc = read("app/(app)/documents/page.tsx");
const sitemapSrc = read("app/sitemap.ts");
const robotsSrc = read("app/robots.ts");
const navbarSrc = read("components/marketing/navbar.tsx");

assert.ok(pageSrc.includes('canonical: "/ats-xray"'), "ats-xray/page.tsx must export canonical /ats-xray");
assert.ok(pageSrc.includes("openGraph"), "ats-xray/page.tsx must export OpenGraph metadata");
assert.ok(viewSrc.includes("/api/public/ats-xray"), "ats-xray-view.tsx must wire POST /api/public/ats-xray");
assert.ok(viewSrc.includes('data-testid="xray-sample-btn"'), "Missing xray-sample-btn");
assert.ok(viewSrc.includes('data-testid="xray-raw-text"'), "Missing xray-raw-text");
assert.ok(viewSrc.includes('data-testid="xray-fix-in-studio-btn"'), "Missing xray-fix-in-studio-btn");
assert.ok(!viewSrc.includes("dangerouslySetInnerHTML"), "ats-xray-view.tsx must NEVER use dangerouslySetInnerHTML");
assert.ok(!/(from-purple|to-cyan|bg-gradient|blur-)/i.test(viewSrc), "ats-xray-view.tsx must not contain gradients or blurred paywall traps");
assert.ok(sitemapSrc.includes("/ats-xray"), "sitemap.ts must include /ats-xray");
assert.ok(robotsSrc.includes("/ats-xray"), "robots.ts must allow /ats-xray");
assert.ok(navbarSrc.includes('href="/ats-xray"'), "navbar.tsx must expose /ats-xray");
assert.ok(loginSrc.includes("sanitizeNextRedirect"), "login/page.tsx must sanitize ?next= redirects");
assert.ok(docsSrc.includes("farnavi.xray.pendingHandoff"), "documents/page.tsx must consume farnavi.xray.pendingHandoff");
console.log("[PASS] 1. Static /ats-xray page, SEO plumbing, XSS-safe <pre>, zero gradients/blurs, and Studio handoff verified");

// 2. Unit test open-redirect sanitizer
const { sanitizeNextRedirect } = await import("@/lib/safe-redirect");
assert.equal(sanitizeNextRedirect("/documents?from=xray"), "/documents?from=xray");
assert.equal(sanitizeNextRedirect("https://evil.com"), "/dashboard");
assert.equal(sanitizeNextRedirect("http://evil.com/phish"), "/dashboard");
assert.equal(sanitizeNextRedirect("//evil.com"), "/dashboard");
assert.equal(sanitizeNextRedirect("///evil.com"), "/dashboard");
assert.equal(sanitizeNextRedirect("/\\evil.com"), "/dashboard");
assert.equal(sanitizeNextRedirect("javascript:alert(1)"), "/dashboard");
assert.equal(sanitizeNextRedirect("/login?next=/dashboard"), "/dashboard");
console.log("[PASS] 2. sanitizeNextRedirect preserves /documents?from=xray and blocks all external/protocol-relative open redirects");

// 3. Unit test magic-byte rejection for spoofed PDF / DOCX & invalid UTF-8
const { runAtsXrayFromBuffer, XRAY_PARSE_TIMEOUT_MS } = await import("@/lib/server/ats-xray");
assert.ok(XRAY_PARSE_TIMEOUT_MS > 0 && XRAY_PARSE_TIMEOUT_MS <= 15_000, "XRAY_PARSE_TIMEOUT_MS must be bounded");

for (const [fileName, mimeType, buf] of [
  ["evil.pdf", "application/pdf", Buffer.from("<html><script>alert(1)</script></html>", "utf8")],
  [
    "evil.docx",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    Buffer.from("<html><script>alert(1)</script></html>", "utf8"),
  ],
  ["corrupt.txt", "text/plain", Buffer.from([0x00, 0xff, 0xfe, 0x41])],
]) {
  let caught = null;
  try {
    await runAtsXrayFromBuffer({ buffer: buf, fileName, mimeType });
  } catch (err) {
    caught = err;
  }
  assert.equal(caught?.code, "UNSUPPORTED_FILE_TYPE", `Spoofed ${fileName} must reject with UNSUPPORTED_FILE_TYPE`);
}
console.log("[PASS] 3. Magic-byte hardening rejected spoofed evil.pdf, evil.docx, and binary/invalid-UTF8 txt with UNSUPPORTED_FILE_TYPE");

// 4. Optional --live Playwright + HTTP Verification against built server
if (process.argv.includes("--live")) {
  const { chromium } = await import("playwright");
  const baseUrl = process.env.APP_URL || "http://127.0.0.1:3000";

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

  try {
    // 4a. Unauthenticated GET /ats-xray (200) + 390px mobile zero overflow + 1-click sample scan
    const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobPage = await mobCtx.newPage();
    const mobResp = await mobPage.goto(`${baseUrl}/ats-xray`, { waitUntil: "networkidle" });
    assert.equal(mobResp?.status(), 200, "GET /ats-xray must return HTTP 200 without login");
    const mobOverflow = await mobPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(mobOverflow <= 1, `Mobile /ats-xray horizontal overflow detected: ${mobOverflow}px`);
    await mobCtx.close();
    console.log(`[PASS] 4a. Zero-login GET /ats-xray returned HTTP 200 with 390px overflow=${mobOverflow}px`);

    // 4b. Desktop 1-click Sample Resume + XSS escaping proof
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    const page = await ctx.newPage();
    const pageResp = await page.goto(`${baseUrl}/ats-xray`, { waitUntil: "networkidle" });
    assert.equal(pageResp?.status(), 200);

    await page.locator('[data-testid="xray-sample-btn"]').click();
    await page.locator('[data-testid="xray-results"]').waitFor({ state: "visible", timeout: 15_000 });
    const sampleRaw = await page.locator('[data-testid="xray-raw-text"]').innerText();
    assert.ok(sampleRaw.includes("Maya Lindholm"), "Sample scan must populate raw ATS reading-order text");
    const overallScoreText = await page.locator('[data-testid="xray-overall-score"]').innerText();
    assert.ok(Number(overallScoreText) > 0, "Sample scan must render real overall score");
    console.log(`[PASS] 4b. One-Click Sample Resume rendered real ATS X-Ray (score=${overallScoreText}) with zero login`);

    // XSS payload test via UI paste
    const xssPayload = `<script>window.__xss=1</script><img src=x onerror="window.__xss=1">
Alex Rivera
Senior Software Engineer
alex.rivera@example.com | (212) 555-0192 | New York, NY

EXPERIENCE
Software Engineer - Beacon Systems (2021 - Present)
- Built TypeScript and PostgreSQL services handling 40K requests per minute.`;

    await page.locator('[data-testid="xray-tab-paste"]').click();
    await page.locator('[data-testid="xray-text-input"]').fill(xssPayload);
    await page.locator('[data-testid="xray-run-btn"]').click();
    await page.waitForFunction(
      () => {
        const el = document.querySelector('[data-testid="xray-raw-text"]');
        return Boolean(el && el.textContent && el.textContent.includes("<script>window.__xss=1</script>"));
      },
      { timeout: 15_000 }
    );
    const xssGlobal = await page.evaluate(() => window.__xss);
    assert.equal(xssGlobal, undefined, "XSS payload must NEVER execute");
    console.log("[PASS] 4c. XSS payload rendered literally as escaped text in <pre> with window.__xss === undefined");

    // 4d. API abuse checks: spoofed evil.pdf (400), spoofed evil.docx (400), >4MB file (413), IP rate limit (429)
    const spoofPdfRes = await ctx.request.post(`${baseUrl}/api/public/ats-xray`, {
      headers: { "x-forwarded-for": "198.51.100.81" },
      multipart: {
        file: {
          name: "evil.pdf",
          mimeType: "application/pdf",
          buffer: Buffer.from("<html><script>alert(1)</script></html>", "utf8"),
        },
      },
    });
    assert.equal(spoofPdfRes.status(), 400, `Spoofed evil.pdf expected 400, got ${spoofPdfRes.status()}`);

    const spoofDocxRes = await ctx.request.post(`${baseUrl}/api/public/ats-xray`, {
      headers: { "x-forwarded-for": "198.51.100.81" },
      multipart: {
        file: {
          name: "evil.docx",
          mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          buffer: Buffer.from("<html><script>alert(1)</script></html>", "utf8"),
        },
      },
    });
    assert.equal(spoofDocxRes.status(), 400, `Spoofed evil.docx expected 400, got ${spoofDocxRes.status()}`);

    const bigBuf = Buffer.alloc(4 * 1024 * 1024 + 128 * 1024, 0x41);
    const bigRes = await ctx.request.post(`${baseUrl}/api/public/ats-xray`, {
      headers: { "x-forwarded-for": "198.51.100.82" },
      multipart: {
        file: {
          name: "huge.txt",
          mimeType: "text/plain",
          buffer: bigBuf,
        },
      },
    });
    assert.equal(bigRes.status(), 413, `>4MB upload expected 413, got ${bigRes.status()}`);

    let saw429 = false;
    const rlIp = `198.51.100.${100 + (Date.now() % 140)}`;
    for (let i = 0; i < 18; i++) {
      const rlRes = await ctx.request.post(`${baseUrl}/api/public/ats-xray`, {
        headers: { "x-forwarded-for": rlIp },
        data: { text: "Short" },
      });
      if (rlRes.status() === 429) {
        saw429 = true;
        break;
      }
    }
    assert.equal(saw429, true, "Exceeding 15 req/min on /api/public/ats-xray must return HTTP 429");
    console.log("[PASS] 4d. Abuse hardening verified: spoofed PDF/DOCX=400, >4MB=413, rate limit=429");

    // 4e. Seamless Studio Handoff: Sample scan -> Fix in Studio -> /login?next= -> Register -> /editor/[id] + Open-Redirect Guard
    await page.locator('[data-testid="xray-sample-btn"]').click();
    await page.waitForFunction(
      () => {
        const el = document.querySelector('[data-testid="xray-raw-text"]');
        return Boolean(el && el.textContent && el.textContent.includes("Maya Lindholm"));
      },
      { timeout: 15_000 }
    );

    await page.locator('[data-testid="xray-fix-in-studio-btn"]').click();
    await page.waitForURL((u) => u.pathname === "/login" && u.searchParams.get("next") === "/documents?from=xray", { timeout: 15_000 });
    const storedBeforeAuth = await page.evaluate(() => sessionStorage.getItem("farnavi.xray.pendingHandoff"));
    assert.ok(storedBeforeAuth && storedBeforeAuth.includes("Maya Lindholm"), "Pending handoff must be stored in sessionStorage");

    const testEmail = `p11-xray-${Date.now()}@farnavi.test`;
    const testPass = "StrongPassword123!";
    await page.getByRole("button", { name: "Create Account" }).click();
    await page.locator("#login-name").fill("XRay Studio Tester");
    await page.locator("#login-email").fill(testEmail);
    await page.locator("#login-password").fill(testPass);
    await page.locator('button[type="submit"]').click();

    await page.waitForURL("**/editor/*", { timeout: 25_000 });
    const editorUrl = page.url();
    const storedAfterAuth = await page.evaluate(() => sessionStorage.getItem("farnavi.xray.pendingHandoff"));
    assert.equal(storedAfterAuth, null, "Pending handoff must be cleared immediately on consumption");
    console.log(`[PASS] 4e. Seamless Studio handoff carried scan across registration -> ${new URL(editorUrl).pathname} (storage cleared)`);

    // 4f. Live Open-Redirect Guard on /login?next=https://evil.com and /login?next=//evil.com
    for (const maliciousNext of ["https://evil.com", "//evil.com"]) {
      await page.evaluate(async () => {
        await fetch("/api/auth/logout", { method: "POST" });
      });
      await page.goto(`${baseUrl}/login?next=${encodeURIComponent(maliciousNext)}`, { waitUntil: "networkidle" });
      await page.locator("#login-email").fill(testEmail);
      await page.locator("#login-password").fill(testPass);
      await page.locator('button[type="submit"]').click();
      await page.waitForURL("**/dashboard", { timeout: 15_000 });
      assert.equal(new URL(page.url()).origin, new URL(baseUrl).origin, `Open redirect leaked for ${maliciousNext}`);
    }
    console.log("[PASS] 4f. Live open-redirect guard blocked https://evil.com and //evil.com -> fell back to same-origin /dashboard");

    // Clean up test user
    const delStatus = await page.evaluate(async (pw) => {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "DELETE", password: pw }),
      });
      return { status: res.status, text: await res.text().catch(() => "") };
    }, testPass);
    assert.ok(delStatus.status === 200 || delStatus.status === 204, `Account cleanup failed: ${delStatus.status} ${delStatus.text}`);
    await ctx.close();
    console.log("[PASS] 4g. Disposable P1-1 test user cleaned up cleanly");
  } finally {
    await browser.close();
  }
}

console.log("ALL P1-1 PUBLIC ATS X-RAY UI & HARDENING CHECKS PASSED.");
process.exit(0);