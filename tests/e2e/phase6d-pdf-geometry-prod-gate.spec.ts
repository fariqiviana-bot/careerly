import { extractText, getDocumentProxy } from "unpdf";
import { test, expect } from "@playwright/test";

const ALL_SERIES = ["2", "3", "4", "11", "12", "14", "22", "24"] as const;

const FORBIDDEN_PERSONAS = [
  "BLAKE TRUMAN",
  "JENNIFER DAVIS",
  "JAMES SMITH",
  "OLIVIA ANDERSON",
  "JONAH ROMANO",
  "JACKSON CALDWELL",
  "THEO FINCH",
  "FLORENCE NIGHTINGALE",
  "YOUR PROFESSION",
];

const AUDIT_RESUME_CONTENT = {
  name: "Elena Vance-Muller",
  firstName: "Elena",
  lastName: "Vance-Muller",
  role: "Staff Bioinformatician & R&D Lead",
  email: "elena.vance@omics-lab.io",
  phone: "+1 (415) 890-4421",
  location: "Boston, MA",
  linkedin: "linkedin.com/in/elenavance",
  website: "elenavance.bio",
  summary:
    "Computational biologist with 8+ years leading RNA-Seq & multi-omics pipelines at O'Connor & Sons <Genomics>. Reduced variant-calling latency by 62% across 40+ oncology cohorts.",
  skills: [
    "RNA-Seq Transcriptomics",
    "Biomarker Discovery",
    "Clinical Pipeline QA",
    "Team Leadership",
    "Biostatistics",
  ],
  technicalSkills: ["Python", "R / Bioconductor", "Nextflow", "Docker", "PyTorch", "SQL"],
  areasOfExpertise: [
    "Oncology Biomarkers",
    "Pipeline Architecture",
    "Regulatory Validation",
    "Cross-Functional R&D",
  ],
  experience: [
    {
      id: "exp1",
      role: "Staff Bioinformatician & R&D Lead",
      company: "O'Connor & Sons <Genomics>",
      location: "Boston, MA",
      period: "Jan 2022 – Present",
      showOverview: true,
      overview: "Lead a 7-scientist computational oncology group delivering clinical RNA-Seq workflows.",
      bullets: [
        "Architected an automated Nextflow & Docker RNA-Seq pipeline processing 1,400+ tumor samples with 99.94% reproducibility.",
        "Discovered a 14-gene prognostic signature validated across 3 independent cohorts (AUC 0.91, p < 0.001).",
      ],
    },
    {
      id: "exp2",
      role: "Senior Computational Biologist",
      company: "Helix Therapeutics Inc.",
      location: "Cambridge, MA",
      period: "May 2018 – Dec 2021",
      showOverview: true,
      overview: "Owned differential expression and single-cell clustering pipelines.",
      bullets: [
        "Built reproducible DESeq2 & edgeR reporting tools adopted by 25+ wet-lab investigators.",
        "Co-authored 4 peer-reviewed biomarker papers in Nature Communications.",
      ],
    },
  ],
  education: [
    {
      id: "edu1",
      degree: "M.S. in Computational Biology",
      school: "Stanford University",
      location: "Stanford, CA",
      period: "2016 – 2018",
    },
  ],
  certifications: [
    { id: "cert1", name: "Stanford Genetics Certificate", issuer: "Stanford University", date: "2023" },
  ],
  coverLetter: {
    date: "December 6, 2026",
    recipientName: "Dr. Marcus Sterling",
    recipientTitle: "VP of Translational Oncology",
    company: "NovaGene Diagnostics",
    companyName: "NovaGene Diagnostics",
    companyAddress: "100 Kendall Square, Cambridge, MA",
    greeting: "Dear Dr. Sterling,",
    salutation: "Dear Dr. Sterling,",
    paragraphs: [
      "I am writing to express strong interest in the Principal Bioinformatician position at NovaGene Diagnostics.",
      "At O'Connor & Sons <Genomics>, I architected clinical RNA-Seq pipelines that reduced runtime by 62%.",
      "My statistical modeling and workflow engineering background aligns directly with your Phase II roadmap.",
    ],
    closingNote: "Thank you for your consideration. I look forward to speaking with your team.",
    signOff: "Sincerely,",
    signatureText: "Elena Vance-Muller",
  },
  references: [
    {
      id: "ref1",
      name: "Dr. Hannah Lin",
      title: "Director of Computational Oncology",
      company: "O'Connor & Sons <Genomics>",
      phone: "+1 (617) 555-0192",
      email: "hannah.lin@omics-lab.io",
    },
  ],
};

async function createTrialUserContext(browser: any, prefix: string) {
  const ts = Date.now();
  const ctx = await browser.newContext();
  const regRes = await ctx.request.post("/api/auth/register", {
    data: { name: "Phase6C Auditor", email: `${prefix}_${ts}@farnavi.test`, password: "StrongPassword123!" },
  });
  expect(regRes.status()).toBe(201);

  const trialRes = await ctx.request.post("/api/billing/trial/start", { data: {} });
  expect([200, 201]).toContain(trialRes.status());

  const entRes = await ctx.request.get("/api/billing/entitlements");
  expect(entRes.status()).toBe(200);
  const entJson = await entRes.json();
  expect((entJson?.can?.exportDocx ?? entJson?.entitlements?.can?.exportDocx)).toBe(true);
  return ctx;
}

async function createFreeUserContext(browser: any, prefix: string) {
  const ts = Date.now();
  const ctx = await browser.newContext();
  const regRes = await ctx.request.post("/api/auth/register", {
    data: { name: "Phase6D Free", email: `${prefix}_${ts}@farnavi.test`, password: "StrongPassword123!" },
  });
  expect(regRes.status()).toBe(201);
  return ctx;
}

async function inspectPdfBinary(pdfBuf: Buffer) {
  expect(pdfBuf.subarray(0, 5).toString("latin1")).toBe("%PDF-");
  const pdf = await getDocumentProxy(new Uint8Array(pdfBuf));
  const pages: Array<{ page: number; widthPt: number; heightPt: number; textLen: number; links: string[] }> = [];
  let fullText = "";

  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p);
    const vp = page.getViewport({ scale: 1 });
    const tc = await page.getTextContent();
    const pageText = (tc.items as any[]).map((it) => String(it?.str || "")).join(" ").replace(/\s+/g, " ").trim();
    const annots = await page.getAnnotations().catch(() => []);
    const links = (annots as any[])
      .map((a) => String(a?.url || a?.unsafeUrl || ""))
      .filter(Boolean);
    pages.push({
      page: p,
      widthPt: Math.round(vp.width * 10) / 10,
      heightPt: Math.round(vp.height * 10) / 10,
      textLen: pageText.length,
      links,
    });
    fullText += "\n" + pageText;
  }

  const { text: merged } = await extractText(pdf, { mergePages: true });
  const normalizedText = (Array.isArray(merged) ? merged.join("\n") : String(merged || fullText)).trim();
  const rawLatin1 = pdfBuf.toString("latin1");
  return { numPages: pdf.numPages, pages, text: normalizedText, rawLatin1 };
}

test.describe("Phase 6D Geometric PDF Audit (All 8 Series x A4 & Letter) + Branding Contract + Production Security Gate", () => {
  test("1. All 8 Series Vector PDF Matrix (A4 595x842pt & US Letter 612x792pt) + Cover + Combined + Zero Overflow/Placeholder Leaks", async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    // Use two trial contexts so each stays cleanly below the 15 req/min production PDF rate limit
    const ctxA4 = await createTrialUserContext(browser, "p6d_a4");
    const ctxLetter = await createTrialUserContext(browser, "p6d_ltr");
    const failures: string[] = [];

    try {
      // 1A. All 8 series on A4 (expected 595.28 x 841.89 pt, 1 page)
      for (const sId of ALL_SERIES) {
        const res = await ctxA4.request.post("/api/export/pdf", {
          data: {
            seriesId: sId,
            mode: "resume",
            pageSize: "A4",
            pageCount: 1,
            content: AUDIT_RESUME_CONTENT,
          },
        });
        if (res.status() !== 200) {
          failures.push(`A4 series ${sId}: HTTP ${res.status()} -> ${await res.text()}`);
          continue;
        }
        const buf = Buffer.from(await res.body());
        const info = await inspectPdfBinary(buf);
        if (info.numPages !== 1) {
          failures.push(`A4 series ${sId}: expected 1 page, got ${info.numPages} (blank/overflow page)`);
        }
        const p1 = info.pages[0];
        if (!p1 || Math.abs(p1.widthPt - 595.3) > 3.5 || Math.abs(p1.heightPt - 841.9) > 3.5) {
          failures.push(`A4 series ${sId}: wrong page geometry ${p1?.widthPt}x${p1?.heightPt}pt`);
        }
        const upper = info.text.toUpperCase();
        const compact = upper.replace(/\s+/g, "");
        if (!compact.includes("ELENA") || !compact.includes("VANCE-MULLER")) {
          failures.push(`A4 series ${sId}: missing user name in PDF text layer`);
        }
        if (!info.text.toLowerCase().replace(/\s+/g, "").includes("elena.vance@omics-lab.io")) {
          failures.push(`A4 series ${sId}: missing user email in PDF text layer`);
        }
        for (const bad of FORBIDDEN_PERSONAS) {
          if (upper.includes(bad)) {
            failures.push(`A4 series ${sId}: leaked template placeholder "${bad}"`);
          }
        }
        const hasBrandingLink =
          info.pages.some((p) => p.links.some((l) => l.toLowerCase().includes("farnavi.com"))) ||
          /\/URI\s*\([^)]*farnavi\.com/i.test(info.rawLatin1);
        if (hasBrandingLink) {
          failures.push(`A4 series ${sId}: Pro/Trial PDF leaked Free branding link`);
        }
      }

      // 1B. All 8 series on US Letter (expected 612 x 792 pt, 1 page)
      for (const sId of ALL_SERIES) {
        const res = await ctxLetter.request.post("/api/export/pdf", {
          data: {
            seriesId: sId,
            mode: "resume",
            pageSize: "Letter",
            pageCount: 1,
            content: AUDIT_RESUME_CONTENT,
          },
        });
        if (res.status() !== 200) {
          failures.push(`Letter series ${sId}: HTTP ${res.status()} -> ${await res.text()}`);
          continue;
        }
        const buf = Buffer.from(await res.body());
        const info = await inspectPdfBinary(buf);
        if (info.numPages !== 1) {
          failures.push(`Letter series ${sId}: expected 1 page, got ${info.numPages} (blank/overflow page)`);
        }
        const p1 = info.pages[0];
        if (!p1 || Math.abs(p1.widthPt - 612) > 3.5 || Math.abs(p1.heightPt - 792) > 3.5) {
          failures.push(`Letter series ${sId}: wrong page geometry ${p1?.widthPt}x${p1?.heightPt}pt`);
        }
        const compact = info.text.toUpperCase().replace(/\s+/g, "");
        if (!compact.includes("ELENA") || !compact.includes("VANCE-MULLER")) {
          failures.push(`Letter series ${sId}: missing user name in PDF text layer`);
        }
      }

      // 1C. Cover Letter & Combined Multi-Page Export (Zero Blank Pages)
      const coverRes = await ctxA4.request.post("/api/export/pdf", {
        data: { seriesId: "11", mode: "cover", pageSize: "A4", pageCount: 1, content: AUDIT_RESUME_CONTENT },
      });
      expect(coverRes.status()).toBe(200);
      const coverInfo = await inspectPdfBinary(Buffer.from(await coverRes.body()));
      expect(coverInfo.numPages).toBe(1);
      expect(coverInfo.text).toContain("NovaGene Diagnostics");

      const combinedRes = await ctxA4.request.post("/api/export/pdf", {
        data: { seriesId: "11", mode: "combined", pageSize: "A4", pageCount: 1, content: AUDIT_RESUME_CONTENT },
      });
      expect(combinedRes.status()).toBe(200);
      const combinedInfo = await inspectPdfBinary(Buffer.from(await combinedRes.body()));
      expect(combinedInfo.numPages).toBeGreaterThanOrEqual(2);
      for (const pg of combinedInfo.pages) {
        if (pg.textLen < 40) {
          failures.push(`Combined PDF page ${pg.page} appears blank/near-empty (textLen=${pg.textLen})`);
        }
      }

      expect(failures, `Phase 6D PDF geometry/content failures:\n${failures.join("\n")}`).toEqual([]);
    } finally {
      await ctxA4.close();
      await ctxLetter.close();
    }
  });

  test("2. Free Branding Contract (ATS-Clean SVG Link, Zero Text Pollution) + Pro Paywall + Production Security Headers", async ({
    browser,
    request,
  }) => {
    // 2A. Free user PDF branding contract on free Series 11 + paywall block on Pro Series 22
    const freeCtx = await createFreeUserContext(browser, "p6d_free");
    try {
      const blockedRes = await freeCtx.request.post("/api/export/pdf", {
        data: { seriesId: "22", mode: "resume", pageSize: "A4", pageCount: 1, content: AUDIT_RESUME_CONTENT },
      });
      expect(blockedRes.status()).toBe(403);

      const freeRes = await freeCtx.request.post("/api/export/pdf", {
        data: { seriesId: "11", mode: "resume", pageSize: "A4", pageCount: 1, content: AUDIT_RESUME_CONTENT },
      });
      expect(freeRes.status()).toBe(200);
      expect(freeRes.headers()["x-farnavi-pdf-branding"]).toBe("clean");
      const freeInfo = await inspectPdfBinary(Buffer.from(await freeRes.body()));
      expect(freeInfo.numPages).toBe(1);
      // Policy pdfWatermarkOnFreeTemplates=false: zero watermark text and zero branding link on Free ATS templates
      expect(freeInfo.text.toLowerCase()).not.toContain("farnavi.com");
      expect(freeInfo.text.toLowerCase()).not.toContain("created with");
      const hasClickableLink =
        freeInfo.pages.some((p) => p.links.some((l) => l.toLowerCase().includes("farnavi.com"))) ||
        /\/URI\s*\([^)]*farnavi\.com/i.test(freeInfo.rawLatin1);
      expect(hasClickableLink, "Free plan PDF on 3 free templates must be clean (no watermark link)").toBe(false);
    } finally {
      await freeCtx.close();
    }

    // 2B. Production Security Headers & Health Gate
    const healthRes = await request.get("/api/health");
    expect(healthRes.status()).toBe(200);

    const homeRes = await request.get("/login");
    expect(homeRes.status()).toBe(200);
    const h = homeRes.headers();
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("SAMEORIGIN");
    expect(h["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(h["strict-transport-security"]).toContain("max-age=31536000");
    const csp = h["content-security-policy"] || "";
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain("unsafe-eval");
  });
});
