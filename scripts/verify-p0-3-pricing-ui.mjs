import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), "utf8");

const navbarSrc = read("components/marketing/navbar.tsx");
const appShellSrc = read("components/app-shell.tsx");
const primitivesSrc = read("components/ds/primitives.tsx");
const exportOverlaysSrc = read("components/editor/export-overlays.tsx");

// 1. Public & Authenticated Headers expose /pricing
assert.ok(navbarSrc.includes('href="/pricing"'), "MarketingNavbar must link to /pricing");
assert.ok(navbarSrc.includes('data-testid="marketing-header-pricing-link"'), "MarketingNavbar desktop Pricing link missing testid");
assert.ok(navbarSrc.includes('data-testid="marketing-mobile-pricing-link"'), "MarketingNavbar mobile Pricing link missing testid");
assert.ok(appShellSrc.includes('data-testid="app-header-pricing-link"'), "AppShell top header must render Pricing link with data-testid=app-header-pricing-link");
assert.ok(
  /href="\/pricing"[\s\S]{0,120}data-testid="app-header-pricing-link"/.test(appShellSrc),
  "AppShell app-header-pricing-link must point to /pricing"
);
console.log("[PASS] 1. Both MarketingNavbar (desktop+mobile) and AppShell top header expose direct /pricing links");

// 2. FarnaviPaywallModal imports plan-policy and displays exact transparent promises
for (const token of [
  "plan-policy",
  "PLAN_PRICING.monthlyProUsd",
  "PLAN_PRICING.pass30dUsd",
  "PLAN_PRICING.pass90dUsd",
  "FREE_TEMPLATE_COUNT",
]) {
  assert.ok(primitivesSrc.includes(token), `FarnaviPaywallModal missing required token: ${token}`);
}
assert.ok(primitivesSrc.includes("Never auto-renews"), "FarnaviPaywallModal must explicitly state 'Never auto-renews'");
assert.ok(primitivesSrc.includes("1-click cancel"), "FarnaviPaywallModal must state '1-click cancel'");
assert.ok(
  primitivesSrc.includes("Real PDF with no credit card on ${FREE_TEMPLATE_COUNT} ATS templates") &&
    primitivesSrc.includes("Real PDF with no credit card on {FREE_TEMPLATE_COUNT} ATS templates"),
  "FarnaviPaywallModal must state 'Real PDF with no credit card on {FREE_TEMPLATE_COUNT} ATS templates'"
);
assert.ok(
  primitivesSrc.includes("paywall?.reason || defaultDescription"),
  "FarnaviPaywallModal must preserve paywall.reason without ternary precedence override"
);
assert.ok(!/\$(12|15|39)\b/.test(primitivesSrc), "FarnaviPaywallModal must not hardcode $12, $15, or $39");
console.log("[PASS] 2. FarnaviPaywallModal uses plan-policy constants, shows Never auto-renews + 1-click cancel + no-credit-card PDF reassurance");

// 3. PlansModal imports plan-policy, preserves E2E testids, and displays exact transparent promises
for (const token of [
  "plan-policy",
  "PLAN_PRICING.monthlyProUsd",
  "PLAN_PRICING.pass30dUsd",
  "PLAN_PRICING.pass90dUsd",
  "FREE_TEMPLATE_COUNT",
  'data-testid="plans-modal"',
  'data-testid="plan-select-pass30"',
  'data-testid="plan-select-pass90"',
  'data-testid="plan-select-monthly"',
  'data-testid="export-pass-gate"',
]) {
  assert.ok(exportOverlaysSrc.includes(token), `export-overlays.tsx missing required token: ${token}`);
}
assert.ok(
  (exportOverlaysSrc.match(/Never auto-renews/g) || []).length >= 3,
  "export-overlays.tsx must display 'Never auto-renews' on pass gate, 30-day Pass, and 90-day Pass"
);
assert.ok(
  exportOverlaysSrc.includes("Real PDF with no credit card on {FREE_TEMPLATE_COUNT} ATS templates"),
  "PlansModal Free card must state 'Real PDF with no credit card on {FREE_TEMPLATE_COUNT} ATS templates'"
);
assert.ok(exportOverlaysSrc.includes("1-click cancel"), "PlansModal Monthly Pro must state '1-click cancel'");
assert.ok(!/\$(12|15|39)\b/.test(exportOverlaysSrc), "export-overlays.tsx must not hardcode $12, $15, or $39");
console.log("[PASS] 3. PlansModal & Pass Gate preserve all data-testids, use plan-policy constants, and display transparent pricing promises");

// 4. Zero dark-pattern or purple/cyan gradient strings across all 4 UI files
const FORBIDDEN = [
  { name: "7-day free trial", re: /7-day\s+free\s+trial/i },
  { name: "per/every 4 weeks", re: /(per|every)\s+4\s+weeks/i },
  { name: "auto-renews automatically", re: /auto-renews\s+automatically/i },
  { name: "from-purple", re: /from-purple/i },
  { name: "to-cyan", re: /to-cyan/i },
  { name: "bg-gradient", re: /bg-gradient/i },
];
for (const [file, src] of [
  ["components/marketing/navbar.tsx", navbarSrc],
  ["components/app-shell.tsx", appShellSrc],
  ["components/ds/primitives.tsx", primitivesSrc],
  ["components/editor/export-overlays.tsx", exportOverlaysSrc],
]) {
  for (const rule of FORBIDDEN) {
    assert.ok(!rule.re.test(src), `Forbidden pattern [${rule.name}] found in ${file}`);
  }
}
console.log("[PASS] 4. Zero dark-pattern strings or purple/cyan gradients across navbar, app-shell, primitives, and export-overlays");

// 5. Optional --live Playwright DOM Render Check against built server (http://127.0.0.1:3000)
if (process.argv.includes("--live")) {
  const { chromium } = await import("playwright");
  const baseUrl = process.env.APP_URL || "http://127.0.0.1:3000";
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
    // 5a. Unauthenticated desktop check on / and /pricing
    const anonCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await anonCtx.newPage();
    const homeResp = await page.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
    assert.equal(homeResp?.status(), 200, "GET / must return HTTP 200");
    const homePricing = page.locator('[data-testid="marketing-header-pricing-link"]');
    await homePricing.waitFor({ state: "visible", timeout: 10000 });
    assert.equal(await homePricing.getAttribute("href"), "/pricing");
    await homePricing.click();
    await page.waitForURL("**/pricing", { timeout: 10000 });

    const directPricingResp = await page.goto(`${baseUrl}/pricing`, { waitUntil: "networkidle" });
    assert.equal(directPricingResp?.status(), 200, "GET /pricing must return HTTP 200");
    await page.locator('[data-testid="marketing-header-pricing-link"]').waitFor({ state: "visible", timeout: 10000 });
    const pricingBody = await page.locator("body").innerText();
    assert.ok(pricingBody.includes("$12") && pricingBody.includes("$15") && pricingBody.includes("$39"), "/pricing must render $12, $15, $39");
    console.log("[PASS] 5a. Unauthenticated / -> Pricing link visible, clickable -> /pricing (HTTP 200, $12/$15/$39 rendered)");

    // 5b. Unauthenticated 390px mobile overflow check on /
    const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const mobPage = await mobCtx.newPage();
    await mobPage.goto(`${baseUrl}/`, { waitUntil: "networkidle" });
    const mobOverflow = await mobPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(mobOverflow <= 1, `Mobile / horizontal overflow detected: ${mobOverflow}px`);
    await mobCtx.close();
    console.log(`[PASS] 5b. Unauthenticated 390px mobile / has zero horizontal overflow (delta=${mobOverflow}px)`);

    // 5c. Authenticated /documents check (visible app header Pricing link + click -> /pricing + HTTP 200 + 390px overflow)
    const authCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const email = `p03-ui-${Date.now()}@farnavi.test`;
    const regRes = await authCtx.request.post(`${baseUrl}/api/auth/register`, {
      data: { name: "P03 UI Tester", email, password: "StrongPassword123!" },
    });
    assert.equal(regRes.status(), 201, `Register failed with ${regRes.status()}`);

    const authPage = await authCtx.newPage();
    const docsResp = await authPage.goto(`${baseUrl}/documents`, { waitUntil: "networkidle" });
    assert.equal(docsResp?.status(), 200, "GET /documents must return HTTP 200");
    const appPricing = authPage.locator('[data-testid="app-header-pricing-link"]');
    await appPricing.waitFor({ state: "visible", timeout: 10000 });
    assert.equal(await appPricing.getAttribute("href"), "/pricing");
    assert.equal((await appPricing.innerText()).trim(), "Pricing");

    await appPricing.click();
    await authPage.waitForURL("**/pricing", { timeout: 10000 });
    const authPricingHttp = await authCtx.request.get(`${baseUrl}/pricing`);
    assert.equal(authPricingHttp.status(), 200, "Authenticated GET /pricing must return HTTP 200");

    // Check 390px mobile /documents overflow
    await authPage.setViewportSize({ width: 390, height: 844 });
    await authPage.goto(`${baseUrl}/documents`, { waitUntil: "networkidle" });
    const appMobOverflow = await authPage.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    assert.ok(appMobOverflow <= 1, `Mobile /documents horizontal overflow detected: ${appMobOverflow}px`);

    // Clean up test user (via browser fetch so Origin / Sec-Fetch-Site CSRF headers match)
    const delStatus = await authPage.evaluate(async () => {
      const res = await fetch("/api/account", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: "DELETE", password: "StrongPassword123!" }),
      });
      return { status: res.status, text: await res.text().catch(() => "") };
    });
    assert.ok(
      delStatus.status === 200 || delStatus.status === 204,
      `Account cleanup status: ${delStatus.status} (${delStatus.text})`
    );
    await authCtx.close();
    await anonCtx.close();
    console.log(`[PASS] 5c. Authenticated /documents -> app-header-pricing-link visible, clickable -> /pricing (HTTP 200), 390px overflow=${appMobOverflow}px, test user cleaned up`);
  } finally {
    await browser.close();
  }
}

console.log("ALL P0-3 TRANSPARENT PRICING UI CHECKS PASSED.");
process.exit(0);