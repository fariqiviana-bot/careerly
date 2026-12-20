import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), "utf8");
const exists = (rel) => fs.existsSync(path.join(rootDir, rel));

// Load single-source plan policy
const policy = await import(pathToFileURL(path.join(rootDir, "lib/billing/plan-policy.ts")).href);
const { PLAN_PRICING, PDF_WATERMARK_ON_FREE_TEMPLATES } = policy;

// ---------------------------------------------------------------------------
// 1. All 5 docs/launch-kit/*.md files exist and are substantive (>= 500 chars)
// ---------------------------------------------------------------------------
const LAUNCH_KIT_FILES = [
  "docs/launch-kit/README.md",
  "docs/launch-kit/reddit-r-resumes.md",
  "docs/launch-kit/reddit-r-jobs.md",
  "docs/launch-kit/linkedin-founder-series.md",
  "docs/launch-kit/demo-capture-script.md",
];

const docContents = new Map();
const sizeSummary = [];
for (const rel of LAUNCH_KIT_FILES) {
  assert.equal(exists(rel), true, `Missing launch kit file: ${rel}`);
  const text = read(rel);
  assert.ok(text.trim().length >= 500, `${rel} must be substantive (>= 500 chars), got ${text.trim().length}`);
  docContents.set(rel, text);
  sizeSummary.push(`${path.basename(rel)}=${text.trim().length}c`);
}
console.log(`[PASS] 1. All 5 docs/launch-kit/*.md files exist and are substantive (${sizeSummary.join(", ")})`);

// ---------------------------------------------------------------------------
// 2. Negative/Edge-Case Static Test 1 (Zero Drift, Placeholders, Dark Patterns)
// ---------------------------------------------------------------------------
const proofRel = "app/(marketing)/proof/page.tsx";
assert.equal(exists(proofRel), true, `Missing ${proofRel}`);
const proofSrc = read(proofRel);

// Proof page structural & single-source policy checks
assert.ok(!/^\s*["']use client["']/m.test(proofSrc), "proof/page.tsx must be a Server Component");
assert.ok(proofSrc.includes("@/lib/billing/plan-policy"), "proof/page.tsx must import from @/lib/billing/plan-policy");
assert.ok(proofSrc.includes("@/lib/seo"), "proof/page.tsx must import from @/lib/seo");
assert.ok(proofSrc.includes("serializeJsonLd"), "proof/page.tsx must use serializeJsonLd");
assert.ok(proofSrc.includes('"WebPage"'), "proof/page.tsx must emit WebPage JSON-LD");
assert.ok(proofSrc.includes('canonical: "/proof"'), 'proof/page.tsx must declare canonical: "/proof"');
assert.ok(proofSrc.includes("openGraph"), "proof/page.tsx must declare openGraph metadata");
for (const tid of ["proof-card-xray", "proof-card-parity", "proof-card-fact-guard", "proof-card-pricing"]) {
  assert.ok(proofSrc.includes(`data-testid="${tid}"`), `proof/page.tsx missing data-testid="${tid}"`);
}
assert.ok(
  !proofSrc.includes('href="/templates/ivy-league"'),
  "proof/page.tsx must link to canonical /templates/ivy-league-resume-template (no broken /templates/ivy-league)"
);
assert.ok(
  proofSrc.includes('href="/templates/ivy-league-resume-template"'),
  "proof/page.tsx must link to /templates/ivy-league-resume-template"
);

// Ensure proof/page.tsx does not hardcode Farnavi pricing literals
for (const literal of [
  `$${PLAN_PRICING.freeUsd}`,
  `$${PLAN_PRICING.monthlyProUsd}`,
  `$${PLAN_PRICING.pass30dUsd}`,
  `$${PLAN_PRICING.pass90dUsd}`,
]) {
  assert.equal(
    proofSrc.includes(literal),
    false,
    `proof/page.tsx must interpolate pricing from plan-policy instead of hardcoding "${literal}"`
  );
}
for (const sym of [
  "PLAN_PRICING.freeUsd",
  "PLAN_PRICING.monthlyProUsd",
  "PLAN_PRICING.pass30dUsd",
  "PLAN_PRICING.pass90dUsd",
  "PLAN_PRICING.refundWindowDays",
  "PDF_WATERMARK_ON_FREE_TEMPLATES",
]) {
  assert.ok(proofSrc.includes(sym), `proof/page.tsx must interpolate ${sym}`);
}
assert.equal(PDF_WATERMARK_ON_FREE_TEMPLATES, false, "Expected PDF_WATERMARK_ON_FREE_TEMPLATES to be false");

// Sitemap & footer wiring
assert.ok(read("app/sitemap.ts").includes("/proof"), "app/sitemap.ts must include /proof");
assert.ok(read("components/marketing/footer.tsx").includes('href="/proof"'), "footer.tsx must include a link to /proof");

// Pricing-policy accuracy inside launch kit docs
const pricingDocs = [
  "docs/launch-kit/README.md",
  "docs/launch-kit/reddit-r-jobs.md",
  "docs/launch-kit/linkedin-founder-series.md",
];
for (const rel of pricingDocs) {
  const text = docContents.get(rel);
  assert.ok(text.includes(`$${PLAN_PRICING.monthlyProUsd}`), `${rel} missing $${PLAN_PRICING.monthlyProUsd}`);
  assert.ok(text.includes(`$${PLAN_PRICING.pass30dUsd}`), `${rel} missing $${PLAN_PRICING.pass30dUsd}`);
  assert.ok(text.includes(`$${PLAN_PRICING.pass90dUsd}`), `${rel} missing $${PLAN_PRICING.pass90dUsd}`);
  assert.ok(
    new RegExp(`${PLAN_PRICING.refundWindowDays}-day`, "i").test(text),
    `${rel} missing ${PLAN_PRICING.refundWindowDays}-day refund window`
  );
}

// Founder disclosure in Reddit posts
for (const rel of ["docs/launch-kit/reddit-r-resumes.md", "docs/launch-kit/reddit-r-jobs.md"]) {
  const text = docContents.get(rel);
  assert.ok(/founder disclosure/i.test(text), `${rel} must include explicit founder disclosure`);
}

// Forbidden drift / placeholder / gradient / fake-social-proof scan
const FORBIDDEN_RULES = [
  { name: "[TBD]", re: /\[TBD\]/i },
  { name: "[INSERT", re: /\[INSERT/i },
  { name: "Series 11", re: /Series\s+11\b/i },
  { name: "Series 22", re: /Series\s+22\b/i },
  { name: "Series X", re: /\bSeries\s+\d+\b/i },
  { name: "small Farnavi mark", re: /small\s+farnavi\s+mark/i },
  { name: "1 free scan", re: /\b1\s+free\s+scan\b/i },
  { name: "1 semantic JD scan", re: /\b1\s+semantic(\s+jd)?\s+scan\b/i },
  { name: "1 JD scan", re: /\b1\s+jd\s+scan\b/i },
  { name: "7-day free trial", re: /7-day\s+free\s+trial/i },
  { name: "from-purple", re: /from-purple/i },
  { name: "from-cyan", re: /from-cyan/i },
  { name: "to-purple", re: /to-purple/i },
  { name: "to-cyan", re: /to-cyan/i },
  { name: "bg-gradient", re: /bg-gradient/i },
  { name: "LOCKED_CHECKS", re: /LOCKED_CHECKS/ },
  { name: "Kickresume vs LinkedIn", re: /Kickresume vs LinkedIn/ },
  { name: "fake star rating", re: /\b(?:4\.[5-9]|5\.0)\s*\/\s*5\b/ },
  { name: "fake user count", re: /\btrusted by\s+[\d,]+\+?\s*(?:users|job\s*seekers|candidates|professionals)\b/i },
];

const scanTargets = [...LAUNCH_KIT_FILES, proofRel];
const violations = [];
for (const rel of scanTargets) {
  const lines = read(rel).split(/\r?\n/);
  lines.forEach((line, idx) => {
    for (const rule of FORBIDDEN_RULES) {
      if (rule.re.test(line)) {
        violations.push(`${rel}:${idx + 1} [${rule.name}] -> ${line.trim().slice(0, 120)}`);
      }
    }
  });
}
assert.deepEqual(violations, [], `Forbidden drift/placeholder matches found:\n${violations.join("\n")}`);

console.log(
  `[PASS] 2. Static Test 1 passed across ${scanTargets.length} files (0 forbidden drift/placeholder/gradient/fake-proof matches; plan-policy & seo imports, 4 proof-card testids, sitemap & footer link, and $${PLAN_PRICING.monthlyProUsd}/$${PLAN_PRICING.pass30dUsd}/$${PLAN_PRICING.pass90dUsd} + ${PLAN_PRICING.refundWindowDays}-day refund figures verified)`
);

// ---------------------------------------------------------------------------
// 3. Negative/Edge-Case Live Test 2 (SSR, Sitemap, CTA Integrity & Mobile)
// ---------------------------------------------------------------------------
if (process.argv.includes("--live")) {
  const baseUrl = (process.env.APP_URL || "http://127.0.0.1:3032").replace(/\/+$/, "");

  // 3a. Zero-cookie SSR check on /proof
  const ssrRes = await fetch(`${baseUrl}/proof`, {
    redirect: "manual",
    headers: { "User-Agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" },
  });
  assert.equal(ssrRes.status, 200, `GET /proof expected 200, got ${ssrRes.status}`);
  const html = await ssrRes.text();
  assert.ok(/<link[^>]+rel=["']canonical["'][^>]+href=["'][^"']*\/proof["']/i.test(html), "/proof missing canonical /proof");
  assert.ok(/<meta[^>]+property=["']og:title["'][^>]+content=["'][^"']+["']/i.test(html), "/proof missing og:title");
  assert.ok(/<h1[\s>][\s\S]*?<\/h1>/i.test(html), "/proof missing server-rendered <h1>");
  assert.ok(!html.includes("Farnavi Member"), "/proof leaked AppShell chrome");
  for (const tid of ["proof-card-xray", "proof-card-parity", "proof-card-fact-guard", "proof-card-pricing"]) {
    assert.ok(html.includes(`data-testid="${tid}"`), `SSR HTML missing data-testid="${tid}"`);
  }
  const ldBlocks = Array.from(html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi));
  assert.ok(ldBlocks.some((b) => JSON.parse(b[1])["@type"] === "WebPage"), "/proof missing WebPage JSON-LD");

  // 3b. Sitemap includes /proof (>= 26 URLs)
  const smRes = await fetch(`${baseUrl}/sitemap.xml`, { redirect: "manual" });
  assert.equal(smRes.status, 200, `GET /sitemap.xml expected 200, got ${smRes.status}`);
  const smXml = await smRes.text();
  const locs = Array.from(smXml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1].trim());
  assert.ok(locs.some((u) => new URL(u).pathname === "/proof"), "/sitemap.xml missing /proof");
  assert.ok(locs.length >= 26, `Expected >= 26 sitemap URLs, got ${locs.length}`);

  // 3c. All linked public CTA routes return HTTP 200
  const publicRoutes = [
    "/ats-xray",
    "/templates",
    "/templates/ivy-league-resume-template",
    "/try",
    "/pricing",
    "/compare",
    "/extension",
  ];
  for (const route of publicRoutes) {
    const r = await fetch(`${baseUrl}${route}`, { redirect: "manual" });
    assert.equal(r.status, 200, `Linked public route ${route} returned HTTP ${r.status}`);
  }

  // 3d. Playwright 390x844 mobile check on /proof
  const { chromium } = await import("playwright");
  let browser;
  try {
    browser = await chromium.launch();
  } catch {
    try { browser = await chromium.launch({ channel: "chrome" }); }
    catch { browser = await chromium.launch({ channel: "msedge" }); }
  }

  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const pageErrors = [];
    const consoleErrors = [];
    page.on("pageerror", (e) => pageErrors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });

    await page.goto(`${baseUrl}/proof`, { waitUntil: "networkidle" });
    for (const tid of ["proof-card-xray", "proof-card-parity", "proof-card-fact-guard", "proof-card-pricing"]) {
      await page.getByTestId(tid).waitFor({ state: "visible", timeout: 10_000 });
    }
    const footerLinkCount = await page.locator('footer a[href="/proof"]').count();
    assert.ok(footerLinkCount >= 1, "Footer link to /proof must be rendered");

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `/proof mobile overflow: ${overflow}px`);
    assert.deepEqual(pageErrors, [], `/proof pageerrors: ${pageErrors.join(" | ")}`);
    assert.deepEqual(consoleErrors, [], `/proof console errors: ${consoleErrors.join(" | ")}`);

    await ctx.close();
    console.log(
      `[PASS] 3. Live Test 2 passed on /proof (HTTP 200, canonical, OG, WebPage JSON-LD, 4 proof-card-* visible, footer link present, sitemap=${locs.length} URLs, ${publicRoutes.length} linked public routes HTTP 200, overflow=${overflow}px, 0 errors)`
    );
  } finally {
    await browser.close().catch(() => {});
  }
}

console.log("ALL M1-4 PROOF-FIRST LAUNCH KIT CHECKS PASSED.");
