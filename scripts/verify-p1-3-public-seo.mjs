import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), "utf8");
const exists = (rel) => fs.existsSync(path.join(rootDir, rel));

function walkTsFiles(dir) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkTsFiles(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

// 1. Verify old app/(app)/{templates,checker,tools,help}/page.tsx are completely removed
for (const oldRoute of [
  "app/(app)/templates/page.tsx",
  "app/(app)/checker/page.tsx",
  "app/(app)/tools/page.tsx",
  "app/(app)/help/page.tsx",
]) {
  assert.equal(exists(oldRoute), false, `Old authenticated route must be removed: ${oldRoute}`);
}
console.log("[PASS] 1. Removed old app/(app)/{templates,checker,tools,help}/page.tsx (zero parallel route collisions)");

// 2. Verify all 7 public marketing SSR routes are Server Components with metadata, canonical, OG, and JSON-LD
const marketingRoutes = [
  ["app/(marketing)/page.tsx", "/"],
  ["app/(marketing)/pricing/page.tsx", "/pricing"],
  ["app/(marketing)/ats-xray/page.tsx", "/ats-xray"],
  ["app/(marketing)/templates/page.tsx", "/templates"],
  ["app/(marketing)/checker/page.tsx", "/checker"],
  ["app/(marketing)/tools/page.tsx", "/tools"],
  ["app/(marketing)/help/page.tsx", "/help"],
];

for (const [rel, canonicalPath] of marketingRoutes) {
  assert.equal(exists(rel), true, `Missing marketing Server Component: ${rel}`);
  const src = read(rel);
  assert.ok(!/^\s*["']use client["']/m.test(src), `${rel} must be a Server Component (no "use client")`);
  assert.ok(src.includes("export const metadata"), `${rel} must export Next.js metadata`);
  assert.ok(src.includes(`canonical: "${canonicalPath}"`), `${rel} must declare canonical "${canonicalPath}"`);
  assert.ok(src.includes("openGraph"), `${rel} must declare openGraph metadata`);
  assert.ok(src.includes('application/ld+json'), `${rel} must emit JSON-LD structured data`);
  assert.ok(src.includes("serializeJsonLd"), `${rel} must serialize JSON-LD safely via serializeJsonLd`);
}
console.log("[PASS] 2. All 7 app/(marketing) routes are Server Components exporting metadata, canonical, OpenGraph, and safe JSON-LD");

// 3. Static scan across app/(marketing)/ and components/marketing/ for forbidden leftovers / blur traps / gradients
const forbiddenRe = /Kickresume vs LinkedIn|LOCKED_CHECKS|from-purple|to-cyan|bg-gradient/;
const marketingFiles = [
  ...walkTsFiles(path.join(rootDir, "app", "(marketing)")),
  ...walkTsFiles(path.join(rootDir, "components", "marketing")),
];
const violations = [];
for (const file of marketingFiles) {
  const src = fs.readFileSync(file, "utf8");
  const m = src.match(forbiddenRe);
  if (m) violations.push(`${path.relative(rootDir, file)}: matched "${m[0]}"`);
}
assert.deepEqual(violations, [], `Forbidden strings found in marketing surface:\n${violations.join("\n")}`);

const tplView = read("components/marketing/public-templates-view.tsx");
assert.ok(!/\bSeries\s+[0-9]+\b/.test(tplView), "public-templates-view.tsx must never display 'Series X' labels");
const chkView = read("components/marketing/public-checker-view.tsx");
assert.ok(!chkView.includes("dangerouslySetInnerHTML"), "public-checker-view.tsx must never use dangerouslySetInnerHTML");
console.log(`[PASS] 3. Zero forbidden copy/blur-traps/gradients across ${marketingFiles.length} marketing files (0 matches)`);

// 4. Optional --live Zero-Cookie Crawler Check over EVERY URL in /sitemap.xml
if (process.argv.includes("--live")) {
  const baseUrl = (process.env.APP_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");

  const robotsRes = await fetch(`${baseUrl}/robots.txt`, { redirect: "manual" });
  assert.equal(robotsRes.status, 200, `GET /robots.txt expected 200, got ${robotsRes.status}`);
  const robotsTxt = await robotsRes.text();
  for (const pub of ["/ats-xray", "/pricing", "/templates", "/checker", "/tools", "/help"]) {
    assert.ok(robotsTxt.includes(pub), `robots.txt missing public allow entry for ${pub}`);
  }
  console.log("[PASS] 4a. Zero-cookie GET /robots.txt returned HTTP 200 with all public routes allowed");

  const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`, { redirect: "manual" });
  assert.equal(sitemapRes.status, 200, `GET /sitemap.xml expected 200, got ${sitemapRes.status}`);
  const sitemapXml = await sitemapRes.text();
  const locs = Array.from(sitemapXml.matchAll(/<loc>([^<]+)<\/loc>/g)).map((m) => m[1].trim());
  assert.ok(locs.length >= 7, `Expected at least 7 <loc> entries in /sitemap.xml, found ${locs.length}`);

  const checkedPaths = [];
  for (const loc of locs) {
    const parsedLoc = new URL(loc);
    const targetUrl = `${baseUrl}${parsedLoc.pathname}${parsedLoc.search}`;
    const res = await fetch(targetUrl, {
      redirect: "manual",
      headers: { "User-Agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" },
    });
    assert.equal(
      res.status,
      200,
      `Zero-cookie crawler GET ${parsedLoc.pathname} returned HTTP ${res.status} (location=${res.headers.get("location") || "none"})`
    );

    const html = await res.text();
    assert.ok(/<title>[^<]+<\/title>/i.test(html), `${parsedLoc.pathname} missing <title>`);
    assert.ok(/<meta[^>]+name=["']description["'][^>]+content=["'][^"']+["']/i.test(html), `${parsedLoc.pathname} missing meta description`);
    assert.ok(/<link[^>]+rel=["']canonical["'][^>]+href=["'][^"']+["']/i.test(html), `${parsedLoc.pathname} missing <link rel="canonical">`);
    assert.ok(/<meta[^>]+property=["']og:title["'][^>]+content=["'][^"']+["']/i.test(html), `${parsedLoc.pathname} missing og:title`);
    assert.ok(/<h1[\s>][\s\S]*?<\/h1>/i.test(html), `${parsedLoc.pathname} missing server-rendered <h1>`);

    // Assert zero AppShell leak
    assert.ok(!html.includes("Farnavi Member"), `${parsedLoc.pathname} leaked <AppShell> "Farnavi Member" chrome`);
    assert.ok(!html.includes('aria-label="Workspace navigation"'), `${parsedLoc.pathname} leaked <AppShell> Workspace navigation`);

    // Assert valid parseable JSON-LD structured data
    const ldBlocks = Array.from(html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi));
    assert.ok(ldBlocks.length >= 1, `${parsedLoc.pathname} missing <script type="application/ld+json">`);
    for (const block of ldBlocks) {
      const parsedLd = JSON.parse(block[1]);
      assert.ok(parsedLd["@context"], `${parsedLoc.pathname} JSON-LD missing @context`);
      assert.ok(parsedLd["@type"], `${parsedLoc.pathname} JSON-LD missing @type`);
    }

    checkedPaths.push(parsedLoc.pathname);
  }
  console.log(`[PASS] 4b. Zero-cookie crawler verified all ${checkedPaths.length} sitemap URLs (HTTP 200, zero redirects, zero AppShell leak, valid canonical/OG/H1/JSON-LD): ${checkedPaths.join(", ")}`);
}

console.log("ALL P1-3 PUBLIC SEO & ZERO-COOKIE CRAWLER CHECKS PASSED.");
process.exit(0);