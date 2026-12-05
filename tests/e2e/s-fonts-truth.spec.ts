import { test, expect } from "@playwright/test";

const EXPECTED_FONTS: Record<string, string[]> = {
  "2":  ["S2LibreBaskerville", "S2Manrope", "S2Lato", "S2Rubik"],
  "3":  ["S3Playfair", "S3Lato", "S3Montserrat", "S3OpenSans"],
  "4":  ["S4Rubik", "S4Nunito", "S4SourceSans3", "S4Merriweather"],
  "11": ["IvyPlayfair", "IvyLato", "IvyMerriweather", "IvySourceSans3"],
  "12": ["S12Lato", "S12Manrope", "S12WorkSans", "S12LibreBaskerville"],
  "14": ["S14Poppins", "S14SourceSans3", "S14Inter"],
  "22": ["S22Merriweather", "S22Poppins", "S22OpenSans", "S22SourceSans3"],
  "24": ["S24Rubik", "S24WorkSans", "S24OpenSans", "S24Roboto", "S24Inter"],
};

const EXPECTED_SIGNATURES: Record<string, string> = {
  "2":  "S2Lumanosimo",
  "3":  "S3Pacifico",
  "4":  "S4GreatVibes",
  "11": "IvyGreatVibes",
  "12": "S12Parisienne",
  "14": "S14Courgette",
  "22": "S22GreatVibes",
  "24": "S24KaushanScript",
};

test.describe("Live Browser Font Truth & Template Switch Audit (All 8 Series)", () => {
  test("All 8 series render exact locked fonts with zero font load errors (Resume + Cover Signature)", async ({ browser }) => {
    test.setTimeout(120_000);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 1800 } });
    const page = await ctx.newPage();
    const ts = Date.now();
    const reg = await page.request.post("/api/auth/register", {
      data: { name: "Font Auditor", email: `font_audit_${ts}@farnavi.test`, password: "FarnaviPass123!" },
    });
    expect(reg.status()).toBe(201);
  expect((await page.request.post("/api/billing/trial/start")).status()).toBe(200);

    try {
      for (const sid of Object.keys(EXPECTED_FONTS)) {
        const id = `font-check-s${sid}-${ts}`;
        const cr = await page.request.post("/api/documents", {
          data: { id, title: `Font S${sid}`, seriesId: sid, activeTab: "resume", content: {}, settings: { pageSize: "A4", pageCount: 1 } },
        });
        expect(cr.ok()).toBeTruthy();

        // Check Resume computed fonts
        await page.goto(`/print/${id}?mode=resume&autoprint=0`, { waitUntil: "networkidle" });
        const resAudit = await page.evaluate(async () => {
          await document.fonts.ready;
          const errored = Array.from(document.fonts).filter((f) => f.status === "error").map((f) => `${f.family}:${f.weight}`);
          const loaded = Array.from(new Set(Array.from(document.fonts).filter((f) => f.status === "loaded").map((f) => f.family.replace(/^"|"$/g, ""))));
          const computed = Array.from(new Set(
            Array.from(document.querySelectorAll(".print-sheet *"))
              .filter((el) => (el as HTMLElement).innerText?.trim().length > 0)
              .map((el) => getComputedStyle(el).fontFamily.split(",")[0].replace(/^"|"$/g, "").trim())
          ));
          return { errored, loaded, computed };
        });

        expect(resAudit.errored, `S${sid} resume font errors`).toEqual([]);
        for (const fam of EXPECTED_FONTS[sid]) {
          expect(resAudit.computed, `S${sid} missing computed font ${fam}`).toContain(fam);
          expect(resAudit.loaded, `S${sid} font ${fam} not loaded in document.fonts`).toContain(fam);
        }

        // Check Cover Letter signature font
        await page.goto(`/print/${id}?mode=cover&autoprint=0`, { waitUntil: "networkidle" });
        const covAudit = await page.evaluate(async () => {
          await document.fonts.ready;
          const errored = Array.from(document.fonts).filter((f) => f.status === "error").map((f) => `${f.family}:${f.weight}`);
          const loaded = Array.from(new Set(Array.from(document.fonts).filter((f) => f.status === "loaded").map((f) => f.family.replace(/^"|"$/g, ""))));
          const computed = Array.from(new Set(
            Array.from(document.querySelectorAll(".print-sheet *"))
              .filter((el) => (el as HTMLElement).innerText?.trim().length > 0)
              .map((el) => getComputedStyle(el).fontFamily.split(",")[0].replace(/^"|"$/g, "").trim())
          ));
          return { errored, loaded, computed };
        });

        const sigFam = EXPECTED_SIGNATURES[sid];
        expect(covAudit.errored, `S${sid} cover font errors`).toEqual([]);
        expect(covAudit.computed, `S${sid} missing signature font ${sigFam}`).toContain(sigFam);
        expect(covAudit.loaded, `S${sid} signature font ${sigFam} not loaded`).toContain(sigFam);
        console.log(`[FONT OK S${sid}] resume=[${EXPECTED_FONTS[sid].join(", ")}] + signature=${sigFam}`);
      }
    } finally {
      await ctx.close();
    }
  });
});
