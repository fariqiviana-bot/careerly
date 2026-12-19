import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), "utf8");

// 1. Static assertions
const marginSrc = read("lib/editor/margin-bounds.ts");
const writePanelSrc = read("components/editor/write-panel.tsx");
const designPanelSrc = read("components/editor/design-panel.tsx");
const editorSrc = read("app/(app)/editor/[id]/page.tsx");

assert.ok(!/from\s+["']node:/m.test(marginSrc), "lib/editor/margin-bounds.ts must not import node:*");
assert.ok(!/@prisma\/client|lib\/server\/prisma/i.test(marginSrc), "lib/editor/margin-bounds.ts must not import Prisma");
assert.ok(!/^\s*["']use client["']/m.test(marginSrc), "lib/editor/margin-bounds.ts must be browser-and-server pure");
assert.ok(!/from-purple|to-cyan|bg-gradient/i.test(marginSrc), "margin-bounds.ts must have zero forbidden gradients");
assert.ok(!/from-purple|to-cyan|bg-gradient/i.test(designPanelSrc), "design-panel.tsx must have zero forbidden gradients");
assert.ok(!/Save Font/i.test(designPanelSrc), "design-panel.tsx must not require a 'Save Font' button");

for (const tid of ["section-move-up-${row.id}", "section-move-down-${row.id}"]) {
  assert.ok(writePanelSrc.includes(tid), `Missing testid "${tid}" in write-panel.tsx`);
}
for (const tid of ["design-margin-dec", "design-margin-value", "design-margin-inc"]) {
  assert.ok(designPanelSrc.includes(`data-testid="${tid}"`), `Missing testid "${tid}" in design-panel.tsx`);
}
for (const tid of ["editor-undo-btn", "editor-redo-btn"]) {
  assert.ok(editorSrc.includes(`data-testid="${tid}"`), `Missing testid "${tid}" in editor page.tsx`);
}
assert.ok(editorSrc.includes('title="Undo"') && editorSrc.includes('title="Redo"'), "Must preserve exact title='Undo'/'Redo' for phase6b");
assert.ok(editorSrc.includes("structuredClone"), "editor page.tsx must use structuredClone for immutable snapshots");
console.log("[PASS] 1. Static P2-4 checks passed: pure margin-bounds, all testids present, title='Undo'/'Redo' preserved, structuredClone wired, zero Save Font / forbidden gradients");

// 2. Unit margin-clamping & round-trip checks
const {
  MIN_MARGIN_MM,
  MAX_MARGIN_MM,
  STEP_MARGIN_MM,
  DEFAULT_MARGIN_MM,
  clampMarginMm,
  mmToInches,
  inchesToMm,
  clampMarginInches,
} = await import("../lib/editor/margin-bounds.ts");

assert.equal(MIN_MARGIN_MM, 10);
assert.equal(MAX_MARGIN_MM, 25);
assert.equal(STEP_MARGIN_MM, 1);
assert.equal(DEFAULT_MARGIN_MM, 12);
assert.equal(clampMarginMm(-5), 10);
assert.equal(clampMarginMm(0), 10);
assert.equal(clampMarginMm(NaN), 12);
assert.equal(clampMarginMm(Infinity), 12);
assert.equal(clampMarginMm(99), 25);
assert.equal(clampMarginMm(15), 15);
assert.equal(inchesToMm(undefined), 12);
assert.equal(inchesToMm(NaN), 12);
for (let mm = 10; mm <= 25; mm++) {
  assert.equal(inchesToMm(mmToInches(mm)), mm, `Round-trip failed for ${mm}mm`);
}
assert.equal(clampMarginInches(-1), mmToInches(10));
assert.equal(clampMarginInches(5), mmToInches(25));
console.log("[PASS] 2. Unit margin-bounds checks passed: -5->10, 0->10, NaN->12, 99->25, 15->15, exact integer round-trip 10..25");

// 3. Live (--live) Playwright gate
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

  const testEmail = `p24_ergo_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@farnavi.test`;
  const testPassword = "StrongPassword123!";

  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    const page = await ctx.newPage();

    const consoleErrors = [];
    const pageErrors = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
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

    const getReorderableIds = async () =>
      page.evaluate(() =>
        Array.from(document.querySelectorAll("[data-section-row]"))
          .map((el) => el.getAttribute("data-section-row") || "")
          .filter((id) => id && id !== "personal")
      );

    await page.goto(`${baseUrl}/login`, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Create Account" }).first().click();
    await page.getByPlaceholder("Sara Mohammadi").fill("Riley Bennett");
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

    await openContentRoot();
    const beforeIds = await getReorderableIds();
    assert.ok(beforeIds.length >= 2, `Expected >=2 reorderable sections, got ${JSON.stringify(beforeIds)}`);
    const [firstId, secondId] = beforeIds;

    await page.locator(`[data-testid="section-move-down-${firstId}"]`).click();
    await page.waitForFunction(
      ([f, s]) => {
        const ids = Array.from(document.querySelectorAll("[data-section-row]"))
          .map((el) => el.getAttribute("data-section-row") || "")
          .filter((id) => id && id !== "personal");
        return ids.indexOf(s) < ids.indexOf(f);
      },
      [firstId, secondId],
      { timeout: 5_000 }
    );
    assert.ok((await page.locator("[data-section-row]").count()) >= 2, "Clicking reorder unexpectedly closed the section list");
    await page.waitForTimeout(300);
    await waitSaved();

    await page.reload({ waitUntil: "networkidle" });
    await openContentRoot();
    const afterReloadIds = await getReorderableIds();
    assert.ok(
      afterReloadIds.indexOf(secondId) < afterReloadIds.indexOf(firstId),
      `Reordered sections did not persist after reload: ${JSON.stringify(afterReloadIds)}`
    );
    console.log(
      `[PASS] 3a. Direct section reorder (no organizer mode) persisted across reload: ${firstId}/${secondId} -> ${afterReloadIds.slice(0, 3).join(", ")}`
    );

    await page.locator('[data-section-row="personal"] button.ed-ios-row-main').click();
    const roleInput = page.getByPlaceholder("e.g. Senior Product Designer, Registered Nurse");
    await roleInput.waitFor({ state: "visible", timeout: 10_000 });

    await roleInput.fill("Lead Systems Architect");
    await page.waitForTimeout(80);
    await roleInput.fill("Principal Platform Director");
    await page.waitForTimeout(80);

    const undoBtn = page.locator('[data-testid="editor-undo-btn"]');
    const redoBtn = page.locator('[data-testid="editor-redo-btn"]');
    assert.equal(await undoBtn.isEnabled(), true, "Undo button should be enabled after edits");

    await undoBtn.click();
    assert.equal(await roleInput.inputValue(), "Lead Systems Architect", "Undo did not revert to previous edit");
    assert.equal(await redoBtn.isEnabled(), true, "Redo button should be enabled after Undo");

    await redoBtn.click();
    assert.equal(await roleInput.inputValue(), "Principal Platform Director", "Redo did not restore edit");
    await page.waitForTimeout(300);
    await waitSaved();

    await page.reload({ waitUntil: "networkidle" });
    const reloadedRole = page.getByPlaceholder("e.g. Senior Product Designer, Registered Nurse");
    if (!(await reloadedRole.isVisible().catch(() => false))) {
      await openContentRoot();
      await page.locator('[data-section-row="personal"] button.ed-ios-row-main').click();
    }
    await reloadedRole.waitFor({ state: "visible", timeout: 10_000 });
    assert.equal(await reloadedRole.inputValue(), "Principal Platform Director", "Restored redo text did not persist across reload");
    console.log("[PASS] 3b. Rapid Undo/Redo verified and persisted across reload");

    await page.getByRole("button", { name: /Designer & Layout/i }).first().click();
    const marginVal = page.locator('[data-testid="design-margin-value"]');
    const decBtn = page.locator('[data-testid="design-margin-dec"]');
    const incBtn = page.locator('[data-testid="design-margin-inc"]');
    await marginVal.waitFor({ state: "visible", timeout: 10_000 });

    const initialMarginText = ((await marginVal.textContent()) || "").trim();
    assert.match(initialMarginText, /^\d+\s*mm$/, `Unexpected margin readout: "${initialMarginText}"`);

    for (let i = 0; i < 20; i++) {
      if (await decBtn.isDisabled()) break;
      await decBtn.click();
    }
    assert.equal(((await marginVal.textContent()) || "").trim(), "10 mm", "Margin did not clamp at 10 mm");
    assert.equal(await decBtn.isDisabled(), true, "design-margin-dec must be disabled at 10 mm");

    for (let i = 0; i < 6; i++) {
      await incBtn.click();
    }
    assert.equal(((await marginVal.textContent()) || "").trim(), "16 mm", "Margin did not increment to 16 mm");
    await page.waitForTimeout(300);
    await waitSaved();

    await page.reload({ waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Designer & Layout/i }).first().click();
    await marginVal.waitFor({ state: "visible", timeout: 10_000 });
    assert.equal(((await marginVal.textContent()) || "").trim(), "16 mm", "16 mm margin did not persist across reload");
    console.log(`[PASS] 3c. Millimeter margin stepper verified: initial=${initialMarginText}, clamped & disabled at 10 mm, persisted 16 mm across reload`);

    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join(" | ")}`);
    assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join(" | ")}`);
    console.log("[PASS] 3d. Zero console errors and zero uncaught page errors throughout P2-4 live test");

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

console.log("ALL P2-4 STUDIO ERGONOMICS CHECKS PASSED.");
process.exit(0);