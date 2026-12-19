import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), "utf8");
const walk = (dir, out = []) => {
  const fullDir = path.join(rootDir, dir);
  if (!fs.existsSync(fullDir)) return out;
  for (const ent of fs.readdirSync(fullDir, { withFileTypes: true })) {
    const rel = path.join(dir, ent.name).replace(/\\/g, "/");
    if (ent.isDirectory()) walk(rel, out);
    else if (/\.(ts|tsx)$/.test(ent.name)) out.push(rel);
  }
  return out;
};

// 1. Single source of truth: FREE_BASIC_VERSION_RESTORE_LIMIT === 3
const policy = await import("../lib/billing/plan-policy.ts");
const featuresSrc = read("lib/billing/features.ts");
assert.equal(policy.FREE_BASIC_VERSION_RESTORE_LIMIT, 3, "FREE_BASIC_VERSION_RESTORE_LIMIT must be 3");
const vhLine = featuresSrc.split(/\r?\n/).find((l) => /^\s*versionHistory:/.test(l)) || "";
assert.ok(
  vhLine.includes("reason:") && vhLine.includes("${FREE_BASIC_VERSION_RESTORE_LIMIT}"),
  `Expected FEATURES.versionHistory.reason to interpolate FREE_BASIC_VERSION_RESTORE_LIMIT, got: "${vhLine.trim()}"`
);
for (const rel of [
  "lib/billing/features.ts",
  "app/api/documents/[id]/versions/[versionId]/restore/route.ts",
  "app/(app)/editor/[id]/page.tsx",
  "components/marketing/pricing-view.tsx",
]) {
  assert.ok(
    read(rel).includes("FREE_BASIC_VERSION_RESTORE_LIMIT"),
    `Expected ${rel} to reference FREE_BASIC_VERSION_RESTORE_LIMIT`
  );
}
console.log(
  `[PASS] 1. Single-source FREE_BASIC_VERSION_RESTORE_LIMIT=${policy.FREE_BASIC_VERSION_RESTORE_LIMIT} verified across plan-policy, features, restore route, editor modal, and pricing-view`
);

// 2. pluralize unit tests
const { pluralize } = await import("../lib/utils.ts");
assert.equal(pluralize(0, "issue"), "0 issues");
assert.equal(pluralize(1, "word"), "1 word");
assert.equal(pluralize(2, "item"), "2 items");
assert.equal(pluralize(1, "section"), "1 section");
assert.equal(pluralize(1, "entry", "entries"), "1 entry");
assert.equal(pluralize(3, "entry", "entries"), "3 entries");
console.log("[PASS] 2. pluralize unit tests passed: 0 issues, 1 word, 2 items, 1 section, 1 entry, 3 entries");

// 3. Static scan across app/ and components/: gradients, leaked icon slugs, hardcoded plurals in patched files
const allUi = [...walk("app"), ...walk("components")];
const gradHits = [];
const slugHits = [];
for (const rel of allUi) {
  const lines = read(rel).split(/\r?\n/);
  lines.forEach((l, i) => {
    if (/\b(from|via|to)-(purple|violet|fuchsia|cyan)\b/.test(l)) {
      gradHits.push(`${rel}:${i + 1}`);
    }
    if (/\b04-eye\b/.test(l) && !/^\s*(\/\/|\*|\/\*)/.test(l)) {
      slugHits.push(`${rel}:${i + 1}`);
    }
  });
}
assert.deepEqual(gradHits, [], `Forbidden purple/cyan gradients found: ${gradHits.join(", ")}`);
assert.deepEqual(slugHits, [], `Leaked 04-eye icon slug found: ${slugHits.join(", ")}`);

for (const [rel, bad] of [
  ["components/editor/section-editors.tsx", /wordsCount\}\s+words|techSkills\.length\}\s+items/],
  ["components/editor/write-panel.tsx", /visibleCoreRows\.length\}\s+sections|defaultSections\.length\}\s+sections/],
  ["components/studio/analyzer-tailor-panel.tsx", /pending\.length\}\s+changes|warningCount\}\s+warnings|wordCount\}\s+words/],
  ["components/studio/ats-plain-view.tsx", /wordCount\}\s+words|estimatedPages\}\s+page\(s\)/],
  ["components/studio/import-resume-modal.tsx", /experienceCount\}\s+roles|bulletCount\}\s+bullets|role\(s\)|item\(s\)|skill\(s\)/],
  ["app/(app)/editor/[id]/page.tsx", /experience\.length\}\s+roles|skills\.length\}\s+skills/],
]) {
  assert.ok(!bad.test(read(rel)), `Hardcoded plural pattern still present in ${rel}: ${bad}`);
}
assert.ok(read("components/render/series-22.tsx").includes("showIcons = true"), "series-22.tsx missing showIcons wiring");
console.log(
  `[PASS] 3. Static P2-6 scan passed across ${allUi.length} files: 0 purple/cyan gradients, 0 leaked 04-eye slugs, 0 hardcoded plural regressions, series-22 showIcons wired`
);

// 4. Live Playwright & API Checks (--live)
if (process.argv.includes("--live")) {
  const baseUrl = (process.env.APP_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
  const { chromium } = await import("playwright");

  let browser;
  for (const opts of [{}, { channel: "chrome" }, { channel: "msedge" }]) {
    try {
      browser = await chromium.launch(opts);
      break;
    } catch {
      // try next channel
    }
  }
  assert.ok(browser, "No Chromium/Chrome/Edge executable available");

  const ts = Date.now();
  const emailA = `p26_usera_${ts}@farnavi.test`;
  const emailB = `p26_userb_${ts}@farnavi.test`;
  const password = "StrongPassword123!";
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  try {
    // 4a. Negative/Edge-Case Live Test 1: Free Basic Version History Boundary + IDOR Safety
    const ctxA = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const ctxB = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    const regA = await ctxA.request.post(`${baseUrl}/api/auth/register`, {
      data: { name: "Alex Free", email: emailA, password },
    });
    assert.equal(regA.status(), 201, `User A register failed: ${regA.status()}`);

    const regB = await ctxB.request.post(`${baseUrl}/api/auth/register`, {
      data: { name: "Jordan Other", email: emailB, password },
    });
    assert.equal(regB.status(), 201, `User B register failed: ${regB.status()}`);

    const createRes = await ctxA.request.post(`${baseUrl}/api/documents`, {
      data: {
        id: `p26-doc-${ts}`,
        title: "P2-6 Version Test",
        seriesId: "11",
        content: { name: "Alex Free", role: "Product Designer" },
      },
    });
    assert.equal(createRes.status(), 201, `Create doc failed: ${createRes.status()}`);
    const docId = (await createRes.json()).document.id;

    const makeSnap = async (label) => {
      const r = await ctxA.request.post(`${baseUrl}/api/documents/${docId}/versions`, {
        data: { label },
      });
      assert.equal(r.status(), 201, `Create snapshot ${label} failed: ${r.status()}`);
      return (await r.json()).version.id;
    };

    const v1 = await makeSnap("v1");
    await sleep(20);
    await makeSnap("v2");
    await sleep(20);
    const v3 = await makeSnap("v3");
    await sleep(20);
    const v4 = await makeSnap("v4");

    // Exact rank-4 boundary -> 403 PAYWALL_FEATURE_LOCKED
    const rV1 = await ctxA.request.post(`${baseUrl}/api/documents/${docId}/versions/${v1}/restore`);
    assert.equal(rV1.status(), 403, `Expected 403 for rank-4 v1 restore, got ${rV1.status()}`);
    const rV1Body = await rV1.json();
    assert.equal(rV1Body.code, "PAYWALL_FEATURE_LOCKED", `Unexpected error code for v1: ${JSON.stringify(rV1Body)}`);

    // Exact rank-3 inclusive boundary -> 200 (proves Auto-Backup is created after top-3 check)
    const rV3 = await ctxA.request.post(`${baseUrl}/api/documents/${docId}/versions/${v3}/restore`);
    assert.equal(rV3.status(), 200, `Expected 200 for rank-3 v3 restore, got ${rV3.status()}`);

    // Recent v4 (now rank 2 after auto-backup) -> 200
    const rV4 = await ctxA.request.post(`${baseUrl}/api/documents/${docId}/versions/${v4}/restore`);
    assert.equal(rV4.status(), 200, `Expected 200 for recent v4 restore, got ${rV4.status()}`);

    // IDOR: User B attempting to restore User A's v4 -> 404
    const rIdor = await ctxB.request.post(`${baseUrl}/api/documents/${docId}/versions/${v4}/restore`);
    assert.equal(rIdor.status(), 404, `Expected 404 IDOR block for User B, got ${rIdor.status()}`);

    console.log(
      `[PASS] 4a. Live Test 1 (Free Basic Version History + IDOR): v1(rank4)=403 (${rV1Body.code}), v3(rank3)=200, v4(rank2)=200, UserB_IDOR=404`
    );

    // 4b. Negative/Edge-Case Live Test 2: Multi-Viewport Zero-Overflow & Zero-Defect DOM Audit
    const page = await ctxA.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const viewports = [
      { width: 1280, height: 800 },
      { width: 1024, height: 768 },
      { width: 390, height: 844 },
    ];
    const routes = ["/", "/try", "/pricing", "/ats-xray", "/dashboard", `/editor/${docId}`];
    const defects = [];

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      for (const route of routes) {
        await page.goto(`${baseUrl}${route}`, { waitUntil: "networkidle", timeout: 30_000 });
        await page.waitForTimeout(300);
        const audit = await page.evaluate(() => {
          const sw = document.documentElement.scrollWidth;
          const iw = window.innerWidth;
          const text = document.body?.innerText || "";
          const badTokens = ["04-eye", "TypeError:", "ReferenceError:", "Failed to fetch"].filter((t) =>
            text.includes(t)
          );
          const culprits = [];
          if (sw > iw + 1) {
            for (const el of Array.from(document.querySelectorAll("*"))) {
              const r = el.getBoundingClientRect();
              if (r.width > 0 && r.right > iw + 1) {
                const tid = el.getAttribute("data-testid") || "";
                const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).slice(0, 3).join(".") : "";
                culprits.push(`${el.tagName.toLowerCase()}${tid ? `[${tid}]` : ""}${cls ? `.${cls}` : ""}(r=${Math.round(r.right)},w=${Math.round(r.width)})`);
                if (culprits.length >= 3) break;
              }
            }
          }
          return { sw, iw, badTokens, culprits };
        });
        if (audit.sw > audit.iw + 1) {
          defects.push(`OVERFLOW ${route} @${vp.width}x${vp.height}: scrollWidth=${audit.sw} > innerWidth=${audit.iw} | culprits: ${audit.culprits.join(", ")}`);
        }
        if (audit.badTokens.length > 0) {
          defects.push(`BAD_TEXT ${route} @${vp.width}x${vp.height}: ${audit.badTokens.join(", ")}`);
        }
      }
    }

    assert.deepEqual(defects, [], `Multi-viewport audit defects:\n${defects.join("\n")}`);
    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join(" | ")}`);
    assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join(" | ")}`);
    console.log(
      `[PASS] 4b. Live Test 2 (Multi-Viewport Audit): ${routes.length} routes x ${viewports.length} viewports (${routes.length * viewports.length} checks) passed with 0 overflow, 0 leaked slugs/errors, 0 console/page errors`
    );

    await ctxA.request.delete(`${baseUrl}/api/account`, { data: { password, confirm: "DELETE" } }).catch(() => {});
    await ctxB.request.delete(`${baseUrl}/api/account`, { data: { password, confirm: "DELETE" } }).catch(() => {});
    await ctxA.close();
    await ctxB.close();
  } finally {
    await browser.close();
    try {
      const { prisma } = await import("@/lib/server/prisma");
      await prisma.user.deleteMany({ where: { email: { in: [emailA, emailB] } } });
      await prisma.$disconnect();
    } catch {
      // ignore
    }
  }
}

console.log("ALL P2-6 UI POLISH & FREE VERSION HISTORY CHECKS PASSED.");
process.exit(0);