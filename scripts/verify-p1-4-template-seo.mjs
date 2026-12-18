import assert from "node:assert/strict";
import fs from "node:fs";
import module from "node:module";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import JSZip from "jszip";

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

const { TEMPLATE_CATALOG } = await import("@/lib/template-catalog");
const { TEMPLATE_SEO_ENTRIES, getAllTemplateSeoWithCatalog } = await import("@/lib/template-seo");
const { default: sitemap } = await import("@/app/sitemap");

// 1. Catalog parity, unique slugs, zero "Series \d+" leak
assert.equal(TEMPLATE_SEO_ENTRIES.length, 8, "Expected exactly 8 template SEO entries");
assert.equal(TEMPLATE_CATALOG.length, 8, "Expected 8 templates in catalog");
const slugSet = new Set(TEMPLATE_SEO_ENTRIES.map((e) => e.slug));
assert.equal(slugSet.size, 8, "All 8 template slugs must be unique");

const seriesLeakRe = /\bSeries\s+\d+\b/i;
for (const entry of TEMPLATE_SEO_ENTRIES) {
  for (const field of [entry.slug, entry.seoTitle, entry.seoDescription, entry.headline, entry.subtitle, entry.atsNote, ...entry.whyFarnavi]) {
    assert.ok(!seriesLeakRe.test(field), `Series X label leaked in ${entry.slug}: ${field}`);
  }
}

const pageSrc = read("app/(marketing)/templates/[slug]/page.tsx");
assert.ok(!/^\s*["']use client["']/m.test(pageSrc), "templates/[slug]/page.tsx must be a Server Component");
assert.ok(pageSrc.includes("export const dynamicParams = false"), "templates/[slug]/page.tsx must export dynamicParams = false");
assert.ok(pageSrc.includes("generateStaticParams"), "templates/[slug]/page.tsx must export generateStaticParams");
assert.ok(pageSrc.includes("generateMetadata"), "templates/[slug]/page.tsx must export generateMetadata");
assert.ok(pageSrc.includes("serializeJsonLd"), "templates/[slug]/page.tsx must use serializeJsonLd");

const detailViewSrc = read("components/marketing/template-detail-view.tsx");
assert.ok(!seriesLeakRe.test(detailViewSrc), "template-detail-view.tsx must not contain 'Series X' strings");
assert.ok(!detailViewSrc.includes("dangerouslySetInnerHTML"), "template-detail-view.tsx must not use dangerouslySetInnerHTML");
assert.ok(!/(from-purple|to-cyan|bg-gradient)/i.test(detailViewSrc), "template-detail-view.tsx must have zero forbidden gradients");
assert.ok(detailViewSrc.includes('data-testid="template-docx-download-link"'), "Missing template-docx-download-link");
assert.ok(detailViewSrc.includes('data-testid="template-open-studio-btn"'), "Missing template-open-studio-btn");

const sitemapPaths = new Set(sitemap().map((e) => new URL(e.url).pathname));
for (const entry of TEMPLATE_SEO_ENTRIES) {
  const expectedPath = `/templates/${entry.slug}`;
  assert.ok(sitemapPaths.has(expectedPath), `app/sitemap.ts missing ${expectedPath}`);
}
console.log("[PASS] 1. All 8 template SEO entries, unique slugs, Server Component route, sitemap coverage, and zero 'Series X' verified");

// 2. Strict OOXML .docx integrity check across all 8 templates (PK\x03\x04, [Content_Types].xml, word/document.xml, zero unresolved tokens)
const unresolvedTokenRe = /(\{\{|\}\}|\[TBD\]|\[Insert\s|\bundefined\b)/i;
const allItems = getAllTemplateSeoWithCatalog();
assert.equal(allItems.length, 8);

for (const item of allItems) {
  for (const relUrl of [item.primaryDocxA4Url, item.primaryDocxLetterUrl]) {
    assert.ok(relUrl && relUrl.endsWith(".docx"), `Missing .docx URL for ${item.seo.slug}`);
    const diskPath = path.join(rootDir, "public", relUrl.replace(/^\/+/, ""));
    assert.ok(fs.existsSync(diskPath), `Missing .docx file on disk: ${relUrl}`);
    const buf = fs.readFileSync(diskPath);
    assert.ok(buf.length > 5000, `Suspiciously small .docx (${buf.length} bytes): ${relUrl}`);
    assert.equal(
      buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04,
      true,
      `Invalid PK\\x03\\x04 ZIP magic bytes: ${relUrl}`
    );

    const zip = await JSZip.loadAsync(buf);
    assert.ok(zip.file("[Content_Types].xml"), `Missing [Content_Types].xml in ${relUrl}`);
    const docXmlEntry = zip.file("word/document.xml");
    assert.ok(docXmlEntry, `Missing word/document.xml in ${relUrl}`);
    const docXml = await docXmlEntry.async("string");
    assert.ok(docXml.length > 500, `Empty word/document.xml in ${relUrl}`);
    const textOnly = docXml.replace(/<[^>]+>/g, " ");
    const badMatch = textOnly.match(unresolvedTokenRe);
    assert.equal(badMatch, null, `Unresolved template token "${badMatch?.[0]}" found in ${relUrl}`);
  }
}
console.log("[PASS] 2. OOXML .docx validation passed for all 16 A4/Letter sample archives across 8 templates (PK\\x03\\x04, [Content_Types].xml, word/document.xml, 0 unresolved tokens)");

// 3. Optional --live Zero-Cookie HTTP 200 / 404 / .docx download & 390px Mobile Overflow Gate
if (process.argv.includes("--live")) {
  const baseUrl = (process.env.APP_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");

  // 3a. Verify all 8 /templates/[slug] pages & primary .docx downloads with zero cookies
  for (const item of allItems) {
    const pageUrl = `${baseUrl}/templates/${item.seo.slug}`;
    const res = await fetch(pageUrl, {
      redirect: "manual",
      headers: { "User-Agent": "Googlebot/2.1 (+http://www.google.com/bot.html)" },
    });
    assert.equal(res.status, 200, `GET /templates/${item.seo.slug} expected 200, got ${res.status}`);
    const html = await res.text();
    assert.ok(/<title>[^<]+<\/title>/i.test(html), `/templates/${item.seo.slug} missing <title>`);
    assert.ok(/<link[^>]+rel=["']canonical["'][^>]+href=["'][^"']+["']/i.test(html), `/templates/${item.seo.slug} missing canonical`);
    assert.ok(/<meta[^>]+property=["']og:title["'][^>]+content=["'][^"']+["']/i.test(html), `/templates/${item.seo.slug} missing og:title`);
    assert.ok(/<h1[\s>][\s\S]*?<\/h1>/i.test(html), `/templates/${item.seo.slug} missing <h1>`);
    assert.ok(!html.includes("Farnavi Member"), `/templates/${item.seo.slug} leaked <AppShell> "Farnavi Member"`);
    assert.ok(!seriesLeakRe.test(html.replace(/<script[\s\S]*?<\/script>/gi, "")), `/templates/${item.seo.slug} leaked 'Series X' text`);

    const ldBlocks = Array.from(html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi));
    assert.ok(ldBlocks.length >= 2, `/templates/${item.seo.slug} expected BreadcrumbList + CreativeWork JSON-LD`);
    for (const blk of ldBlocks) {
      const parsed = JSON.parse(blk[1]);
      assert.ok(parsed["@context"] && parsed["@type"]);
    }

    // Download primary A4 .docx with zero cookies
    const docxRes = await fetch(`${baseUrl}${item.primaryDocxA4Url}`, { redirect: "manual" });
    assert.equal(docxRes.status, 200, `GET ${item.primaryDocxA4Url} expected 200, got ${docxRes.status}`);
    const arrBuf = await docxRes.arrayBuffer();
    const bytes = new Uint8Array(arrBuf);
    assert.ok(bytes.length > 5000, `${item.primaryDocxA4Url} too small: ${bytes.length} bytes`);
    assert.equal(
      bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04,
      true,
      `Live ${item.primaryDocxA4Url} did not return PK\\x03\\x04 ZIP header`
    );
  }
  console.log("[PASS] 3a. Live zero-cookie check passed for all 8 /templates/[slug] pages (HTTP 200, valid canonical/OG/H1/JSON-LD, zero AppShell/Series-X leak) + all 8 live .docx downloads (HTTP 200, PK\\x03\\x04)");

  // 3b. True HTTP 404 on unknown slug
  const notFoundRes = await fetch(`${baseUrl}/templates/non-existent-template-slug`, { redirect: "manual" });
  assert.equal(notFoundRes.status, 404, `Unknown slug expected HTTP 404, got ${notFoundRes.status}`);
  console.log("[PASS] 3b. Unknown slug /templates/non-existent-template-slug returned true HTTP 404");

  // 3c. Mobile 390x844 zero horizontal overflow check via Playwright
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
    const resp = await page.goto(`${baseUrl}/templates/ivy-league-resume-template`, { waitUntil: "networkidle" });
    assert.equal(resp?.status(), 200);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(overflow <= 1, `Mobile 390px horizontal overflow on /templates/ivy-league-resume-template: ${overflow}px`);
    assert.equal(await page.locator('[data-testid="template-docx-download-link"]').count(), 1);
    assert.equal(await page.locator('[data-testid="template-open-studio-btn"]').count(), 1);
    await ctx.close();
    console.log(`[PASS] 3c. Mobile 390x844 /templates/ivy-league-resume-template verified: overflow=${overflow}px, download & Studio CTAs present`);
  } finally {
    await browser.close();
  }
}

console.log("ALL P1-4 TEMPLATE SEO & OOXML .DOCX VERIFICATION CHECKS PASSED.");
process.exit(0);