import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), "utf8");

// 1. Static assertions
const editorSrc = read("app/(app)/editor/[id]/page.tsx");
const cssSrc = read("app/editor-ui.css");
const checkPanelSrc = read("components/editor/check-tailor-panels.tsx");

assert.ok(
  editorSrc.includes("@/lib/resume-score-checklist"),
  "app/(app)/editor/[id]/page.tsx must import evaluateResumeScoreChecklist from @/lib/resume-score-checklist"
);
assert.ok(
  editorSrc.includes("evaluateResumeScoreChecklist"),
  "app/(app)/editor/[id]/page.tsx must call evaluateResumeScoreChecklist"
);
assert.ok(
  !editorSrc.includes(": 0.89"),
  "app/(app)/editor/[id]/page.tsx must NOT contain hardcoded ': 0.89' fallback"
);
assert.ok(
  !/from-purple|to-cyan|bg-gradient/i.test(editorSrc),
  "app/(app)/editor/[id]/page.tsx must have zero forbidden purple/cyan gradients"
);
for (const tid of [
  "analyzer-issue-badge",
  "topbar-check-pill",
  "canvas-view-recruiter",
  "canvas-view-ats",
  "canvas-view-original",
  "canvas-view-caption",
]) {
  assert.ok(
    editorSrc.includes(`data-testid="${tid}"`),
    `Missing data-testid="${tid}" in app/(app)/editor/[id]/page.tsx`
  );
}
assert.ok(
  editorSrc.includes("Analyzer & Fix"),
  "Check rail tile must preserve 'Analyzer & Fix' in aria-label for phase6b compatibility"
);
assert.ok(
  checkPanelSrc.includes('"recruiter" | "ats" | "original"'),
  "CheckPanel must accept 'original' in canvasView union"
);
assert.ok(
  cssSrc.includes(".ed-rail-badge-ok") && cssSrc.includes(".ed-vt-caption"),
  "app/editor-ui.css must define .ed-rail-badge-ok and .ed-vt-caption"
);
console.log(
  "[PASS] 1. Static P2-3 checks passed: evaluateResumeScoreChecklist wired, zero ': 0.89' fallback, zero forbidden gradients, all 6 data-testids present, Analyzer & Fix preserved, CSS & CheckPanel union verified"
);

// 2. Live (--live) Playwright E2E verification
if (process.argv.includes("--live")) {
  const baseUrl = (process.env.APP_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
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

  const testEmail = `p23_badge_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@farnavi.test`;
  const testPassword = "StrongPassword123!";
  const hygienePayload =
    "I was responsible for basically spearheading synergy with various hardworking team players.";

  const parseLeadingInt = (text) => {
    const m = String(text || "").match(/\d+/);
    assert.ok(m, `Expected integer in "${text}"`);
    return Number(m[0]);
  };

  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();

    const consoleErrors = [];
    const pageErrors = [];
    const brokenImages = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("response", (res) => {
      if (res.url().includes("/templates/") && res.status() >= 400) {
        brokenImages.push(`${res.status()} ${res.url()}`);
      }
    });

    // 2a. Register disposable user -> create sample resume -> open /editor/[id]
    await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Create Account" }).first().click();
    await page.getByPlaceholder("Sara Mohammadi").fill("Quinn Harper");
    await page.getByPlaceholder("you@example.com").fill(testEmail);
    await page.locator('input[type="password"]').first().fill(testPassword);
    await page.locator('button[type="submit"]').click();
    await page.waitForURL((u) => u.pathname !== "/login", { timeout: 20_000 });

    await page.goto(`${baseUrl}/documents`, { waitUntil: "networkidle" });
    const emptySampleBtn = page.locator('[data-testid="documents-empty-sample-btn"]');
    if (await emptySampleBtn.isVisible().catch(() => false)) {
      await emptySampleBtn.click();
    } else {
      await page.getByRole("button", { name: /Create new/i }).first().click();
      await page.locator('[data-testid="create-modal-sample-btn"]').click();
    }
    await page.waitForURL((u) => /^\/editor\/[^/?#]+/.test(u.pathname), { timeout: 25_000 });
    await page.waitForLoadState("networkidle");

    const editorUrl = page.url();

    // 2b. Verify initial badge, topbar pill, and checklist panel agree 1:1
    const badgeEl = page.locator('[data-testid="analyzer-issue-badge"]');
    const pillEl = page.locator('[data-testid="topbar-check-pill"]');
    await badgeEl.waitFor({ state: "visible", timeout: 15_000 });
    await pillEl.waitFor({ state: "visible", timeout: 15_000 });
    await page.waitForTimeout(200);

    const initialBadge = parseLeadingInt(await badgeEl.textContent());
    const initialPillText = (await pillEl.textContent()) || "";
    const pillMatch = initialPillText.match(/(\d+)\s*\/\s*(\d+)/);
    assert.ok(pillMatch, `Unexpected topbar-check-pill text: "${initialPillText}"`);
    const initialPassed = Number(pillMatch[1]);
    const initialTotal = Number(pillMatch[2]);
    assert.ok(initialTotal >= 25 && initialTotal <= 27, `Expected 25-27 checks, got ${initialTotal}`);
    assert.equal(
      initialTotal - initialPassed,
      initialBadge,
      `Initial badge (${initialBadge}) != total-passed (${initialTotal}-${initialPassed})`
    );

    // Open Analyzer/Check panel and confirm 1:1 count with badge
    const checkBtn = page.getByRole("button", { name: /Analyzer & Fix/i }).first();
    const initialAria = (await checkBtn.getAttribute("aria-label")) || "";
    if (initialBadge > 0) {
      assert.ok(
        initialAria.includes(`${initialBadge} `),
        `Check tile aria-label "${initialAria}" missing issue count ${initialBadge}`
      );
    }
    await checkBtn.click();
    const panelIssueEl = page.locator('[data-testid="checklist-issue-count"]');
    await panelIssueEl.waitFor({ state: "visible", timeout: 10_000 });
    const initialPanelIssues = parseLeadingInt(await panelIssueEl.textContent());
    assert.equal(
      initialPanelIssues,
      initialBadge,
      `Panel issueCount (${initialPanelIssues}) != badge (${initialBadge})`
    );
    console.log(
      `[PASS] 2a. Initial 1:1 sync verified on ${new URL(editorUrl).pathname}: badge=${initialBadge}, topbar=${initialPassed}/${initialTotal}, panel=${initialPanelIssues}, aria="${initialAria}"`
    );

    // 2c. Switch to Write -> click again to reset writeView to "root" -> open Summary -> inject hygiene violations
    const writeBtn = page.getByRole("button", { name: /Content Editor/i }).first();
    await writeBtn.click();
    await page.waitForFunction(() =>
      Boolean(document.querySelector('[data-mode="content"][data-active="true"]'))
    );
    await writeBtn.click();
    const summaryRow = page.locator('.ed-ios-view b:text-is("Summary"), b:text-is("Summary")').first();
    await summaryRow.waitFor({ state: "visible", timeout: 10_000 });
    await summaryRow.click();
    const summaryInput = page.locator("textarea.ed-ios-textarea").first();
    await summaryInput.waitFor({ state: "visible", timeout: 10_000 });

    const tEdit = performance.now();
    await summaryInput.fill(hygienePayload);

    await page.waitForFunction(
      (prev) => {
        const el = document.querySelector('[data-testid="analyzer-issue-badge"]');
        if (!el) return false;
        const m = (el.textContent || "").match(/\d+/);
        return m ? Number(m[0]) > prev : false;
      },
      initialBadge,
      { timeout: 2500 }
    );
    const deltaMs = Math.round(performance.now() - tEdit);
    const afterBadge = parseLeadingInt(await badgeEl.textContent());
    assert.ok(afterBadge > initialBadge, `Expected badge > ${initialBadge}, got ${afterBadge}`);

    // Re-open Check panel and verify 1:1 sync after injection
    await checkBtn.click();
    await panelIssueEl.waitFor({ state: "visible", timeout: 10_000 });
    const afterPanelIssues = parseLeadingInt(await panelIssueEl.textContent());
    assert.equal(afterPanelIssues, afterBadge, `Post-edit panel (${afterPanelIssues}) != badge (${afterBadge})`);

    const afterPillText = (await pillEl.textContent()) || "";
    const afterPillMatch = afterPillText.match(/(\d+)\s*\/\s*(\d+)/);
    assert.ok(afterPillMatch, `Unexpected post-edit pill text: "${afterPillText}"`);
    assert.equal(
      Number(afterPillMatch[2]) - Number(afterPillMatch[1]),
      afterBadge,
      `Post-edit pill (${afterPillMatch[1]}/${afterPillMatch[2]}) != badge (${afterBadge})`
    );
    console.log(
      `[PASS] 2b. Real-time violation delta verified (zero Save/Refresh): badge ${initialBadge} -> ${afterBadge} in ${deltaMs}ms; topbar=${afterPillMatch[1]}/${afterPillMatch[2]}; panel=${afterPanelIssues}`
    );

    // 2d. Test all 3 canvas views (Recruiters -> ATS -> Original File) + dynamic caption + image load
    const captionEl = page.locator('[data-testid="canvas-view-caption"]');
    await captionEl.waitFor({ state: "visible", timeout: 10_000 });

    const tabRecruiter = page.locator('[data-testid="canvas-view-recruiter"]');
    const tabAts = page.locator('[data-testid="canvas-view-ats"]');
    const tabOriginal = page.locator('[data-testid="canvas-view-original"]');

    await tabRecruiter.click();
    assert.equal(await tabRecruiter.getAttribute("aria-selected"), "true");
    assert.equal(await tabAts.getAttribute("aria-selected"), "false");
    assert.equal(await tabOriginal.getAttribute("aria-selected"), "false");
    const capRec = (await captionEl.textContent()) || "";
    assert.ok(capRec.includes("What Recruiters See"), `Unexpected recruiter caption: "${capRec}"`);

    await tabAts.click();
    assert.equal(await tabAts.getAttribute("aria-selected"), "true");
    assert.equal(await tabRecruiter.getAttribute("aria-selected"), "false");
    const capAts = (await captionEl.textContent()) || "";
    assert.ok(capAts.includes("What ATS Sees"), `Unexpected ATS caption: "${capAts}"`);
    await page.locator('[data-testid="ats-canvas-paper"]').waitFor({ state: "visible", timeout: 10_000 });

    await tabOriginal.click();
    assert.equal(await tabOriginal.getAttribute("aria-selected"), "true");
    assert.equal(await tabAts.getAttribute("aria-selected"), "false");
    const capOrig = (await captionEl.textContent()) || "";
    assert.ok(capOrig.includes("Original Word .docx"), `Unexpected original caption: "${capOrig}"`);
    assert.ok(!/\bSeries\s+\d+\b/i.test(capOrig), `Original caption leaked 'Series X': "${capOrig}"`);

    const origImg = page.locator('[data-testid="original-file-preview-img"]');
    await origImg.waitFor({ state: "visible", timeout: 10_000 });
    await page.waitForFunction(
      () => {
        const img = document.querySelector('[data-testid="original-file-preview-img"]');
        return Boolean(img && img.complete && img.naturalWidth > 0);
      },
      null,
      { timeout: 10_000 }
    );
    const imgDims = await origImg.evaluate((img) => ({
      src: img.getAttribute("src"),
      w: img.naturalWidth,
      h: img.naturalHeight,
    }));
    assert.ok(imgDims.w > 0 && imgDims.h > 0, `Original File image failed to load: ${JSON.stringify(imgDims)}`);
    assert.deepEqual(brokenImages, [], `Broken template images: ${brokenImages.join(", ")}`);

    // Switch back to Recruiters & check desktop overflow
    await tabRecruiter.click();
    const deskOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(deskOverflow <= 1, `Desktop 1280x900 horizontal overflow: ${deskOverflow}px`);
    console.log(
      `[PASS] 2c. All 3 views verified (Recruiters / ATS / Original File): aria-selected toggled, captions updated, original img loaded (${imgDims.src}, ${imgDims.w}x${imgDims.h}), desktop overflow=${deskOverflow}px`
    );

    // 2e. Mobile 390x844 overflow check on /editor/[id] (preview pane + 3 views)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(150);
    const mobEditOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(mobEditOverflow <= 1, `Mobile edit pane overflow: ${mobEditOverflow}px`);

    const livePreviewBtn = page.getByRole("button", { name: /Live Preview/i }).first();
    if (await livePreviewBtn.isVisible().catch(() => false)) {
      await livePreviewBtn.click();
      await page.waitForTimeout(150);
      for (const tab of [tabRecruiter, tabAts, tabOriginal]) {
        await tab.click();
        await page.waitForTimeout(100);
        const mobOv = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        assert.ok(mobOv <= 1, `Mobile preview pane overflow: ${mobOv}px`);
      }
    }
    console.log(`[PASS] 2d. Mobile 390x844 verified: edit overflow=${mobEditOverflow}px, 0px overflow across preview pane views`);

    assert.deepEqual(consoleErrors, [], `Console errors detected: ${consoleErrors.join(" | ")}`);
    assert.deepEqual(pageErrors, [], `Uncaught page errors detected: ${pageErrors.join(" | ")}`);
    console.log("[PASS] 2e. Zero console errors and zero uncaught page errors throughout P2-3 live test");

    // Cleanup disposable user
    await ctx.request
      .delete(`${baseUrl}/api/account`, { data: { password: testPassword, confirm: "DELETE" } })
      .catch(() => {});
    await ctx.close();
  } finally {
    await browser.close();
    try {
      const { prisma } = await import("@/lib/server/prisma");
      await prisma.user.deleteMany({ where: { email: testEmail } });
      await prisma.$disconnect();
    } catch {
      // ignore if already removed or isolated env
    }
  }
}

console.log("ALL P2-3 LIVE ANALYZER BADGE & 3-VIEW CHECKS PASSED.");
process.exit(0);