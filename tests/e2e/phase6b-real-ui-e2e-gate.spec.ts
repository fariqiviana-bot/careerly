import fs from "node:fs";
import { test, expect } from "@playwright/test";

test.describe("Phase 6B Real-World Browser UI E2E Gate (Click-Only Journey, Live 2-Tab Conflict/Merge, Slow 3G Chaos, Zero Console Errors)", () => {
  test.setTimeout(150_000);

  test("1. Full Click-Only User Journey: Signup -> Create Resume -> Edit -> Undo/Redo -> Tabs -> Live PDF Download -> Reload Persistence (0 Console/Page Errors)", async ({ browser }) => {
    const ts = Date.now();
    const email = `p6b_ui_${ts}@farnavi.test`;
    const ctx = await browser.newContext({ acceptDownloads: true, viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();

    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    try {
      // 1a. Real Signup via /login UI
      await page.goto("/login", { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Create Account" }).first().click();
      await page.getByPlaceholder("Sara Mohammadi").fill("Aria Rostami");
      await page.getByPlaceholder("you@example.com").fill(email);
      await page.getByPlaceholder("At least 6 characters").fill("StrongPassword123!");
      await page.locator('button[type="submit"]').click();

      // Wait until authenticated redirect completes (away from /login)
      await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 15_000 });

      // 1b. Navigate to /documents and create a new resume via CreateResumeModal UI
      await page.goto("/documents", { waitUntil: "networkidle" });
      await page.getByRole("button", { name: /Create New/i }).first().click();
      await page.getByRole("button", { name: /Quick start with Template/i }).click();

      // Wait for Studio Editor URL & initial sync
      await page.waitForURL(/\/editor\/.+/, { timeout: 15_000 });
      await expect(page.getByTestId("save-status-badge")).toContainText("Saved", { timeout: 15_000 });

      // 1c. Real typing in topbar title + personal info inputs
      const titleInput = page.getByTestId("editor-title-input");
      await titleInput.fill("Aria Staff Engineer CV");

      const firstNameInput = page.getByPlaceholder("e.g. Viana");
      const lastNameInput = page.getByPlaceholder("e.g. Fariqi");
      const roleInput = page.getByPlaceholder("e.g. Senior Product Designer, Registered Nurse");

      await firstNameInput.fill("Aria");
      await lastNameInput.fill("Rostami");
      await roleInput.fill("Staff Distributed Systems Engineer");

      // Confirm live preview updates immediately
      await expect(page.locator("body")).toContainText("Staff Distributed Systems Engineer");

      // Wait for debounced autosave to settle on Saved
      await expect(page.getByTestId("save-status-badge")).toContainText("Saved", { timeout: 15_000 });

      // 1d. Undo & Redo buttons via real click
      const undoBtn = page.locator('button[title="Undo"]');
      const redoBtn = page.locator('button[title="Redo"]');
      if (await undoBtn.isEnabled()) {
        const beforeUndoVal = await roleInput.inputValue();
        await undoBtn.click();
        await expect(redoBtn).toBeEnabled({ timeout: 5_000 });
        await redoBtn.click();
        await expect(roleInput).toHaveValue(beforeUndoVal, { timeout: 5_000 });
      }

      // 1e. Click across all 4 Studio Mode Tabs
      await page.getByRole("button", { name: /Designer & Layout/i }).click();
      await page.getByRole("button", { name: /Analyzer & Fix/i }).click();
      await page.getByRole("button", { name: /Job Matcher/i }).click();
      await page.getByRole("button", { name: /Content Editor/i }).click();

      // 1f. Ensure autosave finished, then open Export Modal and click real Live Vector PDF Download
      await expect(page.getByTestId("save-status-badge")).toContainText("Saved", { timeout: 15_000 });
      await page.getByRole("button", { name: /Download \/ Export/i }).click();

      const [download] = await Promise.all([
        page.waitForEvent("download", { timeout: 30_000 }),
        page.getByRole("button", { name: /Download Live Vector PDF/i }).click(),
      ]);
      expect(download.suggestedFilename().toLowerCase()).toContain(".pdf");
      const dlPath = await download.path();
      expect(dlPath).toBeTruthy();
      const pdfBytes = fs.readFileSync(dlPath!);
      expect(pdfBytes.subarray(0, 5).toString("ascii")).toBe("%PDF-");
      expect(pdfBytes.length).toBeGreaterThan(5000);

      // 1g. Hard Reload & verify DB persistence
      await page.reload({ waitUntil: "networkidle" });
      await expect(page.getByTestId("save-status-badge")).toContainText("Saved", { timeout: 15_000 });
      await expect(page.getByTestId("editor-title-input")).toHaveValue("Aria Staff Engineer CV");
      await expect(page.getByPlaceholder("e.g. Senior Product Designer, Registered Nurse")).toHaveValue(
        "Staff Distributed Systems Engineer"
      );

      expect(pageErrors, `Uncaught JS pageErrors: ${JSON.stringify(pageErrors)}`).toEqual([]);
      expect(consoleErrors, `Unexpected console.error: ${JSON.stringify(consoleErrors)}`).toEqual([]);
    } finally {
      await ctx.close();
    }
  });

  test("2. Live Two-Tab Browser Editing: Non-Conflicting 3-Way Auto-Merge & Strict Same-Field Conflict Protection (Zero Silent Overwrite)", async ({ browser }) => {
    const ts = Date.now();
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    try {
      expect(
        (
          await ctx.request.post("/api/auth/register", {
            data: { name: "TwoTab User", email: `p6b_2tab_${ts}@farnavi.test`, password: "StrongPassword123!" },
          })
        ).status()
      ).toBe(201);

      const docId = `p6b-2tab-doc-${ts}`;
      expect(
        (
          await ctx.request.post("/api/documents", {
            data: {
              id: docId,
              title: "Two-Tab Base Resume",
              seriesId: "11",
              content: {
                name: "Initial User",
                role: "Initial Role",
                email: `p6b_2tab_${ts}@farnavi.test`,
                summary: "Original base summary text.",
              },
            },
          })
        ).status()
      ).toBe(201);

      // Open exact same document in two live browser tabs
      const tab1 = await ctx.newPage();
      const tab2 = await ctx.newPage();
      await Promise.all([
        tab1.goto(`/editor/${docId}`, { waitUntil: "networkidle" }),
        tab2.goto(`/editor/${docId}`, { waitUntil: "networkidle" }),
      ]);
      await expect(tab1.getByTestId("save-status-badge")).toContainText("Saved", { timeout: 15_000 });
      await expect(tab2.getByTestId("save-status-badge")).toContainText("Saved", { timeout: 15_000 });

      // Part A: Different fields edited in Tab 1 (role) & Tab 2 (title) -> 3-way Auto-Merge preserves BOTH
      await tab1.getByPlaceholder("e.g. Senior Product Designer, Registered Nurse").fill("Principal Cloud Architect");
      await expect
        .poll(async () => (await (await ctx.request.get(`/api/documents/${docId}`)).json())?.document?.content?.role, {
          timeout: 12_000,
        })
        .toBe("Principal Cloud Architect");

      // Tab 2 still holds stale updatedAt, edits DIFFERENT field (document title)
      await tab2.getByTestId("editor-title-input").fill("Merged Title From Tab 2");
      await expect
        .poll(async () => {
          const d = (await (await ctx.request.get(`/api/documents/${docId}`)).json())?.document;
          return { title: d?.title, role: d?.content?.role };
        }, { timeout: 12_000 })
        .toEqual({ title: "Merged Title From Tab 2", role: "Principal Cloud Architect" });

      // Part B: SAME field edited concurrently -> Strict Conflict Protection (NO silent overwrite)
      await Promise.all([
        tab1.reload({ waitUntil: "networkidle" }),
        tab2.reload({ waitUntil: "networkidle" }),
      ]);
      await expect(tab1.getByTestId("save-status-badge")).toContainText("Saved", { timeout: 15_000 });
      await expect(tab2.getByTestId("save-status-badge")).toContainText("Saved", { timeout: 15_000 });

      // Tab 1 changes role and persists to DB
      await tab1.getByPlaceholder("e.g. Senior Product Designer, Registered Nurse").fill("VP of Engineering (Tab 1 Winner)");
      await expect
        .poll(async () => (await (await ctx.request.get(`/api/documents/${docId}`)).json())?.document?.content?.role, {
          timeout: 12_000,
        })
        .toBe("VP of Engineering (Tab 1 Winner)");

      // Tab 2 (stale updatedAt) edits the EXACT SAME field (role) -> MUST trigger Conflict · Reload and NOT overwrite Tab 1!
      await tab2.getByPlaceholder("e.g. Senior Product Designer, Registered Nurse").fill("Conflicting Role (Tab 2)");
      await expect(tab2.getByTestId("save-conflict-reload-btn")).toBeVisible({ timeout: 12_000 });

      // Verify DB still holds Tab 1's value (zero silent data loss)
      const afterConflict = await (await ctx.request.get(`/api/documents/${docId}`)).json();
      expect(afterConflict.document.content.role).toBe("VP of Engineering (Tab 1 Winner)");

      // Clicking Conflict · Reload recovers Tab 2 to latest server truth
      await Promise.all([
        tab2.waitForNavigation({ waitUntil: "networkidle" }),
        tab2.getByTestId("save-conflict-reload-btn").click(),
      ]);
      await expect(tab2.getByPlaceholder("e.g. Senior Product Designer, Registered Nurse")).toHaveValue(
        "VP of Engineering (Tab 1 Winner)",
        { timeout: 12_000 }
      );
    } finally {
      await ctx.close();
    }
  });

  test("3. Slow 3G Network + Intermittent Save Drops During Rapid Typing -> 100% Recovery Without Lost Characters", async ({ browser }) => {
    const ts = Date.now();
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    try {
      expect(
        (
          await ctx.request.post("/api/auth/register", {
            data: { name: "Slow3G User", email: `p6b_3g_${ts}@farnavi.test`, password: "StrongPassword123!" },
          })
        ).status()
      ).toBe(201);

      const docId = `p6b-3g-doc-${ts}`;
      expect(
        (
          await ctx.request.post("/api/documents", {
            data: {
              id: docId,
              title: "Slow3G Base",
              seriesId: "11",
              content: { name: "Slow3G User", role: "Base Role" },
            },
          })
        ).status()
      ).toBe(201);

      await page.goto(`/editor/${docId}`, { waitUntil: "networkidle" });
      await expect(page.getByTestId("save-status-badge")).toContainText("Saved", { timeout: 15_000 });

      // Emulate Slow 3G via Chromium CDP
      const cdp = await ctx.newCDPSession(page);
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 400,
        downloadThroughput: (50 * 1024) / 8,
        uploadThroughput: (25 * 1024) / 8,
      });

      // Drop the first 2 PATCH attempts to simulate flaky cellular handoff, then let subsequent writes succeed
      let dropped = 0;
      await page.route(`**/api/documents/${docId}`, async (route) => {
        if (route.request().method() === "PATCH" && dropped < 2) {
          dropped++;
          await route.abort("failed");
          return;
        }
        await route.continue();
      });

      const finalRole = "Senior Reliability Engineer - Slow3G Resilient 2026";
      const roleInput = page.getByPlaceholder("e.g. Senior Product Designer, Registered Nurse");
      await roleInput.fill("");
      await roleInput.pressSequentially(finalRole, { delay: 18 });

      // Retry button appears on dropped save, then automatic exponential retry or manual click heals it
      await expect(page.getByTestId("save-retry-btn")).toBeVisible({ timeout: 15_000 });

      // Click Retry once network heals (after 2 drops) and verify full persistence
      await page.getByTestId("save-retry-btn").click();
      await expect(page.getByTestId("save-status-badge")).toContainText("Saved", { timeout: 20_000 });

      // Disable throttling before final DB check
      await cdp.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 0,
        downloadThroughput: -1,
        uploadThroughput: -1,
      });

      const dbDoc = (await (await ctx.request.get(`/api/documents/${docId}`)).json())?.document;
      expect(dbDoc?.content?.role).toBe(finalRole);
      expect(dropped).toBe(2);
      expect(pageErrors).toEqual([]);
    } finally {
      await ctx.close();
    }
  });

  test("4. Multi-Route UI Smoke Audit: Zero Uncaught JS Exceptions or Console Errors Across Core App Pages", async ({ browser }) => {
    const ts = Date.now();
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();

    const failures: string[] = [];
    page.on("pageerror", (err) => failures.push(`pageerror: ${err.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") failures.push(`console.error: ${msg.text()}`);
    });

    try {
      expect(
        (
          await ctx.request.post("/api/auth/register", {
            data: { name: "Smoke User", email: `p6b_smoke_${ts}@farnavi.test`, password: "StrongPassword123!" },
          })
        ).status()
      ).toBe(201);

      const routes = ["/", "/documents", "/templates", "/tracker", "/interviews", "/pricing", "/settings", "/checker"];
      for (const route of routes) {
        const res = await page.goto(route, { waitUntil: "networkidle" });
        expect(res?.status(), `Route ${route} returned error HTTP status`).toBeLessThan(400);
        const textLen = await page.evaluate(() => (document.body?.innerText || "").trim().length);
        expect(textLen, `Route ${route} rendered empty body`).toBeGreaterThan(20);
      }

      expect(failures, `Core route runtime errors detected:\n${failures.join("\n")}`).toEqual([]);
    } finally {
      await ctx.close();
    }
  });
});