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

const { COMPARE_ENTRIES } = await import("@/lib/compare-seo");
const { default: sitemap } = await import("@/app/sitemap");
const { default: robots } = await import("@/app/robots");

// 1. Validate all 7 slugs, single-source plan-policy imports, and zero hardcoded Farnavi prices
const expectedSlugs = [
  "farnavi-vs-zety",
  "farnavi-vs-resume-io",
  "farnavi-vs-jobscan",
  "farnavi-vs-teal",
  "farnavi-vs-enhancv",
  "farnavi-vs-rezi",
  "farnavi-vs-flowcv",
];
assert.equal(COMPARE_ENTRIES.length, 7, "Expected exactly 7 competitor comparison entries");
assert.deepEqual(
  COMPARE_ENTRIES.map((e) => e.slug),
  expectedSlugs,
  "Compare slugs must match all 7 required competitors"
);

const compareDataSrc = read("lib/compare-seo.ts");
assert.ok(compareDataSrc.includes('@/lib/billing/plan-policy'), "lib/compare-seo.ts must import from @/lib/billing/plan-policy");
for (const sym of [
  "PLAN_PRICING.freeUsd",
  "PLAN_PRICING.monthlyProUsd",
  "PLAN_PRICING.pass30dUsd",
  "PLAN_PRICING.pass90dUsd",
  "PLAN_PRICING.refundWindowDays",
  "FREE_TEMPLATE_COUNT",
  "TOTAL_TEMPLATE_COUNT",
  "FREE_AI_REWRITES_LIMIT",
  "FREE_SEMANTIC_AUDITS_LIMIT",
  "FREE_VISION_IMPORTS_LIMIT",
  "PDF_WATERMARK_ON_FREE_TEMPLATES",
]) {
  assert.ok(compareDataSrc.includes(sym), `lib/compare-seo.ts must interpolate ${sym}`);
}
// Ensure Farnavi's own prices ($12, $15, $39) are never hardcoded as raw literals in Farnavi-side definitions
const farnaviLines = compareDataSrc
  .split(/\r?\n/)
  .filter((line) => /^export const FARNAVI_PRICING_LINE\b|^\s*farnavi:\s/.test(line));
assert.ok(
  farnaviLines.every((line) => !/\$12\b|\$15\b|\$39\b/.test(line)),
  "lib/compare-seo.ts must never hardcode Farnavi $12/$15/$39 literals"
);

for (const entry of COMPARE_ENTRIES) {
  assert.equal(entry.verifiedDateLabel, "December 2026");
  assert.ok(entry.whereCompetitorShines.length >= 2, `${entry.slug} must fairly list competitor strengths`);
  assert.ok(entry.whereFarnaviWins.length >= 3, `${entry.slug} must list verifiable Farnavi wins`);
  assert.ok(entry.comparisonRows.length >= 5, `${entry.slug} must include side-by-side rows`);
  assert.ok(entry.faqs.length >= 3, `${entry.slug} must include FAQs for FAQPage JSON-LD`);
}
console.log("[PASS] 1. All 7 compare entries verified: single-source plan-policy interpolation, balanced strengths, and December 2026 date");

// 2. Verify Server Components, dynamicParams = false, serializeJsonLd, zero Series X / forbidden gradients, sitemap/robots/footer wiring
const hubPageSrc = read("app/(marketing)/compare/page.tsx");
const slugPageSrc = read("app/(marketing)/compare/[slug]/page.tsx");
const hubViewSrc = read("components/marketing/compare-hub-view.tsx");
const detailViewSrc = read("components/marketing/compare-detail-view.tsx");
const footerSrc = read("components/marketing/footer.tsx");

for (const [label, src] of [
  ["app/(marketing)/compare/page.tsx", hubPageSrc],
  ["app/(marketing)/compare/[slug]/page.tsx", slugPageSrc],
]) {
  assert.ok(!/^\s*["']use client["']/m.test(src), `${label} must be a Server Component`);
  assert.ok(src.includes("serializeJsonLd"), `${label} must serialize JSON-LD via serializeJsonLd`);
}
assert.ok(slugPageSrc.includes("export const dynamicParams = false"), "compare/[slug]/page.tsx must export dynamicParams = false");
assert.ok(slugPageSrc.includes("generateStaticParams"), "compare/[slug]/page.tsx must export generateStaticParams");

const seriesRe = /\bSeries\s+\d+\b/i;
const gradientRe = /from-purple|to-cyan|bg-gradient/i;
for (const [label, src] of [
  ["lib/compare-seo.ts", compareDataSrc],
  ["app/(marketing)/compare/page.tsx", hubPageSrc],
  ["app/(marketing)/compare/[slug]/page.tsx", slugPageSrc],
  ["components/marketing/compare-hub-view.tsx", hubViewSrc],
  ["components/marketing/compare-detail-view.tsx", detailViewSrc],
]) {
  assert.ok(!seriesRe.test(src), `${label} must not contain 'Series X' strings`);
  assert.ok(!gradientRe.test(src), `${label} must not contain purple/cyan or bg-gradient classes`);
}
assert.ok(!hubViewSrc.includes("dangerouslySetInnerHTML") && !detailViewSrc.includes("dangerouslySetInnerHTML"));

const sitemapPaths = new Set(sitemap().map((e) => new URL(e.url).pathname));
assert.ok(sitemapPaths.has("/compare"), "app/sitemap.ts missing /compare");
for (const slug of expectedSlugs) {
  assert.ok(sitemapPaths.has(`/compare/${slug}`), `app/sitemap.ts missing /compare/${slug}`);
}
assert.equal(sitemapPaths.size, 23, `Expected 23 total sitemap paths (7 core + 8 templates + 8 compare), got ${sitemapPaths.size}`);
assert.ok(robots().rules[0].allow.includes("/compare"), "app/robots.ts must allow /compare");
assert.ok(footerSrc.includes('href="/compare"'), "components/marketing/footer.tsx must link to /compare");
console.log("[PASS] 2. Server Components, dynamicParams=false, zero Series-X/gradients, footer link, robots.ts, and all 23 sitemap URLs verified");

// 3. Optional --live Zero-Cookie HTTP 200 / 404 & Mobile 390x844 Overflow Gate
if (process.argv.includes("--live")) {
  const baseUrl = (process.env.APP_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");

  const paths = ["/compare", ...expectedSlugs.map((s) => `/compare/${s}`)];
  for (const p of paths) {
    const res = await fetch(`${baseUrl}${p}`, {
      redirect: "manual",
      headers: { "User-Agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" },
    });
    assert.equal(res.status, 200, `GET ${p} expected 200, got ${res.status}`);
    const html = await res.text();
    assert.ok(/<title>[^<]+<\/title>/i.test(html), `${p} missing <title>`);
    assert.ok(/<link[^>]+rel=["']canonical["'][^>]+href=["'][^"']+["']/i.test(html), `${p} missing canonical`);
    assert.ok(/<meta[^>]+property=["']og:title["'][^>]+content=["'][^"']+["']/i.test(html), `${p} missing og:title`);
    assert.ok(/<h1[\s>][\s\S]*?<\/h1>/i.test(html), `${p} missing <h1>`);
    assert.ok(html.includes("December 2026"), `${p} missing December 2026 verification date`);
    assert.ok(!html.includes("Farnavi Member"), `${p} leaked <AppShell> "Farnavi Member"`);
    assert.ok(!seriesRe.test(html.replace(/<script[\s\S]*?<\/script>/gi, "")), `${p} leaked 'Series X'`);

    const ldBlocks = Array.from(html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi));
    assert.ok(ldBlocks.length >= 1, `${p} missing JSON-LD`);
    for (const blk of ldBlocks) {
      const parsed = JSON.parse(blk[1]);
      assert.ok(parsed["@context"] && parsed["@type"]);
    }
  }
  console.log(`[PASS] 3a. Live zero-cookie check passed for all ${paths.length} compare pages (HTTP 200, valid canonical/OG/H1/JSON-LD, December 2026 note, zero AppShell/Series-X leak)`);

  // True 404 on unknown compare slug
  const notFoundRes = await fetch(`${baseUrl}/compare/farnavi-vs-nonexistent`, { redirect: "manual" });
  assert.equal(notFoundRes.status, 404, `Unknown compare slug expected HTTP 404, got ${notFoundRes.status}`);
  console.log("[PASS] 3b. Unknown slug /compare/farnavi-vs-nonexistent returned true HTTP 404");

  // Mobile 390x844 horizontal overflow check via Playwright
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
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    for (const mobilePath of ["/compare", "/compare/farnavi-vs-zety"]) {
      const resp = await page.goto(`${baseUrl}${mobilePath}`, { waitUntil: "networkidle" });
      assert.equal(resp?.status(), 200, `Mobile GET ${mobilePath} failed`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 1, `Mobile 390x844 horizontal overflow on ${mobilePath}: ${overflow}px`);
      console.log(`[PASS] 3c. Mobile 390x844 ${mobilePath} verified: overflow=${overflow}px`);
    }
    await ctx.close();
  } finally {
    await browser.close();
  }
}

console.log("ALL P1-5 COMPETITOR COMPARISON SEO CHECKS PASSED.");
process.exit(0);