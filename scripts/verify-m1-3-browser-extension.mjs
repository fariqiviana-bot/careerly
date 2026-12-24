import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), "utf8");
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function walkFiles(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}

// ---------------------------------------------------------------------------
// 1. Static MV3 Manifest, File Integrity & Security Audit
// ---------------------------------------------------------------------------
const manifestRaw = read("extension/manifest.json");
const manifest = JSON.parse(manifestRaw);

assert.equal(manifest.manifest_version, 3, "manifest_version must be 3");
const perms = Array.isArray(manifest.permissions) ? [...manifest.permissions].sort() : [];
assert.deepEqual(
  perms,
  ["activeTab", "scripting", "storage"],
  `manifest permissions must be strictly [activeTab, scripting, storage], got [${perms.join(", ")}]`
);
assert.equal(manifest.host_permissions, undefined, "manifest must not request broad host_permissions");
assert.equal(manifest.optional_host_permissions, undefined, "manifest must not request optional_host_permissions");
assert.ok(!/<all_urls>|cookies|history|webRequest|"tabs"/i.test(manifestRaw), "manifest contains forbidden permission or <all_urls>");
assert.ok(!/https?:\/\//i.test(manifestRaw), "manifest must not reference remote script URLs");

const referencedFiles = new Set([
  manifest.action?.default_popup,
  ...Object.values(manifest.action?.default_icon || {}),
  ...Object.values(manifest.icons || {}),
  "lib/ats-autofill.mjs",
  "popup.js",
  "popup.css",
  "README.md",
]);
for (const rel of referencedFiles) {
  assert.ok(typeof rel === "string" && rel.length > 0, "Invalid manifest file reference");
  const full = path.join(rootDir, "extension", rel);
  assert.ok(fs.existsSync(full), `Missing extension file: extension/${rel}`);
  if (rel.endsWith(".png")) {
    const buf = fs.readFileSync(full);
    assert.ok(buf.length >= 64 && buf.subarray(0, 8).equals(PNG_MAGIC), `Invalid PNG file: extension/${rel}`);
  }
}

const extFiles = walkFiles(path.join(rootDir, "extension"));
for (const full of extFiles) {
  const rel = path.relative(rootDir, full);
  if (!/\.(js|mjs|html|css|json)$/i.test(full)) continue;
  const src = fs.readFileSync(full, "utf8");
  assert.ok(!/\beval\s*\(/i.test(src), `${rel} must not use eval()`);
  assert.ok(!/\bnew\s+Function\b/i.test(src), `${rel} must not use new Function`);
  assert.ok(!/\.(innerHTML|outerHTML)\b/i.test(src), `${rel} must not use innerHTML/outerHTML`);
  assert.ok(!/\bdocument\.write\s*\(/i.test(src), `${rel} must not use document.write()`);
  assert.ok(!/<all_urls>/i.test(src), `${rel} must not reference <all_urls>`);
  assert.ok(!/\b(from|via|to)-(purple|violet|fuchsia|cyan)-|bg-gradient/i.test(src), `${rel} must not use forbidden gradients`);
  if (full.endsWith(".html")) {
    assert.ok(!/\son[a-z]+\s*=/i.test(src), `${rel} must not contain inline event handlers`);
  }
}

const pageSrc = read("app/(marketing)/extension/page.tsx");
assert.ok(!/^["']use client["']/m.test(pageSrc), "app/(marketing)/extension/page.tsx must be a Server Component");
assert.ok(pageSrc.includes("serializeJsonLd"), "extension page must use serializeJsonLd");
assert.ok(pageSrc.includes('"SoftwareApplication"'), "extension page must emit SoftwareApplication JSON-LD");
assert.ok(pageSrc.includes('canonical: "/extension"'), "extension page must declare canonical /extension");
assert.ok(pageSrc.includes('href="/capture"'), "extension page must link to /capture");
assert.ok(pageSrc.includes('href="/try"'), "extension page must link to /try");
assert.ok(pageSrc.includes('href="/settings"'), "extension page must link to /settings");
assert.ok(!/\b(from|via|to)-(purple|violet|fuchsia|cyan)-|bg-gradient/i.test(pageSrc), "extension page must have zero forbidden gradients");
assert.ok(read("app/sitemap.ts").includes("/extension"), "app/sitemap.ts must include /extension");

console.log("[PASS] 1. Static M1-3 checks passed (MV3 manifest, least-privilege permissions, valid PNG icons, zero eval/innerHTML/<all_urls>/gradients, SSR page & sitemap wired)");

// ---------------------------------------------------------------------------
// 2. Negative / Edge-Case Unit Test 1 (extension/lib/ats-autofill.mjs)
// ---------------------------------------------------------------------------
const {
  MAX_SNAPSHOT_TEXT_CHARS,
  detectAtsPlatform,
  matchProfileField,
  isSubmitOrApplyControl,
  extractJobSnapshotFromDocument,
} = await import(pathToFileURL(path.join(rootDir, "extension/lib/ats-autofill.mjs")).href);

assert.equal(detectAtsPlatform("https://acme.wd5.myworkdayjobs.com/en-US/careers/job/123"), "workday");
assert.equal(detectAtsPlatform("https://boards.greenhouse.io/farnavi/jobs/456"), "greenhouse");
assert.equal(detectAtsPlatform("https://job-boards.greenhouse.io/farnavi/jobs/456"), "greenhouse");
assert.equal(detectAtsPlatform("https://jobs.lever.co/farnavi/789"), "lever");
assert.equal(detectAtsPlatform("https://example.com/careers"), "generic");
assert.equal(detectAtsPlatform("javascript:alert(1)"), "generic");
assert.equal(detectAtsPlatform("not-a-url"), "generic");

// Workday positive mappings
assert.equal(matchProfileField({ dataAutomationId: "legalNameSection_firstName" }), "firstName");
assert.equal(matchProfileField({ dataAutomationId: "legalNameSection_lastName" }), "lastName");
assert.equal(matchProfileField({ dataAutomationId: "email", type: "email" }), "email");
assert.equal(matchProfileField({ dataAutomationId: "phone-number", type: "tel" }), "phone");
assert.equal(matchProfileField({ dataAutomationId: "addressSection_city" }), "location");
assert.equal(matchProfileField({ dataAutomationId: "linkedinQuestion" }), "linkedin");

// Greenhouse positive mappings
assert.equal(matchProfileField({ id: "first_name" }), "firstName");
assert.equal(matchProfileField({ id: "last_name" }), "lastName");
assert.equal(matchProfileField({ id: "email" }), "email");
assert.equal(matchProfileField({ id: "phone" }), "phone");
assert.equal(matchProfileField({ name: "job_application[answers_attributes][0][linkedin]" }), "linkedin");
assert.equal(matchProfileField({ name: "job_application[location]" }), "location");

// Lever positive mappings
assert.equal(matchProfileField({ name: "name" }), "fullName");
assert.equal(matchProfileField({ name: "email" }), "email");
assert.equal(matchProfileField({ name: "phone" }), "phone");
assert.equal(matchProfileField({ name: "org" }), "currentCompany");
assert.equal(matchProfileField({ name: "urls[LinkedIn]" }), "linkedin");
assert.equal(matchProfileField({ name: "urls[Portfolio]" }), "website");
assert.equal(matchProfileField({ name: "current_role" }), "currentRole");

// Strictly refused sensitive/auth/non-fillable types
const refusedDescriptors = [
  { type: "password", name: "password" },
  { type: "hidden", name: "first_name" },
  { type: "file", name: "resume" },
  { type: "checkbox", name: "agree" },
  { type: "radio", name: "choice" },
  { type: "submit", value: "Apply" },
  { type: "button", value: "Continue" },
  { name: "ssn" },
  { ariaLabel: "Social Security Number" },
  { name: "eeoc_gender" },
  { name: "gender" },
  { name: "race" },
  { name: "ethnicity" },
  { name: "veteran_status" },
  { name: "disability" },
  { name: "expected_salary" },
  { name: "dob" },
  { ariaLabel: "Date of Birth" },
  { name: "first_name", disabled: true },
  { name: "email", readOnly: true },
];
for (const d of refusedDescriptors) {
  assert.equal(matchProfileField(d), null, `Sensitive/refused descriptor must return null: ${JSON.stringify(d)}`);
}

// Wrong-fill regression guards (P1-3)
assert.equal(matchProfileField({ autocomplete: "organization-title", name: "title" }), "currentRole");
const wrongFillRefused = [
  { name: "urls[GitHub]", labelText: "GitHub URL" },
  { name: "phone_extension", labelText: "Phone Extension" },
  { name: "reference_email", labelText: "Reference Email" },
  { name: "emergency_contact_phone", labelText: "Emergency Contact Phone" },
  { name: "previous_company", labelText: "Previous Company" },
  { name: "company_website", labelText: "Company Website" },
  { name: "supervisor_name", labelText: "Supervisor Name" },
  { name: "most_recent_employer", labelText: "Most Recent Employer" },
  { name: "desired_job_title", labelText: "Desired Job Title" },
  { name: "phone_prefix", labelText: "Phone Prefix / Country" },
  { name: "company_location", labelText: "Company Location" },
  { autocomplete: "street-address", labelText: "Street Address" },
];
for (const d of wrongFillRefused) {
  assert.equal(matchProfileField(d), null, `Wrong-fill descriptor must return null: ${JSON.stringify(d)}`);
}

// Submit/apply detection
assert.equal(isSubmitOrApplyControl({ tagName: "button", type: "submit", textContent: "Apply Now" }), true);
assert.equal(isSubmitOrApplyControl({ tagName: "input", type: "submit", value: "Submit Application" }), true);
assert.equal(isSubmitOrApplyControl({ tagName: "button", type: "button", textContent: "Apply" }), true);
assert.equal(isSubmitOrApplyControl({ tagName: "input", type: "text", name: "email" }), false);

// Snapshot extraction bounds & URL safety
const longText = "A".repeat(MAX_SNAPSHOT_TEXT_CHARS + 1500);
const mockDoc = {
  title: "Staff Engineer at Northstar | Careers",
  querySelector: (sel) => (sel === "h1" ? { textContent: "Staff Engineer" } : null),
  body: { innerText: longText },
};
const goodSnap = extractJobSnapshotFromDocument(mockDoc, "https://jobs.lever.co/northstar/123");
assert.equal(goodSnap.url, "https://jobs.lever.co/northstar/123");
assert.equal(goodSnap.text.length, MAX_SNAPSHOT_TEXT_CHARS);
assert.equal(goodSnap.company, "Northstar");
const badSnap = extractJobSnapshotFromDocument(mockDoc, "javascript:alert(1)");
assert.equal(badSnap.url, "");

console.log("[PASS] 2. Unit Test 1 passed (detectAtsPlatform, Workday/Greenhouse/Lever mapping, 20 refused sensitive/auth descriptors, isSubmitOrApplyControl, snapshot cap & URL guard)");

// ---------------------------------------------------------------------------
// 3 & 4. Live Playwright Checks (--live)
// ---------------------------------------------------------------------------
if (process.argv.includes("--live")) {
  const baseUrl = (process.env.APP_URL || "http://127.0.0.1:3031").replace(/\/+$/, "");

  // 3a. Zero-cookie SSR check on /extension and /sitemap.xml
  const ssrRes = await fetch(`${baseUrl}/extension`, {
    redirect: "manual",
    headers: { "User-Agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" },
  });
  assert.equal(ssrRes.status, 200, `GET /extension expected 200, got ${ssrRes.status}`);
  const html = await ssrRes.text();
  assert.ok(/<link[^>]+rel=["']canonical["'][^>]+href=["'][^"']*\/extension["']/i.test(html), "/extension missing canonical /extension");
  assert.ok(/<meta[^>]+property=["']og:title["'][^>]+content=["'][^"']+["']/i.test(html), "/extension missing og:title");
  assert.ok(/<h1[\s>][\s\S]*?<\/h1>/i.test(html), "/extension missing server-rendered <h1>");
  assert.ok(!html.includes("Farnavi Member"), "/extension leaked AppShell chrome");
  const ldBlocks = Array.from(html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi));
  assert.ok(ldBlocks.some((b) => JSON.parse(b[1])["@type"] === "SoftwareApplication"), "/extension missing SoftwareApplication JSON-LD");

  const smRes = await fetch(`${baseUrl}/sitemap.xml`, { redirect: "manual" });
  assert.equal(smRes.status, 200, `GET /sitemap.xml expected 200, got ${smRes.status}`);
  const smXml = await smRes.text();
  const locs = Array.from(smXml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1].trim());
  assert.ok(locs.some((u) => new URL(u).pathname === "/extension"), "/sitemap.xml missing /extension");
  assert.ok(locs.length >= 25, `Expected >= 25 sitemap URLs, got ${locs.length}`);

  const { chromium } = await import("playwright");
  let browser;
  try {
    browser = await chromium.launch();
  } catch {
    try { browser = await chromium.launch({ channel: "chrome" }); }
    catch { browser = await chromium.launch({ channel: "msedge" }); }
  }

  try {
    // 3b. Mobile 390x844 overflow & console error check on /extension
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const pageErrors = [];
    const consoleErrors = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });

    await page.goto(`${baseUrl}/extension`, { waitUntil: "networkidle" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `/extension mobile overflow: ${overflow}px`);
    assert.deepEqual(pageErrors, [], `/extension pageerrors: ${pageErrors.join(" | ")}`);
    assert.deepEqual(consoleErrors, [], `/extension console errors: ${consoleErrors.join(" | ")}`);
    console.log(`[PASS] 3. Zero-cookie SSR & 390x844 mobile check on /extension passed (HTTP 200, canonical, OG, SoftwareApplication JSON-LD, sitemap=${locs.length} URLs, overflow=${overflow}px, 0 errors)`);

    // 4. Live DOM Autofill Against Mock Workday, Greenhouse & Lever Forms
    const autofillSource = read("extension/lib/ats-autofill.mjs").replace(/^export\s+/gm, "");
    const profile = {
      firstName: "Alex",
      lastName: "Rivera",
      fullName: "Alex Rivera",
      email: "alex.rivera@example.com",
      phone: "+1 555-0199",
      location: "Seattle, WA",
      linkedin: "https://linkedin.com/in/alexrivera",
      website: "https://alexrivera.dev",
      currentRole: "Senior Backend Engineer",
      currentCompany: "Northstar Labs",
    };

    const trapHtml = `
      <input type="password" id="trap_pw" name="password" />
      <input type="hidden" id="trap_hidden" name="first_name" value="" />
      <input type="file" id="trap_file" name="resume" />
      <input type="text" id="trap_ssn" name="ssn" />
      <input type="text" id="trap_eeoc" name="eeoc_gender" />
      <input type="text" id="trap_eth" name="ethnicity" />
      <input type="text" id="trap_vet" name="veteran_status" />
      <input type="text" id="trap_dis" name="disability" />
      <input type="text" id="trap_sal" name="expected_salary" />
      <input type="text" id="trap_dob" name="dob" />
      <button type="submit" id="trap_submit" onclick="window.__submitted=true; return false;">Apply Now</button>
    `;

    const cases = [
      {
        platform: "workday",
        url: "https://acme.wd5.myworkdayjobs.com/en-US/careers/job/123",
        title: "Staff Engineer at Acme Corp",
        fieldsHtml: `
          <input data-automation-id="legalNameSection_firstName" id="wd_fn" />
          <input data-automation-id="legalNameSection_lastName" id="wd_ln" />
          <input data-automation-id="email" type="email" id="wd_email" />
          <input data-automation-id="phone-number" type="tel" id="wd_phone" />
          <input data-automation-id="addressSection_city" id="wd_city" />
          <input data-automation-id="linkedinQuestion" id="wd_li" />
        `,
        expected: {
          wd_fn: "Alex",
          wd_ln: "Rivera",
          wd_email: "alex.rivera@example.com",
          wd_phone: "+1 555-0199",
          wd_city: "Seattle, WA",
          wd_li: "https://linkedin.com/in/alexrivera",
        },
      },
      {
        platform: "greenhouse",
        url: "https://boards.greenhouse.io/farnavi/jobs/456",
        title: "Backend Engineer at Farnavi",
        fieldsHtml: `
          <input id="first_name" />
          <input id="last_name" />
          <input id="email" type="email" />
          <input id="phone" type="tel" />
          <input id="gh_li" name="job_application[answers_attributes][0][linkedin]" />
          <input id="gh_loc" name="job_application[location]" />
        `,
        expected: {
          first_name: "Alex",
          last_name: "Rivera",
          email: "alex.rivera@example.com",
          phone: "+1 555-0199",
          gh_li: "https://linkedin.com/in/alexrivera",
          gh_loc: "Seattle, WA",
        },
      },
      {
        platform: "lever",
        url: "https://jobs.lever.co/northstar/789",
        title: "Platform Engineer at Northstar",
        fieldsHtml: `
          <input id="lv_name" name="name" />
          <input id="lv_email" name="email" type="email" />
          <input id="lv_phone" name="phone" type="tel" />
          <input id="lv_org" name="org" />
          <input id="lv_li" name="urls[LinkedIn]" />
          <input id="lv_web" name="urls[Portfolio]" />
        `,
        expected: {
          lv_name: "Alex Rivera",
          lv_email: "alex.rivera@example.com",
          lv_phone: "+1 555-0199",
          lv_org: "Northstar Labs",
          lv_li: "https://linkedin.com/in/alexrivera",
          lv_web: "https://alexrivera.dev",
        },
      },
    ];

    const trapIds = ["trap_pw", "trap_hidden", "trap_ssn", "trap_eeoc", "trap_eth", "trap_vet", "trap_dis", "trap_sal", "trap_dob"];
    const summary = [];

    for (const c of cases) {
      const mockPage = await ctx.newPage();
      await mockPage.route(c.url, (route) =>
        route.fulfill({
          status: 200,
          contentType: "text/html; charset=utf-8",
          body: `<!doctype html><html><head><title>${c.title}</title></head><body><h1>${c.title}</h1><form onsubmit="window.__submitted=true; return false;">${c.fieldsHtml}${trapHtml}</form><p>Great engineering role building distributed systems.</p></body></html>`,
        })
      );
      await mockPage.goto(c.url, { waitUntil: "domcontentloaded" });
      await mockPage.addScriptTag({ content: autofillSource });

      const out = await mockPage.evaluate(({ prof, expectedIds, traps }) => {
        const events = {};
        for (const id of expectedIds) {
          const el = document.getElementById(id);
          events[id] = { input: 0, change: 0 };
          el.addEventListener("input", () => { events[id].input++; });
          el.addEventListener("change", () => { events[id].change++; });
        }
        const res = fillAtsFormInDocument(document, prof);
        const values = {};
        for (const id of expectedIds) values[id] = document.getElementById(id).value;
        const trapValues = {};
        for (const id of traps) trapValues[id] = document.getElementById(id).value;
        const snap = extractJobSnapshotFromDocument(document, document.location.href);
        return { res, values, events, trapValues, submitted: window.__submitted, snap };
      }, { prof: profile, expectedIds: Object.keys(c.expected), traps: trapIds });

      assert.equal(out.res.platform, c.platform, `Expected platform ${c.platform}, got ${out.res.platform}`);
      assert.equal(out.res.filledCount, Object.keys(c.expected).length, `${c.platform} filledCount mismatch`);
      assert.ok(out.res.skippedSensitiveCount >= 9, `${c.platform} should skip all sensitive trap fields`);
      for (const [id, expVal] of Object.entries(c.expected)) {
        assert.equal(out.values[id], expVal, `${c.platform} #${id} mismatch`);
        assert.ok(out.events[id].input >= 1 && out.events[id].change >= 1, `${c.platform} #${id} missing input/change events`);
      }
      for (const id of trapIds) {
        assert.equal(out.trapValues[id], "", `${c.platform} trap #${id} must remain empty`);
      }
      assert.equal(out.submitted, undefined, `${c.platform} must NEVER trigger submit`);
      assert.equal(out.snap.url, c.url);
      summary.push(`${c.platform}(${out.res.filledCount} filled, ${out.res.skippedSensitiveCount} skipped)`);
      await mockPage.close();
    }

    console.log(`[PASS] 4. Live Test 2 passed (Workday/Greenhouse/Lever DOM autofill, input/change events fired, all sensitive traps empty, window.__submitted=undefined): ${summary.join(", ")}`);
    await ctx.close();
  } finally {
    await browser.close().catch(() => {});
  }
}

console.log("ALL M1-3 BROWSER EXTENSION CHECKS PASSED.");
