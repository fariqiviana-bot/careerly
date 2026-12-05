import { test, expect, type Page } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const BASE = "http://localhost:3000";

type PageJob = {
  key: string;
  pageSize: "A4" | "Letter";
  pageCount: 1 | 2 | 3;
  mode: "resume" | "cover" | "references";
  expectedPages: number;
};

type LockedSeriesGate = {
  sid: string;
  name: string;
  refDir: string;
  minIou2: number; // Strict ±2px (~0.96pt) Ink-Match IoU floor (%)
  minIou1: number; // Strict ±1px (~0.48pt) Ink-Match IoU floor (%)
  maxRed: number;  // Max missing/shifted reference ink (%)
  maxBlue: number; // Max extra site ink (%)
  jobs: PageJob[];
  mustHaveTokens: string[];
  sampleLeakTokens: string[];
};

const FULL_16_JOBS: PageJob[] = [
  { key: "a4-1p",   pageSize: "A4",     pageCount: 1, mode: "resume",     expectedPages: 1 },
  { key: "a4-2p",   pageSize: "A4",     pageCount: 2, mode: "resume",     expectedPages: 2 },
  { key: "a4-3p",   pageSize: "A4",     pageCount: 3, mode: "resume",     expectedPages: 3 },
  { key: "a4-cov",  pageSize: "A4",     pageCount: 1, mode: "cover",      expectedPages: 1 },
  { key: "a4-ref",  pageSize: "A4",     pageCount: 1, mode: "references", expectedPages: 1 },
  { key: "ltr-1p",  pageSize: "Letter", pageCount: 1, mode: "resume",     expectedPages: 1 },
  { key: "ltr-2p",  pageSize: "Letter", pageCount: 2, mode: "resume",     expectedPages: 2 },
  { key: "ltr-3p",  pageSize: "Letter", pageCount: 3, mode: "resume",     expectedPages: 3 },
  { key: "ltr-cov", pageSize: "Letter", pageCount: 1, mode: "cover",      expectedPages: 1 },
  { key: "ltr-ref", pageSize: "Letter", pageCount: 1, mode: "references", expectedPages: 1 },
];

const TEN_PAGE_JOBS: PageJob[] = FULL_16_JOBS.filter((j) => j.pageCount !== 3);

// Add each template here ONLY AFTER its 1:1 calibration is verified & approved.
const LOCKED_SERIES: LockedSeriesGate[] = [
  {
    sid: "2",
    name: "Series 2 (Executive)",
    refDir: path.join("tests", "e2e", "visual-refs", "s2"),
    minIou2: 93.5,
    minIou1: 84.0,
    maxRed: 9.0,
    maxBlue: 12.5,
    jobs: FULL_16_JOBS,
    mustHaveTokens: ["nadia rahimi", "veridian cloud", "northstar analytics", "university of washington", "sql & looker"],
    sampleLeakTokens: ["jennifer davis", "enter your job title here", "company name / location"],
  },
  {
    sid: "3",
    name: "Series 3 (Elegant)",
    refDir: path.join("tests", "e2e", "visual-refs", "s3"),
    minIou2: 95.0,
    minIou1: 89.5,
    maxRed: 5.5,
    maxBlue: 8.5,
    jobs: FULL_16_JOBS,
    mustHaveTokens: ["nadia rahimi", "veridian cloud", "northstar analytics", "university of washington", "program strategy"],
    sampleLeakTokens: ["james smith", "enter your job title here", "company name / location"],
  },
  {
    sid: "4",
    name: "Series 4 (Double Column)",
    refDir: path.join("tests", "e2e", "visual-refs", "s4"),
    minIou2: 95.0,
    minIou1: 87.5,
    maxRed: 7.5,
    maxBlue: 9.5,
    jobs: FULL_16_JOBS,
    mustHaveTokens: ["nadia rahimi", "veridian cloud", "northstar analytics", "university of washington", "program strategy"],
    sampleLeakTokens: ["olivia anderson", "enter your job title here", "company name / location", "license name"],
  },
  {
    sid: "11",
    name: "Series 11 (Ivy League)",
    refDir: path.join("tests", "e2e", "visual-refs", "s11"),
    minIou2: 94.5,
    minIou1: 77.5,
    maxRed: 14.0,
    maxBlue: 19.0,
    jobs: TEN_PAGE_JOBS,
    mustHaveTokens: ["nadia rahimi", "veridian cloud", "northstar analytics", "university of washington", "program strategy"],
    sampleLeakTokens: ["blake truman", "enter your job title here", "company name / location", "project oversight"],
  },
  {
    sid: "12",
    name: "Series 12 (Single Column)",
    refDir: path.join("tests", "e2e", "visual-refs", "s12"),
    minIou2: 94.0,
    minIou1: 79.0,
    maxRed: 12.5,
    maxBlue: 18.0,
    jobs: TEN_PAGE_JOBS,
    mustHaveTokens: ["nadia rahimi", "veridian cloud", "northstar analytics", "university of washington", "program strategy"],
    sampleLeakTokens: ["jonah romano", "enter your job title here", "company name / location", "initiative management", "certification name"],
  },
  {
    sid: "14",
    name: "Series 14 (Minimal)",
    refDir: path.join("tests", "e2e", "visual-refs", "s14"),
    minIou2: 94.5,
    minIou1: 83.0,
    maxRed: 9.5,
    maxBlue: 14.0,
    jobs: TEN_PAGE_JOBS,
    mustHaveTokens: ["nadia rahimi", "veridian cloud", "northstar analytics", "university of washington", "program strategy"],
    sampleLeakTokens: ["jackson caldwell", "enter your job title here", "company name / location", "time planning", "certification name"],
  },
  {
    sid: "22",
    name: "Series 22 (Photo Column)",
    refDir: path.join("tests", "e2e", "visual-refs", "s22"),
    minIou2: 98.0,
    minIou1: 96.5,
    maxRed: 1.5,
    maxBlue: 3.5,
    jobs: FULL_16_JOBS,
    mustHaveTokens: ["nadia rahimi", "veridian cloud", "northstar analytics", "university of washington", "program strategy"],
    sampleLeakTokens: ["theo finch", "enter your job title here", "company name / location", "task orchestration"],
  },
  {
    sid: "24",
    name: "Series 24 (Healthcare)",
    refDir: path.join("tests", "e2e", "visual-refs", "s24"),
    minIou2: 94.5,
    minIou1: 83.0,
    maxRed: 9.5,
    maxBlue: 14.0,
    jobs: FULL_16_JOBS,
    mustHaveTokens: ["nadia rahimi", "veridian cloud", "northstar analytics", "university of washington"],
    sampleLeakTokens: ["florence nightingale", "position title here", "company/hospital", "acute & emergency care", "american heart association"],
  },
];

async function computeInkMatch(
  diffPage: Page,
  livePng: Buffer,
  refPng: Buffer
): Promise<{ iou1: number; iou2: number; redPct: number; bluePct: number; diffDataUrl: string }> {
  return diffPage.evaluate(
    async ({ liveB64, refB64 }) => {
      const load = (b64: string) =>
        new Promise<HTMLImageElement>((res, rej) => {
          const img = new Image();
          img.onload = () => res(img);
          img.onerror = rej;
          img.src = "data:image/png;base64," + b64;
        });

      const [li, ri] = await Promise.all([load(liveB64), load(refB64)]);
      const W = ri.naturalWidth;
      const H = ri.naturalHeight;

      const raster = (img: HTMLImageElement) => {
        const c = document.createElement("canvas");
        c.width = W;
        c.height = H;
        const g = c.getContext("2d")!;
        g.fillStyle = "#ffffff";
        g.fillRect(0, 0, W, H);
        g.drawImage(img, 0, 0, W, H);
        return g.getImageData(0, 0, W, H).data;
      };

      const a = raster(li);
      const b = raster(ri);
      const N = W * H;
      const liveInk = new Uint8Array(N);
      const refInk = new Uint8Array(N);

      for (let p = 0; p < N; p++) {
        const i = p * 4;
        if (Math.min(a[i], a[i + 1], a[i + 2]) < 235) liveInk[p] = 1;
        if (Math.min(b[i], b[i + 1], b[i + 2]) < 235) refInk[p] = 1;
      }

      const dilate1 = (src: Uint8Array) => {
        const out = new Uint8Array(N);
        for (let y = 0; y < H; y++) {
          const y0 = y > 0 ? y - 1 : 0;
          const y1 = y < H - 1 ? y + 1 : H - 1;
          for (let x = 0; x < W; x++) {
            if (!src[y * W + x]) continue;
            const x0 = x > 0 ? x - 1 : 0;
            const x1 = x < W - 1 ? x + 1 : W - 1;
            for (let ny = y0; ny <= y1; ny++) {
              const row = ny * W;
              for (let nx = x0; nx <= x1; nx++) out[row + nx] = 1;
            }
          }
        }
        return out;
      };

      const refD1 = dilate1(refInk);
      const liveD1 = dilate1(liveInk);
      const refD2 = dilate1(refD1);
      const liveD2 = dilate1(liveD1);

      let green1 = 0, red1 = 0, blue1 = 0, refTot = 0, liveTot = 0;
      let green2 = 0, red2 = 0, blue2 = 0;

      const outCanvas = document.createElement("canvas");
      outCanvas.width = W;
      outCanvas.height = H;
      const og = outCanvas.getContext("2d")!;
      const imgData = og.createImageData(W, H);
      const d = imgData.data;

      for (let p = 0; p < N; p++) {
        const r = refInk[p] === 1;
        const l = liveInk[p] === 1;
        if (r) refTot++;
        if (l) liveTot++;

        const g1 = (r && liveD1[p] === 1) || (l && refD1[p] === 1);
        const m1 = r && liveD1[p] === 0;
        const e1 = l && refD1[p] === 0;
        if (g1) green1++;
        if (m1) red1++;
        if (e1) blue1++;

        const g2 = (r && liveD2[p] === 1) || (l && refD2[p] === 1);
        const m2 = r && liveD2[p] === 0;
        const e2 = l && refD2[p] === 0;
        if (g2) green2++;
        if (m2) red2++;
        if (e2) blue2++;

        const i = p * 4;
        if (m1) { d[i] = 225; d[i + 1] = 45; d[i + 2] = 45; d[i + 3] = 255; }
        else if (e1) { d[i] = 35; d[i + 1] = 105; d[i + 2] = 235; d[i + 3] = 255; }
        else if (g1) { d[i] = 34; d[i + 1] = 165; d[i + 2] = 74; d[i + 3] = 255; }
        else { d[i] = 255; d[i + 1] = 255; d[i + 2] = 255; d[i + 3] = 255; }
      }
      og.putImageData(imgData, 0, 0);

      const iou1 = +((green1 / Math.max(1, green1 + red1 + blue1)) * 100).toFixed(2);
      const iou2 = +((green2 / Math.max(1, green2 + red2 + blue2)) * 100).toFixed(2);
      const redPct = +((red1 / Math.max(1, refTot)) * 100).toFixed(2);
      const bluePct = +((blue1 / Math.max(1, liveTot)) * 100).toFixed(2);
      return { iou1, iou2, redPct, bluePct, diffDataUrl: outCanvas.toDataURL("image/png") };
    },
    { liveB64: livePng.toString("base64"), refB64: refPng.toString("base64") }
  );
}

test.describe("Phase A: Strict 1:1 Ink-Match Visual Lock Gate (Locked Templates)", () => {
  for (const gate of LOCKED_SERIES) {
    test(`${gate.name} — 1:1 Ink-Match lock across all pages (A4 & Letter: 1P/2P/3P/Cover/Refs)`, async ({ browser }) => {
      test.setTimeout(180_000);
      const ctx = await browser.newContext({ viewport: { width: 1600, height: 2200 }, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      const diffPage = await ctx.newPage();
      const ts = Date.now();

      const reg = await page.request.post(`${BASE}/api/auth/register`, {
        data: { name: "Strict Ink Auditor", email: `ink_lock_s${gate.sid}_${ts}@farnavi.test`, password: "FarnaviPass123!" },
      });
      expect(reg.status()).toBe(201);
      expect((await page.request.post(`${BASE}/api/billing/trial/start`)).status()).toBe(200);

      const failDir = path.join("test-results", `ink-gate-failures-s${gate.sid}`);

      try {
        for (const j of gate.jobs) {
          const id = `inklock-s${gate.sid}-${j.key}-${ts}`;
          const cr = await page.request.post(`${BASE}/api/documents`, {
            data: {
              id,
              title: `Lock S${gate.sid} ${j.key}`,
              seriesId: gate.sid,
              activeTab: j.mode === "cover" ? "cover" : j.mode === "references" ? "references" : "resume",
              content: {},
              settings: { pageSize: j.pageSize, pageCount: j.pageCount },
            },
          });
          expect(cr.ok(), `Create failed for S${gate.sid} ${j.key}`).toBeTruthy();

          await page.goto(`${BASE}/print/${id}?mode=${j.mode}&autoprint=0`, { waitUntil: "networkidle" });
          const meta = await page.evaluate(async () => {
            await document.fonts.ready;
            const failedFonts = Array.from(document.fonts)
              .filter((f) => f.status === "error")
              .map((f) => `${f.family}:${f.weight}`);
            const imgs = Array.from(document.querySelectorAll("img"));
            await Promise.all(
              imgs.map((img) =>
                img.complete ? Promise.resolve() : new Promise((r) => { img.onload = r; img.onerror = r; setTimeout(r, 2000); })
              )
            );
            const sheets = Array.from(document.querySelectorAll(".print-sheet")) as HTMLElement[];
            return {
              failedFonts,
              count: sheets.length,
              overflows: sheets.map((s) => ({
                ovY: Math.round(s.scrollHeight - s.clientHeight),
                ovX: Math.round(s.scrollWidth - s.clientWidth),
              })),
            };
          });

          expect(meta.failedFonts, `Font load error on S${gate.sid} ${j.key}`).toEqual([]);
          expect(meta.count, `Page count mismatch on S${gate.sid} ${j.key}`).toBe(j.expectedPages);

          for (let p = 0; p < j.expectedPages; p++) {
            expect(meta.overflows[p].ovY, `Vertical overflow on S${gate.sid} ${j.key} p${p + 1}`).toBeLessThanOrEqual(2);
            expect(meta.overflows[p].ovX, `Horizontal overflow on S${gate.sid} ${j.key} p${p + 1}`).toBeLessThanOrEqual(2);

            const refPath = path.join(gate.refDir, `${j.key}-p${p + 1}.png`);
            expect(fs.existsSync(refPath), `Missing locked reference PNG: ${refPath}`).toBe(true);

            const liveBuf = await page.locator(".print-sheet").nth(p).screenshot({ type: "png" });
            const refBuf = fs.readFileSync(refPath);
            const res = await computeInkMatch(diffPage, liveBuf, refBuf);

            console.log(
              `[LOCK S${gate.sid} ${j.key}-p${p + 1}] ±1px=${res.iou1}% | ±2px=${res.iou2}% | red=${res.redPct}% | blue=${res.bluePct}%`
            );

            const failed =
              res.iou2 < gate.minIou2 ||
              res.iou1 < gate.minIou1 ||
              res.redPct > gate.maxRed ||
              res.bluePct > gate.maxBlue;

            if (failed) {
              fs.mkdirSync(failDir, { recursive: true });
              const b64 = res.diffDataUrl.replace(/^data:image\/png;base64,/, "");
              fs.writeFileSync(path.join(failDir, `FAIL-${j.key}-p${p + 1}.png`), Buffer.from(b64, "base64"));
            }

            expect(res.iou2, `S${gate.sid} ${j.key}-p${p + 1} ±2px Ink-Match ${res.iou2}% < ${gate.minIou2}%`).toBeGreaterThanOrEqual(gate.minIou2);
            expect(res.iou1, `S${gate.sid} ${j.key}-p${p + 1} ±1px Ink-Match ${res.iou1}% < ${gate.minIou1}%`).toBeGreaterThanOrEqual(gate.minIou1);
            expect(res.redPct, `S${gate.sid} ${j.key}-p${p + 1} Red(Miss) ${res.redPct}% > ${gate.maxRed}%`).toBeLessThanOrEqual(gate.maxRed);
            expect(res.bluePct, `S${gate.sid} ${j.key}-p${p + 1} Blue(Extra) ${res.bluePct}% > ${gate.maxBlue}%`).toBeLessThanOrEqual(gate.maxBlue);
          }
        }
      } finally {
        await ctx.close();
      }
    });

    test(`${gate.name} — Real user content fidelity (A4 & Letter: zero sample leak, zero overflow)`, async ({ browser }) => {
      test.setTimeout(90_000);
      const ctx = await browser.newContext({ viewport: { width: 1600, height: 2200 } });
      const page = await ctx.newPage();
      const ts = Date.now();
      const email = `real_s${gate.sid}_${ts}@farnavi.test`;

      const reg = await page.request.post(`${BASE}/api/auth/register`, {
        data: { name: "Real Content Auditor", email, password: "FarnaviPass123!" },
      });
      expect(reg.status()).toBe(201);
      expect((await page.request.post(`${BASE}/api/billing/trial/start`)).status()).toBe(200);

      try {
        for (const pageSize of ["A4", "Letter"] as const) {
          const id = `real-s${gate.sid}-${pageSize.toLowerCase()}-${ts}`;
          const cr = await page.request.post(`${BASE}/api/documents`, {
            data: {
              id,
              title: `Real S${gate.sid} ${pageSize}`,
              seriesId: gate.sid,
              settings: { pageSize, pageCount: 1 },
              content: {
                name: "Nadia Rahimi",
                role: "Principal Product Operations Manager",
                phone: "+1 (415) 555-0184",
                email: "nadia.rahimi@veridian.io",
                linkedin: "linkedin.com/in/nadiarahimi",
                location: "San Francisco, CA",
                summary:
                  "Operations leader with 9 years scaling SaaS delivery workflows, cross-functional OKRs, and enterprise onboarding programs across North America and EMEA.",
                skills: ["Program Strategy", "OKR Governance", "Cross-Functional Leadership", "Process Design", "Executive Reporting", "Vendor Management"],
                technicalSkills: ["SQL & Looker", "Jira & Linear", "Salesforce RevOps", "Notion Systems"],
                experience: [
                  {
                    id: "rx1",
                    role: "Director of Product Operations",
                    company: "Veridian Cloud",
                    location: "San Francisco, CA",
                    period: "2023 – Present",
                    showOverview: true,
                    overview: "Lead global release readiness and customer telemetry across 6 product lines.",
                    bullets: [
                      "Cut quarterly release cycle time by 34% across 48 engineers and 4 regional teams.",
                      "Built executive KPI dashboards tracking retention, activation, and SLA compliance.",
                      "Standardized incident retrospectives, lowering repeat P1 defects by 41%.",
                    ],
                  },
                  {
                    id: "rx2",
                    role: "Senior Operations Manager",
                    company: "Northstar Analytics",
                    location: "Seattle, WA",
                    period: "2020 – 2023",
                    bullets: [
                      "Scaled enterprise onboarding playbooks supporting 180+ mid-market accounts.",
                      "Reduced manual billing reconciliations by 19 hours per week via automation.",
                    ],
                  },
                ],
                education: [
                  { id: "re1", degree: "M.B.A. Operations Management", school: "University of Washington", period: "2020" },
                  { id: "re2", degree: "PMP Certification", school: "Project Management Institute", period: "2021" },
                ],
              },
            },
          });
          expect(cr.ok()).toBeTruthy();

          await page.goto(`${BASE}/print/${id}?mode=resume&autoprint=0`, { waitUntil: "networkidle" });
          const res = await page.evaluate(async () => {
            await document.fonts.ready;
            const sheet = document.querySelector(".print-sheet") as HTMLElement;
            return {
              text: (sheet?.innerText || "").toLowerCase(),
              ovY: Math.round(sheet.scrollHeight - sheet.clientHeight),
              ovX: Math.round(sheet.scrollWidth - sheet.clientWidth),
            };
          });

          expect(res.ovY, `Real content ovY on S${gate.sid} ${pageSize}`).toBeLessThanOrEqual(2);
          expect(res.ovX, `Real content ovX on S${gate.sid} ${pageSize}`).toBeLessThanOrEqual(2);
          for (const mustHave of gate.mustHaveTokens) {
            expect(res.text, `Missing real user text "${mustHave}" on S${gate.sid} ${pageSize}`).toContain(mustHave);
          }
          for (const leak of gate.sampleLeakTokens) {
            expect(res.text, `Sample placeholder leaked ("${leak}") on S${gate.sid} ${pageSize}`).not.toContain(leak);
          }
        }
      } finally {
        await ctx.close();
      }
    });
  }
});
