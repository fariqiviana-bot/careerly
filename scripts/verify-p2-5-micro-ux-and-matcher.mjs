import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), "utf8");

// 1. Purity check on lib/editor/date-format.ts
const dateFormatSrc = read("lib/editor/date-format.ts");
assert.ok(!/from\s+["']node:/m.test(dateFormatSrc), "date-format.ts must not import node:*");
assert.ok(!/@prisma\/client|lib\/server\/prisma/i.test(dateFormatSrc), "date-format.ts must not import Prisma");
assert.ok(!/from\s+["']react["']/m.test(dateFormatSrc), "date-format.ts must not import React");
assert.ok(!/^\s*["']use client["']/m.test(dateFormatSrc), "date-format.ts must be browser-and-server pure");

// 2. Unit test: formatPeriodString & getReverseChronologicalYears
const {
  DATE_FORMAT_OPTIONS,
  formatPeriodString,
  getReverseChronologicalYears,
  getFontEquivalentHint,
} = await import("../lib/editor/date-format.ts");

assert.equal(DATE_FORMAT_OPTIONS.length, 4, "Expected 4 date format options");
assert.equal(formatPeriodString("Jan 2023 \u2013 Present", "MM/YYYY"), "01/2023 \u2013 Present");
assert.equal(formatPeriodString("Jan 2023 \u2013 Present", "January YYYY"), "January 2023 \u2013 Present");
assert.equal(formatPeriodString("Jan 2023 \u2013 Present", "YYYY"), "2023 \u2013 Present");
assert.equal(formatPeriodString("01/2023 - 11/2025", "Jan YYYY"), "Jan 2023 \u2013 Nov 2025");
assert.equal(formatPeriodString("March 2021 to Aug 2024", "MM/YYYY"), "03/2021 \u2013 08/2024");
assert.equal(formatPeriodString("Expected Jun 2027", "MM/YYYY"), "Expected 06/2027");
assert.equal(formatPeriodString("Summer Internship", "MM/YYYY"), "Summer Internship");
assert.equal(formatPeriodString("Summer 2024", "MM/YYYY"), "Summer 2024");
assert.equal(formatPeriodString("Present", "MM/YYYY"), "Present");
assert.equal(formatPeriodString("2021", "MM/YYYY"), "2021");
assert.equal(formatPeriodString("", "MM/YYYY"), "");
assert.equal(formatPeriodString("Date \u2013 Date", "MM/YYYY"), "Date \u2013 Date");

const nowYear = new Date().getFullYear();
const years = getReverseChronologicalYears();
assert.equal(years[0], nowYear, `Expected years[0] === ${nowYear}, got ${years[0]}`);
assert.equal(years[years.length - 1], 1970, `Expected last year === 1970, got ${years[years.length - 1]}`);
for (let i = 0; i < years.length - 1; i += 1) {
  assert.ok(years[i] > years[i + 1], `Years not strictly descending at index ${i}: ${years[i]} vs ${years[i + 1]}`);
}
assert.ok(years.every((y) => y <= nowYear + 1), "Default years must not exceed currentYear + 1");

console.log(
  `[PASS] 1. Pure lib/editor/date-format.ts verified + Unit Test 1 passed: Jan/MM/January/YYYY, Expected Jun 2027 -> Expected 06/2027, Summer Internship preserved verbatim, years=[${years[0]}..${years[years.length - 1]}] strictly descending`
);

// 3. Font-equivalent hints for all 8 catalog template body fonts
const bodyFonts = ["Rubik", "Open Sans", "Merriweather", "Work Sans", "Inter", "Source Sans 3"];
for (const font of bodyFonts) {
  const hint = getFontEquivalentHint(font);
  assert.ok(hint.toLowerCase().includes("similar to"), `Missing 'similar to' hint for ${font}: "${hint}"`);
}
console.log(`[PASS] 2. Font-equivalent hints verified for all ${bodyFonts.length} unique catalog body fonts`);

// 4. Static scan: zero user-facing Series X labels, zero hardcoded showIcons: true in print/thumb, zero forbidden gradients
const createModalSrc = read("components/studio/create-resume-modal.tsx");
const designerPanelSrc = read("components/studio/designer-panel.tsx");
const contentPanelSrc = read("components/studio/content-editor-panel.tsx");
const designPanelSrc = read("components/editor/design-panel.tsx");
const printSrc = read("app/print/[id]/page.tsx");
const thumbSrc = read("components/render/live-thumb.tsx");
const tailorSrc = read("components/editor/check-tailor-panels.tsx");
const clipperSrc = read("components/studio/job-clipper-drawer.tsx");
const sectionEditorsSrc = read("components/editor/section-editors.tsx");

for (const [name, src, bad] of [
  ["create-resume-modal.tsx", createModalSrc, /Series \$\{seriesId\}|Series \{t\.id\}|Open Series \{selectedSeries\}/],
  ["designer-panel.tsx", designerPanelSrc, /Series 11, 12|Series 22/],
  ["content-editor-panel.tsx", contentPanelSrc, /Series \{sId\}/],
  ["app/print/[id]/page.tsx", printSrc, /showIcons:\s*true/],
  ["components/render/live-thumb.tsx", thumbSrc, /showIcons:\s*true/],
]) {
  assert.ok(!bad.test(src), `Static check failed in ${name}: matched ${bad}`);
}
for (const [name, src] of [
  ["design-panel.tsx", designPanelSrc],
  ["date-format.ts", dateFormatSrc],
  ["job-clipper-drawer.tsx", clipperSrc],
]) {
  assert.ok(!/from-purple|to-cyan|bg-gradient/i.test(src), `Forbidden gradient in ${name}`);
}
for (const [name, src, needle] of [
  ["design-panel.tsx", designPanelSrc, 'data-testid="design-date-format-control"'],
  ["design-panel.tsx", designPanelSrc, 'data-testid="design-font-hint"'],
  ["design-panel.tsx", designPanelSrc, 'data-testid="design-descriptions-switch"'],
  ["design-panel.tsx", designPanelSrc, 'data-testid="design-icons-switch"'],
  ["section-editors.tsx", sectionEditorsSrc, 'data-testid="date-year-select"'],
  ["check-tailor-panels.tsx", tailorSrc, 'data-testid="tailor-sample-jd-btn"'],
  ["check-tailor-panels.tsx", tailorSrc, "Clip open ATS link"],
  ["job-clipper-drawer.tsx", clipperSrc, 'data-testid="job-clipper-sample-btn"'],
]) {
  assert.ok(src.includes(needle), `Missing ${needle} in ${name}`);
}
console.log("[PASS] 3. Static P2-5 checks passed: zero leaked Series X strings, zero hardcoded showIcons: true, zero forbidden gradients, all required testids present");

// 5. Live Playwright checks (--live)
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

  const testEmail = `p25_micro_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@farnavi.test`;
  const testPassword = "StrongPassword123!";

  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();

    const consoleErrors = [];
    const pageErrors = [];
    page.on("console", (msg) => {
      if (msg.type() !== "error") return;
      const txt = msg.text();
      const locUrl = msg.location()?.url || "";
      if (txt.includes("422") && locUrl.includes("/api/jobs/clip")) return;
      consoleErrors.push(txt);
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const waitSaved = async () => {
      await page.waitForFunction(
        () => {
          const el = document.querySelector('[data-testid="save-status-badge"]');
          return Boolean(el && /Saved/i.test(el.textContent || ""));
        },
        null,
        { timeout: 15_000 }
      );
    };

    const openContentRoot = async () => {
      const writeBtn = page.getByRole("button", { name: /Content Editor/i }).first();
      await writeBtn.click();
      await page.waitForFunction(() =>
        Boolean(document.querySelector('[data-mode="content"][data-active="true"]'))
      );
      if ((await page.locator("[data-section-row]").count()) === 0) {
        await writeBtn.click();
      }
      await page.locator("[data-section-row]").first().waitFor({ state: "visible", timeout: 10_000 });
    };

    // 5a. Register disposable user -> create sample resume -> open /editor/[id]
    await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Create Account" }).first().click();
    await page.getByPlaceholder("Sara Mohammadi").fill("Morgan Ellis");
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
    await waitSaved();

    const stage = page.locator(".ed-stage").first();
    await stage.waitFor({ state: "visible", timeout: 15_000 });

    // 5b. Design tab: font hint, Date Format switcher (lossless + reload), Descriptions toggle (lossless), Icons toggle
    await page.getByRole("button", { name: /Designer & Layout/i }).first().click();
    const fontHintEl = page.locator('[data-testid="design-font-hint"]');
    await fontHintEl.waitFor({ state: "visible", timeout: 10_000 });
    const fontHintText = (await fontHintEl.textContent()) || "";
    assert.ok(fontHintText.toLowerCase().includes("similar to"), `Expected 'similar to' in font hint, got "${fontHintText}"`);

    const docId = new URL(page.url()).pathname.split("/").filter(Boolean).pop();
    const initialStageText = (await stage.innerText()) || "";
    const monthRe = /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}\b/;
    let hasMonthInitially = monthRe.test(initialStageText);
    if (!hasMonthInitially && docId) {
      const getRes = await ctx.request.get(`${baseUrl}/api/documents/${docId}`);
      if (getRes.ok()) {
        const body = await getRes.json();
        const nextContent = JSON.parse(JSON.stringify(body?.document?.content || {}));
        if (Array.isArray(nextContent.experience) && nextContent.experience.length > 0) {
          nextContent.experience[0].period = "Jan 2023 \u2013 Present";
          nextContent.experience[0].date = "Jan 2023 \u2013 Present";
        }
        await ctx.request.patch(`${baseUrl}/api/documents/${docId}`, {
          data: { content: nextContent },
        });
        await page.reload({ waitUntil: "networkidle" });
        await stage.waitFor({ state: "visible", timeout: 15_000 });
        await page.waitForFunction(
          () => /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4}\b/.test(
            document.querySelector(".ed-stage")?.innerText || ""
          ),
          null,
          { timeout: 10_000 }
        );
        await waitSaved();
        await page.getByRole("button", { name: /Designer & Layout/i }).first().click();
        hasMonthInitially = monthRe.test((await stage.innerText()) || "");
      }
    }
    assert.equal(hasMonthInitially, true, "Expected at least one month-year date on canvas to verify Date Format switching");

    await page.locator('[data-testid="design-date-format-MM/YYYY"]').click();
    assert.equal(
      await page.locator('[data-testid="design-date-format-MM/YYYY"]').getAttribute("aria-pressed"),
      "true",
      "MM/YYYY button did not activate on click"
    );
    await page.waitForFunction(
      () => /\b\d{2}\/\d{4}\b/.test(document.querySelector(".ed-stage")?.innerText || ""),
      null,
      { timeout: 5_000 }
    );
    await page.waitForTimeout(300);
    await waitSaved();

    await page.reload({ waitUntil: "networkidle" });
    await stage.waitFor({ state: "visible", timeout: 15_000 });
    await page.waitForFunction(
      () => /\b\d{2}\/\d{4}\b/.test(document.querySelector(".ed-stage")?.innerText || ""),
      null,
      { timeout: 10_000 }
    );
    await waitSaved();
    const reloadedStage = (await stage.innerText()) || "";
    assert.match(reloadedStage, /\b\d{2}\/\d{4}\b/, "MM/YYYY format did not persist across reload");
    await page.getByRole("button", { name: /Designer & Layout/i }).first().click();
    assert.equal(
      await page.locator('[data-testid="design-date-format-MM/YYYY"]').getAttribute("aria-pressed"),
      "true",
      "MM/YYYY button did not remain active after reload"
    );

    await page.locator('[data-testid="design-date-format-Jan YYYY"]').click();
    if (hasMonthInitially) {
      await page.waitForFunction(
        () => /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{4}\b/.test(
          document.querySelector(".ed-stage")?.innerText || ""
        ),
        null,
        { timeout: 5_000 }
      );
    }

    // Lossless descriptions toggle
    const sampleBullet = await page.evaluate(() => {
      const items = Array.from(document.querySelectorAll(".ed-stage li"));
      const hit = items.find((el) => (el.textContent || "").trim().length >= 25);
      return hit ? (hit.textContent || "").trim().slice(0, 45) : "";
    });
    assert.ok(sampleBullet.length >= 25, "Expected at least one experience bullet on canvas");

    const descSwitch = page.locator('[data-testid="design-descriptions-switch"]');
    await descSwitch.click();
    assert.equal(await descSwitch.getAttribute("aria-checked"), "false");
    await page.waitForFunction(
      (b) => !(document.querySelector(".ed-stage")?.textContent || "").includes(b),
      sampleBullet,
      { timeout: 5_000 }
    );
    await descSwitch.click();
    assert.equal(await descSwitch.getAttribute("aria-checked"), "true");
    await page.waitForFunction(
      (b) => (document.querySelector(".ed-stage")?.textContent || "").includes(b),
      sampleBullet,
      { timeout: 5_000 }
    );

    // Icons toggle
    const iconsSwitch = page.locator('[data-testid="design-icons-switch"]');
    await iconsSwitch.click();
    assert.equal(await iconsSwitch.getAttribute("aria-checked"), "false");
    await iconsSwitch.click();
    assert.equal(await iconsSwitch.getAttribute("aria-checked"), "true");
    console.log(
      `[PASS] 4a. Design controls verified: fontHint="${fontHintText.trim().replace(/\s+/g, " ")}", dateFormat MM/YYYY persisted & reverted losslessly (hasMonth=${hasMonthInitially}), descriptions & icons toggled cleanly`
    );

    // 5c. Reverse-chronological year selector inside Experience date sheet
    await openContentRoot();
    await page.locator('[data-section-row="experience"] button.ed-ios-row-main').click();
    const roleBtn = page.locator(".ed-ios-view .ed-ios-c").first();
    await roleBtn.waitFor({ state: "visible", timeout: 10_000 });
    await roleBtn.click();
    const datesSheet = page.locator('[data-testid="dates-sheet"]');
    if (!(await datesSheet.isVisible().catch(() => false))) {
      const datesBtn = page.locator(".ed-ios-view button", { hasText: /Dates/i }).first();
      await datesBtn.waitFor({ state: "visible", timeout: 10_000 });
      await datesBtn.click();
      await datesSheet.waitFor({ state: "visible", timeout: 10_000 });
    }
    const yearSelect = page.locator('[data-testid="date-year-select"]');
    await yearSelect.waitFor({ state: "visible", timeout: 10_000 });
    const yearOpts = await yearSelect.evaluate((sel) =>
      Array.from(sel.options).map((o) => Number(o.value))
    );
    assert.equal(yearOpts[0], nowYear, `Expected first year option ${nowYear}, got ${yearOpts[0]}`);
    assert.equal(yearOpts[1], nowYear - 1, `Expected second year option ${nowYear - 1}, got ${yearOpts[1]}`);
    for (let i = 0; i < yearOpts.length - 1; i += 1) {
      assert.ok(yearOpts[i] > yearOpts[i + 1], `Year select not strictly descending at ${i}`);
    }
    console.log(`[PASS] 4b. Reverse-chronological date-year-select verified: [${yearOpts[0]}, ${yearOpts[1]}, ..., ${yearOpts[yearOpts.length - 1]}]`);
    const doneBtn = datesSheet.getByRole("button", { name: /Done/i }).first();
    if (await doneBtn.isVisible().catch(() => false)) {
      await doneBtn.click();
    } else {
      await page.keyboard.press("Escape");
    }
    await datesSheet.waitFor({ state: "hidden", timeout: 5_000 }).catch(() => {});

    // 5d. Negative/Edge-Case Live Test 2: Honest Job Matcher + Blocked LinkedIn URL Fallback
    await page.getByRole("button", { name: /Job Matcher/i }).first().click();
    const sampleJdBtn = page.locator('[data-testid="tailor-sample-jd-btn"]');
    await sampleJdBtn.waitFor({ state: "visible", timeout: 10_000 });
    await sampleJdBtn.click();

    assert.equal(await page.locator('[data-testid="tailor-role-input"]').inputValue(), "Senior Product Designer");
    assert.equal(await page.locator('[data-testid="tailor-company-input"]').inputValue(), "Northstar Labs");
    assert.ok((await page.locator('[data-testid="tailor-jd-textarea"]').inputValue()).length >= 80);

    const fitText = (await page.locator(".ed-tailor-fit").first().textContent()) || "";
    assert.match(fitText, /Fits \d+ of [1-9]\d*/, `Expected live requirement count > 0, got "${fitText}"`);

    await page.getByRole("button", { name: /Clip open ATS link/i }).first().click();
    await page.locator('[data-testid="job-clipper-sample-btn"]').waitFor({ state: "visible", timeout: 10_000 });
    await page.locator('[data-testid="job-clipper-tab-url"]').click();
    await page.getByPlaceholder(/boards\.greenhouse\.io/i).fill("https://www.linkedin.com/jobs/view/123456");
    await page.getByRole("button", { name: /Clip Job Posting/i }).click();
    const fallbackNotice = page.locator('[data-testid="job-clipper-fallback-notice"]');
    await fallbackNotice.waitFor({ state: "visible", timeout: 10_000 });
    await page.locator('[data-testid="job-clipper-sample-btn"]').waitFor({ state: "visible", timeout: 5_000 });
    const errorToastCount = await page.locator('[data-sonner-toast][data-type="error"]').count();
    assert.equal(errorToastCount, 0, "Expected zero error toasts on blocked LinkedIn URL fallback");
    const noticeText = (await fallbackNotice.textContent()) || "";
    console.log(
      `[PASS] 4c. Honest Job Matcher & blocked LinkedIn URL fallback verified: ${fitText.trim()}, fallbackNotice="${noticeText.trim().slice(0, 72)}..."`
    );

    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join(" | ")}`);
    assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join(" | ")}`);
    console.log("[PASS] 4d. Zero console errors and zero uncaught page errors throughout P2-5 live test");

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
      // ignore
    }
  }
}

console.log("ALL P2-5 MICRO-UX & JOB MATCHER CHECKS PASSED.");
process.exit(0);