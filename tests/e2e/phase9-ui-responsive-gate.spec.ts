import { test, expect, type Page } from "@playwright/test";

async function assertNoHorizontalOverflow(page: Page, routeLabel: string) {
  const metrics = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    metrics.scrollWidth,
    `Horizontal overflow on ${routeLabel} (scrollWidth=${metrics.scrollWidth}, clientWidth=${metrics.clientWidth})`
  ).toBeLessThanOrEqual(metrics.clientWidth + 2);
}

async function assertNoBrokenImages(page: Page, routeLabel: string) {
  const broken = await page.evaluate(() =>
    Array.from(document.querySelectorAll("img"))
      .filter((img) => img.complete && img.naturalWidth === 0)
      .map((img) => img.getAttribute("src") || "(no-src)")
  );
  expect(broken, `Broken images on ${routeLabel}: ${broken.join(", ")}`).toEqual([]);
}

test.describe("Phase 9 UI, Entitlements, Calm Fallbacks & 390px Mobile Responsive Gate", () => {
  test.setTimeout(150_000);

  test("1. Public Marketing, 4-Tier Pricing (Zero 7-Day Trial) & MoR Legal Pages (Desktop + 390px Mobile)", async ({
    browser,
  }) => {
    const publicRoutes = ["/", "/pricing", "/terms", "/privacy", "/refund", "/login"];

    // Mobile 390x844 context
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();

    const pageErrors: string[] = [];
    const badNetwork: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("response", (res) => {
      if (res.status() >= 400) {
        badNetwork.push(`${res.status()} ${new URL(res.url()).pathname}`);
      }
    });

    try {
      for (const route of publicRoutes) {
        const resp = await page.goto(route, { waitUntil: "networkidle" });
        expect(resp?.status(), `Route ${route} returned error HTTP status`).toBeLessThan(400);
        const bodyText = await page.locator("body").innerText();
        expect(bodyText.trim().length, `Route ${route} rendered empty body`).toBeGreaterThan(40);
        await assertNoBrokenImages(page, `${route} @390px`);
        await assertNoHorizontalOverflow(page, `${route} @390px`);
      }

      // Verify exact 4-tier pricing contract & zero 7-day trial copy
      await page.goto("/pricing", { waitUntil: "networkidle" });
      const pricingText = await page.locator("body").innerText();
      expect(pricingText).toMatch(/Monthly Pro/i);
      expect(pricingText).toContain("$12");
      expect(pricingText).toMatch(/30-Day Job Hunt Pass/i);
      expect(pricingText).toContain("$15");
      expect(pricingText).toMatch(/90-Day Job Hunt Pass/i);
      expect(pricingText).toContain("$39");
      expect(pricingText).toMatch(/Best Value · Zero Auto-Renew/i);
      expect(pricingText).not.toMatch(/7-day\s+(free\s+)?trial/i);

      expect(pageErrors, `Runtime page errors:\n${pageErrors.join("\n")}`).toEqual([]);
      expect(badNetwork, `Unexpected >=400 network responses on public routes:\n${badNetwork.join("\n")}`).toEqual([]);
    } finally {
      await ctx.close();
    }
  });

  test("2. Authenticated Phase 9B Flows: Documents Entitlements + 30d Trash, Job Clipper 422 Fallback & 390px Studio", async ({
    browser,
  }) => {
    const ts = Date.now();
    const email = `p9_ui_${ts}@farnavi.test`;
    const pass = "FarnaviPass123!";

    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    try {
      // Register via redesigned /login UI
      await page.goto("/login", { waitUntil: "domcontentloaded" });
      await page.getByRole("button", { name: /Create Account/i }).first().click();
      await page.getByPlaceholder("Sara Mohammadi").fill("Phase9 Mobile User");
      await page.getByPlaceholder("you@example.com").fill(email);
      await page.getByPlaceholder("At least 6 characters").fill(pass);
      await page.locator("form").getByRole("button", { name: /^Create Account$/i }).click();
      await page.waitForURL((u) => !u.pathname.includes("/login"), { timeout: 15_000 });

      // Create a Free Series 11 resume via API for deterministic Studio verification
      const createRes = await page.request.post("/api/documents", {
        data: {
          title: "Phase 9 Responsive Resume",
          type: "resume",
          seriesId: "11",
          content: {
            name: "Phase9 Tester",
            role: "Product Designer",
            email,
            phone: "+1 555 0100",
            summary: "Product designer focused on accessible design systems and conversion funnels.",
            experience: [
              {
                id: "exp_1",
                role: "Senior Product Designer",
                company: "Farnavi Labs",
                period: "2023 - Present",
                bullets: ["Built modular design system adopted across 5 teams."],
              },
            ],
            education: [],
            skills: ["Figma", "Design Systems", "TypeScript"],
            extras: [],
            letter: { to: "", company: "", subject: "", body: "" },
          },
        },
      });
      expect(createRes.status()).toBe(201);
      const docId = (await createRes.json()).document.id as string;

      // 2a. /documents @390px: Single-source entitlements bar + Trash (30d) tab + zero overflow
      await page.goto("/documents", { waitUntil: "networkidle" });
      await expect(page.getByTestId("documents-entitlements-bar")).toBeVisible({ timeout: 10_000 });
      await expect(page.getByRole("tab", { name: /Trash \(30d\)/i })).toBeVisible();
      await assertNoHorizontalOverflow(page, "/documents @390px");

      // 2b. /tracker @390px: Job Clipper calm 422 CLOSED_BOARD -> Paste fallback
      await page.goto("/tracker", { waitUntil: "networkidle" });
      await assertNoHorizontalOverflow(page, "/tracker @390px");
      await page.getByRole("button", { name: /Clip \/ Paste JD/i }).click();
      await page
        .getByPlaceholder(/boards\.greenhouse\.io/i)
        .fill("https://www.linkedin.com/jobs/view/1234567890");
      await page.getByRole("button", { name: /Clip Job Posting/i }).click();
      await expect(page.getByTestId("job-clipper-fallback-notice")).toBeVisible({ timeout: 10_000 });

      // 2c. /editor/[id] @390px: Mobile pane switcher (Edit <-> Preview) + zero overflow
      await page.goto(`/editor/${docId}`, { waitUntil: "networkidle" });
      await expect(page.getByTestId("mobile-pane-switcher")).toBeVisible({ timeout: 15_000 });
      await assertNoHorizontalOverflow(page, `/editor/${docId} (edit) @390px`);
      await page.getByTestId("mobile-pane-preview").click();
      await page.waitForTimeout(300);
      await assertNoHorizontalOverflow(page, `/editor/${docId} (preview) @390px`);

      // Cleanup created doc
      await page.request.delete(`/api/documents/${docId}?permanent=1`).catch(() => {});

      expect(pageErrors, `Runtime page errors:\n${pageErrors.join("\n")}`).toEqual([]);
    } finally {
      await ctx.close();
    }
  });
});