import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath, pathToFileURL } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), "utf8");

// 1. Static checks
const cleanerSrc = read("lib/jobs/capture-cleaner.ts");
assert.ok(
  !/from\s+["'](?:node:|@prisma|prisma|react|next|@\/lib\/server)/.test(cleanerSrc),
  "lib/jobs/capture-cleaner.ts must be pure (zero node:*/Prisma/React/Next/server imports)"
);
assert.ok(!cleanerSrc.includes("dangerouslySetInnerHTML"), "capture-cleaner.ts must not use dangerouslySetInnerHTML");

const capturePageSrc = read("app/(app)/capture/page.tsx");
assert.ok(!/^\s*["']use client["']/m.test(capturePageSrc), "app/(app)/capture/page.tsx must be a Server Component");
assert.ok(capturePageSrc.includes("getSessionUser"), "capture/page.tsx must check getSessionUser");
assert.ok(capturePageSrc.includes("sanitizeNextRedirect"), "capture/page.tsx must use sanitizeNextRedirect");
assert.ok(capturePageSrc.includes("force-dynamic"), "capture/page.tsx must set force-dynamic");

const viewSrc = read("components/studio/job-capture-view.tsx");
assert.ok(!viewSrc.includes("dangerouslySetInnerHTML"), "job-capture-view.tsx must not use dangerouslySetInnerHTML");
assert.ok(!/\b(from|via|to)-(purple|violet|fuchsia|cyan)-|bg-gradient/i.test(viewSrc), "job-capture-view.tsx must have zero forbidden gradients");
assert.ok(!/href\s*=\s*\{?\s*["'`]javascript:/i.test(viewSrc), "job-capture-view.tsx must not pass javascript: in JSX href (React 19 safety)");
for (const tid of [
  "capture-role-input",
  "capture-company-input",
  "capture-url-input",
  "capture-jd-textarea",
  "capture-save-tracker-btn",
  "capture-tailor-studio-btn",
  "capture-bookmarklet-link",
  "capture-copy-bookmarklet-btn",
  "capture-duplicate-notice",
]) {
  assert.ok(viewSrc.includes(`data-testid="${tid}"`), `Missing data-testid="${tid}" in job-capture-view.tsx`);
}

const trackerSrc = read("app/(app)/tracker/page.tsx");
assert.ok(trackerSrc.includes('data-testid="tracker-quick-capture-btn"'), "tracker/page.tsx missing tracker-quick-capture-btn");
assert.ok(trackerSrc.includes('data-testid="tracker-tailor-btn"'), "tracker/page.tsx missing tracker-tailor-btn");
assert.ok(trackerSrc.includes('<JobClipperDrawer defaultTab="url"'), "tracker/page.tsx must preserve JobClipperDrawer defaultTab=url");

const editorSrc = read("app/(app)/editor/[id]/page.tsx");
assert.ok(editorSrc.includes("CAPTURE_TAILOR_HANDOFF_KEY"), "editor/[id]/page.tsx must consume CAPTURE_TAILOR_HANDOFF_KEY");
assert.ok(editorSrc.includes("externalTargetVersion"), "editor/[id]/page.tsx must pass externalTargetVersion to TailorPanel");

const tailorSrc = read("components/editor/check-tailor-panels.tsx");
assert.ok(tailorSrc.includes("externalTargetVersion"), "check-tailor-panels.tsx must accept externalTargetVersion");

console.log("[PASS] 1. Static M1-1 checks passed (pure cleaner, Server Component auth redirect, zero XSS/gradients, React 19 bookmarklet ref, all testids, tracker/editor handoff wired)");

// 2. Unit Test 1: XSS, Malicious URLs, Boilerplate Cleaning, Truncation, Meta Inference & Bookmarklet
const {
  normalizeCapturedUrl,
  canonicalCapturedUrlKey,
  cleanCapturedJobText,
  extractQuickJobMeta,
  buildJobCaptureBookmarklet,
  parseCaptureTailorHandoff,
  CAPTURE_TAILOR_HANDOFF_KEY,
} = await import(pathToFileURL(path.join(rootDir, "lib/jobs/capture-cleaner.ts")).href);

assert.equal(CAPTURE_TAILOR_HANDOFF_KEY, "farnavi:capture-tailor-handoff");
assert.equal(normalizeCapturedUrl("javascript:alert(1)"), null);
assert.equal(normalizeCapturedUrl("JAVASCRIPT:alert(1)"), null);
assert.equal(normalizeCapturedUrl("data:text/html,<script>alert(1)</script>"), null);
assert.equal(normalizeCapturedUrl("vbscript:msgbox(1)"), null);
assert.equal(normalizeCapturedUrl("file:///etc/passwd"), null);
assert.equal(normalizeCapturedUrl("not-a-valid-url"), null);
assert.equal(
  normalizeCapturedUrl("https://boards.greenhouse.io/acme/jobs/123"),
  "https://boards.greenhouse.io/acme/jobs/123"
);
assert.equal(
  canonicalCapturedUrlKey("https://www.linkedin.com/jobs/view/777888/#top"),
  canonicalCapturedUrlKey("https://www.linkedin.com/jobs/view/777888")
);

const cleaned = cleanCapturedJobText("<script>alert(1)</script><b>Senior Engineer</b>\nAccept all cookies\nSign in to save\nReport this job\nEasy Apply\nBuild APIs");
assert.ok(!cleaned.includes("<script"), "cleanCapturedJobText leaked <script");
assert.ok(!cleaned.includes("alert(1)"), "cleanCapturedJobText leaked script body");
assert.ok(!cleaned.includes("<b>"), "cleanCapturedJobText leaked HTML tags");
assert.ok(!/accept all cookies/i.test(cleaned), "cleanCapturedJobText leaked cookie boilerplate");
assert.ok(!/sign in to save/i.test(cleaned), "cleanCapturedJobText leaked sign-in boilerplate");
assert.ok(!/report this job/i.test(cleaned), "cleanCapturedJobText leaked report boilerplate");
assert.ok(!/easy apply/i.test(cleaned), "cleanCapturedJobText leaked easy-apply boilerplate");
assert.ok(cleaned.includes("Senior Engineer"), "cleanCapturedJobText dropped role text");
assert.ok(cleaned.includes("Build APIs"), "cleanCapturedJobText dropped body text");

const unclosed = cleanCapturedJobText("Hello<script>window.__xss=1");
assert.ok(!unclosed.includes("__xss") && !unclosed.includes("<script"), "Unclosed <script> tag must be stripped");

const huge = cleanCapturedJobText("x".repeat(25_000));
assert.equal(huge.length, 12_000, `Expected 12000-char cap, got ${huge.length}`);

const m1 = extractQuickJobMeta({
  title: "Senior Product Designer - Northstar Labs | LinkedIn",
  url: "https://www.linkedin.com/jobs/view/999",
  text: "Own design systems.",
});
assert.equal(m1.title, "Senior Product Designer");
assert.equal(m1.company, "Northstar Labs");
assert.equal(m1.url, "https://www.linkedin.com/jobs/view/999");

const m2 = extractQuickJobMeta({ title: "Backend Engineer at Acme Corp — Greenhouse", text: "Location: Austin, TX\nBuild Go services." });
assert.equal(m2.title, "Backend Engineer");
assert.equal(m2.company, "Acme Corp");
assert.equal(m2.location, "Austin, TX");

const m3 = extractQuickJobMeta({ title: "Staff Engineer | Stripe" });
assert.equal(m3.title, "Staff Engineer");
assert.equal(m3.company, "Stripe");

const bm = buildJobCaptureBookmarklet("https://www.farnavi.com");
assert.ok(bm.startsWith("javascript:"), "Bookmarklet must start with javascript:");
assert.ok(bm.includes("https://www.farnavi.com/capture"), "Bookmarklet must target https://www.farnavi.com/capture");
const bmFallback = buildJobCaptureBookmarklet("javascript:alert(1)");
assert.ok(bmFallback.includes("https://www.farnavi.com/capture"), "Invalid origin must fall back to https://www.farnavi.com");

assert.equal(parseCaptureTailorHandoff("{corrupt json"), null);
assert.equal(parseCaptureTailorHandoff(null), null);
assert.equal(parseCaptureTailorHandoff("[]"), null);

const sampleHtml = "<p>Build APIs &amp; systems.</p>\nAccept all cookies\n".repeat(80);
const timings = [];
for (let i = 0; i < 50; i++) {
  const t0 = performance.now();
  extractQuickJobMeta({ title: "Senior Engineer - Acme | LinkedIn", url: "https://example.com/jobs/1", text: sampleHtml });
  timings.push(performance.now() - t0);
}
timings.sort((a, b) => a - b);
const medianMs = timings[25];
assert.ok(medianMs < 5, `extractQuickJobMeta median ${medianMs.toFixed(3)}ms exceeded 5ms`);

console.log(
  `[PASS] 2. Unit Test 1 passed (malicious URLs blocked, script/boilerplate stripped, 25k->12k capped, 3 title patterns inferred, bookmarklet built, corrupt JSON->null, median=${medianMs.toFixed(3)}ms)`
);

// 3. Live (--live) Playwright Checks
if (process.argv.includes("--live")) {
  const baseUrl = (process.env.APP_URL || "http://127.0.0.1:3029").replace(/\/+$/, "");

  // 3a. Unauthenticated redirect preserves /capture?... in /login?next=...
  const probePath = "/capture?url=" + encodeURIComponent("https://www.linkedin.com/jobs/view/123") + "&title=Staff+Engineer";
  const unauthRes = await fetch(`${baseUrl}${probePath}`, { redirect: "manual" });
  assert.ok([302, 303, 307, 308].includes(unauthRes.status), `Expected redirect on unauth /capture, got ${unauthRes.status}`);
  const loc = unauthRes.headers.get("location") || "";
  const locUrl = new URL(loc, baseUrl);
  assert.equal(locUrl.pathname, "/login", `Expected redirect to /login, got ${loc}`);
  const nextParam = locUrl.searchParams.get("next") || "";
  assert.ok(nextParam.startsWith("/capture?") && nextParam.includes("linkedin.com"), `next param lost /capture payload: ${nextParam}`);
  console.log(`[PASS] 3a. Unauthenticated /capture redirected (${unauthRes.status}) to /login preserving next=${nextParam}`);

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

  const email = `m11_capture_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@farnavi.test`;
  const password = "StrongPassword123!";
  let ctx;

  try {
    ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const reg = await ctx.request.post(`${baseUrl}/api/auth/register`, {
      data: { name: "Capture Probe", email, password },
    });
    assert.equal(reg.status(), 201, `Register failed: ${reg.status()}`);

    const page = await ctx.newPage();
    const pageErrors = [];
    const consoleErrors = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    // 3b. Malicious query params + XSS check + bookmarklet href
    const xssUrl =
      `${baseUrl}/capture?url=` +
      encodeURIComponent("javascript:alert(1)") +
      "&title=" +
      encodeURIComponent("Lead Eng - Acme | LinkedIn") +
      "&text=" +
      encodeURIComponent("<script>window.__xss=1</script>Build reliable distributed systems in TypeScript");
    const xssResp = await page.goto(xssUrl, { waitUntil: "networkidle" });
    assert.equal(xssResp?.status(), 200);
    await page.getByTestId("capture-role-input").waitFor({ state: "visible" });

    const xssFlag = await page.evaluate(() => window.__xss);
    assert.equal(xssFlag, undefined, "XSS payload executed!");
    assert.equal(await page.getByTestId("capture-url-input").inputValue(), "", "Malicious javascript: URL must be rejected");
    assert.equal(await page.getByTestId("capture-role-input").inputValue(), "Lead Eng");
    assert.equal(await page.getByTestId("capture-company-input").inputValue(), "Acme");
    const jdVal = await page.getByTestId("capture-jd-textarea").inputValue();
    assert.ok(!jdVal.includes("<script") && jdVal.includes("Build reliable distributed systems in TypeScript"), `Unexpected JD: ${jdVal}`);
    const bmHref = await page.getByTestId("capture-bookmarklet-link").getAttribute("href");
    assert.ok(bmHref && bmHref.startsWith("javascript:") && bmHref.includes("/capture"), `Invalid bookmarklet href: ${bmHref}`);
    console.log("[PASS] 3b. Malicious query params neutralized (window.__xss=undefined, url='', title='Lead Eng', company='Acme', script stripped, bookmarklet href verified)");

    // 3c. Mobile 390x844 overflow check on /capture
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(150);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `Mobile 390x844 horizontal overflow on /capture: ${overflow}px`);
    await page.setViewportSize({ width: 1280, height: 900 });
    console.log(`[PASS] 3c. Mobile 390x844 /capture verified: overflow=${overflow}px`);

    // 3d. E2E Capture -> Tracker -> Duplicate guard -> Studio Job Matcher (including 0-resume handoff)
    const jobUrl = "https://www.linkedin.com/jobs/view/777888";
    const capUrl =
      `${baseUrl}/capture?url=` +
      encodeURIComponent(jobUrl) +
      "&title=" +
      encodeURIComponent("Senior Product Designer - Northstar Labs | LinkedIn") +
      "&text=" +
      encodeURIComponent("Own design systems and TypeScript tokens");
    await page.goto(capUrl, { waitUntil: "networkidle" });
    await page.getByTestId("capture-save-tracker-btn").click();
    await page.getByTestId("capture-saved-notice").waitFor({ state: "visible", timeout: 10_000 });

    const list1 = await (await ctx.request.get(`${baseUrl}/api/tracker`)).json();
    const count1 = (list1.items || []).filter((it) => it.url === jobUrl).length;
    assert.equal(count1, 1, `Expected 1 saved tracker item, got ${count1}`);

    // Click again -> duplicate notice, no duplicate row
    await page.getByTestId("capture-save-tracker-btn").click();
    await page.getByTestId("capture-duplicate-notice").waitFor({ state: "visible", timeout: 10_000 });
    const list2 = await (await ctx.request.get(`${baseUrl}/api/tracker`)).json();
    const count2 = (list2.items || []).filter((it) => it.url === jobUrl).length;
    assert.equal(count2, 1, `Duplicate tracker item created! count=${count2}`);
    console.log("[PASS] 3d. Tracker save + duplicate URL guard verified (count stayed 1, capture-duplicate-notice visible)");

    // Click Save & Tailor in Studio -> /editor/[id] Tailor tab with pre-loaded role, company & JD
    await page.getByTestId("capture-tailor-studio-btn").click();
    await page.waitForURL((u) => /^\/editor\/[^/?#]+/.test(u.pathname), { timeout: 20_000 });
    await page.getByTestId("tailor-new-job-btn").waitFor({ state: "visible", timeout: 15_000 });
    const editorPath = new URL(page.url()).pathname;

    await page.waitForFunction(
      () => {
        const t = document.body.innerText || "";
        return t.includes("Senior Product Designer") && t.includes("Northstar Labs");
      },
      { timeout: 10_000 }
    );

    const jdBox = page.getByTestId("tailor-jd-textarea");
    if (!(await jdBox.isVisible().catch(() => false))) {
      await page.getByTestId("tailor-new-job-btn").click();
      await jdBox.waitFor({ state: "visible", timeout: 5_000 });
    }
    const preloadedJd = await jdBox.inputValue();
    assert.ok(preloadedJd.includes("Own design systems and TypeScript tokens"), `Tailor JD not preloaded: ${preloadedJd}`);

    const storedAfter = await page.evaluate((k) => window.sessionStorage.getItem(k), CAPTURE_TAILOR_HANDOFF_KEY);
    assert.equal(storedAfter, null, `sessionStorage handoff not cleared: ${storedAfter}`);
    console.log(`[PASS] 3e. Studio handoff verified (${editorPath}, Tailor tab active, role/company/JD pre-loaded, sessionStorage=null)`);

    // 3f. Corrupt sessionStorage handoff resilience
    await page.evaluate((k) => window.sessionStorage.setItem(k, "{corrupt-json!!!"), CAPTURE_TAILOR_HANDOFF_KEY);
    await page.goto(`${baseUrl}${editorPath}?tab=tailor&from=capture`, { waitUntil: "networkidle" });
    await page.getByTestId("tailor-new-job-btn").waitFor({ state: "visible", timeout: 15_000 });
    const storedAfterCorrupt = await page.evaluate((k) => window.sessionStorage.getItem(k), CAPTURE_TAILOR_HANDOFF_KEY);
    assert.equal(storedAfterCorrupt, null, "Corrupt sessionStorage handoff must be cleared");
    console.log("[PASS] 3f. Corrupt sessionStorage handoff cleared cleanly with 0 crashes");

    // 3g. /tracker buttons check
    await page.goto(`${baseUrl}/tracker`, { waitUntil: "networkidle" });
    await page.getByTestId("tracker-quick-capture-btn").waitFor({ state: "visible", timeout: 10_000 });
    await page.getByTestId("tracker-tailor-btn").first().waitFor({ state: "visible", timeout: 10_000 });
    console.log("[PASS] 3g. /tracker exposes tracker-quick-capture-btn and tracker-tailor-btn");

    assert.deepEqual(pageErrors, [], `Uncaught pageerrors: ${pageErrors.join(" | ")}`);
    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join(" | ")}`);
    console.log("[PASS] 3h. Zero uncaught pageerrors and zero console errors across entire M1-1 flow");
  } finally {
    if (ctx) {
      await ctx.request
        .delete(`${baseUrl}/api/account`, { data: { password, confirm: "DELETE" } })
        .catch(() => {});
      await ctx.close().catch(() => {});
    }
    if (browser) await browser.close().catch(() => {});
  }
}

console.log("ALL M1-1 JOB CAPTURE HELPER CHECKS PASSED.");
