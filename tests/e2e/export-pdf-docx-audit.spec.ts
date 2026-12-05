import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const OUT_ROOT = path.join("tmp-export-audit");
const PDF_DIR = path.join(OUT_ROOT, "pdf");
const DOCX_DIR = path.join(OUT_ROOT, "docx");
const ZIP_DIR = path.join(OUT_ROOT, "zip");

const SERIES_META = [
  { id: "2",  maxP: 3, ats: false },
  { id: "3",  maxP: 3, ats: false },
  { id: "4",  maxP: 3, ats: false },
  { id: "11", maxP: 2, ats: true  },
  { id: "12", maxP: 2, ats: true  },
  { id: "14", maxP: 2, ats: true  },
  { id: "22", maxP: 3, ats: false },
  { id: "24", maxP: 3, ats: false },
] as const;

const REAL_USER_CONTENT = {
  name: "NADIA RAHIMI",
  firstName: "Nadia",
  lastName: "Rahimi",
  role: "SENIOR OPERATIONS MANAGER",
  email: "nadia.rahimi@veridiancloud.io",
  phone: "(415) 890-4321",
  location: "Seattle, WA",
  linkedin: "linkedin.com/in/nadiarahimi",
  summary:
    "Operations leader with 8+ years scaling distributed SaaS fulfillment teams, streamlining vendor governance, and elevating SLA attainment across global enterprise accounts.",
  skills: [
    "Program Strategy",
    "Vendor Governance",
    "SLA Optimization",
    "Budget Forecasting",
    "Cross-Functional Leadership",
    "Risk Mitigation",
    "Executive Reporting",
    "Process Design",
  ],
  areasOfExpertise: [
    "Program Strategy",
    "Vendor Governance",
    "SLA Optimization",
    "Budget Forecasting",
    "Cross-Functional Leadership",
    "Risk Mitigation",
  ],
  technicalSkills: ["SQL Analytics", "Tableau BI", "Jira Enterprise", "Salesforce Ops"],
  experience: [
    {
      id: "exp-1",
      role: "Senior Operations Manager",
      company: "Veridian Cloud",
      location: "Seattle, WA",
      period: "2022 - Present",
      showOverview: true,
      overview: "Led a 24-person regional operations org supporting $48M in annual enterprise ARR.",
      bullets: [
        "Increased enterprise onboarding speed by 34% by redesigning handoff workflows across 4 teams.",
        "Reduced quarterly vendor variance by $420K through automated scorecards and SLA audits.",
        "Built real-time capacity dashboards adopted by executive leadership for weekly planning.",
      ],
    },
    {
      id: "exp-2",
      role: "Operations Analyst",
      company: "Northstar Analytics",
      location: "Portland, OR",
      period: "2019 - 2022",
      bullets: [
        "Standardized monthly KPI reviews for 18 enterprise accounts with 99.2% on-time delivery.",
        "Trained 14 coordinators on incident escalation playbooks and root-cause documentation.",
      ],
    },
    {
      id: "exp-3",
      role: "Project Coordinator",
      company: "Cascade Logistics",
      location: "Bellevue, WA",
      period: "2017 - 2019",
      bullets: [
        "Coordinated multi-site launch schedules across 6 regional hubs with zero missed milestones.",
      ],
    },
  ],
  education: [
    {
      id: "edu-1",
      degree: "MBA, Operations Management",
      school: "University of Washington",
      location: "Seattle, WA",
      period: "2017",
    },
  ],
  certifications: [
    { id: "c1", name: "PMP - Project Management Professional", issuer: "PMI", date: "Valid 2029" },
  ],
  courses: [
    { id: "cr1", title: "Lean Six Sigma Green Belt", institution: "ASQ Seattle", date: "2023" },
  ],
  awards: [
    { id: "aw1", title: "Operational Excellence Award", issuer: "Veridian Cloud", date: "2024" },
  ],
  volunteering: [
    { id: "vl1", organization: "Pacific Tech Mentors", role: "Operations Advisor", description: "Mentored early-career operations analysts.", date: "2023" },
  ],
  memberships: [
    { id: "mb1", organization: "Operations Management Society", date: "2020-Present" },
  ],
  coverLetter: {
    date: "December 3, 2026",
    recipientName: "Elena Vance",
    recipientTitle: "VP of Operations",
    companyName: "Aurora Systems",
    companyAddress: "San Francisco, CA",
    greeting: "Dear Elena Vance,",
    openingParagraph:
      "I am writing to apply for the Director of Operations role at Aurora Systems. At Veridian Cloud, I scaled regional delivery teams supporting $48M ARR.",
    bodyParagraph:
      "My focus combines disciplined SLA governance with practical process automation across cross-functional engineering and customer teams.",
    highlightsIntro: "Selected operational outcomes include:",
    bulletHighlights: [
      "Accelerated enterprise onboarding velocity by 34% across four regional units.",
      "Captured $420K in annual vendor efficiencies through structured quarterly audits.",
    ],
    closingParagraph:
      "Thank you for your consideration. I would welcome the chance to discuss how my background aligns with Aurora Systems.",
    signOff: "Sincerely,",
    signatureText: "Nadia Rahimi",
  },
  references: [
    { id: "r1", name: "MARCUS CHEN", title: "VP of Delivery", company: "Veridian Cloud", phone: "(206) 555-0144", email: "m.chen@veridiancloud.io" },
    { id: "r2", name: "CLAIRE BENNETT", title: "Director of Analytics", company: "Northstar Analytics", phone: "(503) 555-0188", email: "c.bennett@northstar.io" },
  ],
};

test("Generate real PDF, Visual DOCX, ATS DOCX, and ZIP exports for all 8 series", async ({ browser }) => {
  test.setTimeout(240_000);
  fs.rmSync(OUT_ROOT, { recursive: true, force: true });
  fs.mkdirSync(PDF_DIR, { recursive: true });
  fs.mkdirSync(DOCX_DIR, { recursive: true });
  fs.mkdirSync(ZIP_DIR, { recursive: true });

  const ctx = await browser.newContext({ viewport: { width: 1440, height: 2000 } });
  const page = await ctx.newPage();
  const ts = Date.now();

  const reg = await page.request.post("/api/auth/register", {
    data: { name: "Export Auditor", email: `export_audit_${ts}@farnavi.test`, password: "FarnaviPass123!" },
  });
  expect(reg.status()).toBe(201);
  expect((await page.request.post("/api/billing/trial/start")).status()).toBe(200);

  const manifest: any = { pdfs: [], docxs: [], zips: [], errors: [] };

  try {
    for (const s of SERIES_META) {
      // --- A) REAL VECTOR PDF PRINT EXPORTS (Chromium page.pdf) ---
      const pdfCases: Array<{ tag: string; pageSize: "A4" | "Letter"; pageCount: 1 | 2 | 3; mode: "resume" | "cover" | "references"; expectedPages: number }> = [
        { tag: `s${s.id}-a4-1p-res`,     pageSize: "A4",     pageCount: 1,                  mode: "resume",     expectedPages: 1 },
        { tag: `s${s.id}-a4-${s.maxP}p-res`, pageSize: "A4", pageCount: s.maxP as 2 | 3,    mode: "resume",     expectedPages: s.maxP },
        { tag: `s${s.id}-ltr-1p-res`,    pageSize: "Letter", pageCount: 1,                  mode: "resume",     expectedPages: 1 },
        { tag: `s${s.id}-a4-cov`,        pageSize: "A4",     pageCount: 1,                  mode: "cover",      expectedPages: 1 },
        { tag: `s${s.id}-a4-ref`,        pageSize: "A4",     pageCount: 1,                  mode: "references", expectedPages: 1 },
      ];

      for (const c of pdfCases) {
        const docId = `exp-pdf-${c.tag}-${ts}`;
        const cr = await page.request.post("/api/documents", {
          data: {
            id: docId,
            title: `Export ${c.tag}`,
            seriesId: s.id,
            activeTab: c.mode,
            content: REAL_USER_CONTENT,
            settings: { pageSize: c.pageSize, pageCount: c.pageCount },
          },
        });
        expect(cr.ok(), `Create doc failed for ${c.tag}`).toBeTruthy();

        await page.goto(`/print/${docId}?mode=${c.mode}&autoprint=0`, { waitUntil: "networkidle" });
        await page.evaluate(async () => { await document.fonts.ready; });
        const pdfBuf = await page.pdf({
          preferCSSPageSize: true,
          printBackground: true,
          margin: { top: "0px", right: "0px", bottom: "0px", left: "0px" },
        });
        const outPath = path.join(PDF_DIR, `${c.tag}.pdf`);
        fs.writeFileSync(outPath, pdfBuf);
        manifest.pdfs.push({ ...c, seriesId: s.id, path: outPath });
      }

      // --- B) REAL VISUAL DOCX EXPORTS (/api/export/docx) ---
      const docxCases: Array<{ tag: string; kind: "resume" | "cover" | "references"; pageSize: "A4" | "Letter"; pageCount: 1 | 2 | 3; mode: "visual" | "ats" }> = [
        { tag: `s${s.id}-a4-1p-res-vis`,       kind: "resume",     pageSize: "A4",     pageCount: 1,               mode: "visual" },
        { tag: `s${s.id}-a4-${s.maxP}p-res-vis`, kind: "resume",   pageSize: "A4",     pageCount: s.maxP as 2 | 3, mode: "visual" },
        { tag: `s${s.id}-ltr-1p-res-vis`,      kind: "resume",     pageSize: "Letter", pageCount: 1,               mode: "visual" },
        { tag: `s${s.id}-a4-cov-vis`,          kind: "cover",      pageSize: "A4",     pageCount: 1,               mode: "visual" },
        { tag: `s${s.id}-a4-ref-vis`,          kind: "references", pageSize: "A4",     pageCount: 1,               mode: "visual" },
      ];
      if (s.ats) {
        docxCases.push({ tag: `s${s.id}-a4-1p-res-ats`, kind: "resume", pageSize: "A4", pageCount: 1, mode: "ats" });
      }

      for (const dc of docxCases) {
        const res = await page.request.post("/api/export/docx", {
          data: {
            seriesId: s.id,
            kind: dc.kind,
            pageSize: dc.pageSize,
            pageCount: dc.pageCount,
            mode: dc.mode,
            fileName: "Nadia_Rahimi",
            content: REAL_USER_CONTENT,
          },
        });
        if (!res.ok()) {
          manifest.errors.push(`DOCX ${dc.tag}: HTTP ${res.status()} ${await res.text()}`);
          continue;
        }
        const buf = await res.body();
        const outPath = path.join(DOCX_DIR, `${dc.tag}.docx`);
        fs.writeFileSync(outPath, buf);
        manifest.docxs.push({ ...dc, seriesId: s.id, path: outPath });
      }

      // --- C) REAL ZIP BUNDLE EXPORT (/api/export/bundle) ---
      const zres = await page.request.post("/api/export/bundle", {
        data: {
          seriesId: s.id,
          pageSize: "A4",
          pageCount: s.maxP,
          fileName: "Nadia_Rahimi",
          content: REAL_USER_CONTENT,
        },
      });
      if (!zres.ok()) {
        manifest.errors.push(`ZIP s${s.id}: HTTP ${zres.status()} ${await zres.text()}`);
      } else {
        const zbuf = await zres.body();
        const zpath = path.join(ZIP_DIR, `s${s.id}-bundle.zip`);
        fs.writeFileSync(zpath, zbuf);
        manifest.zips.push({ seriesId: s.id, path: zpath });
      }
    }
  } finally {
    fs.writeFileSync(path.join(OUT_ROOT, "manifest.json"), JSON.stringify(manifest, null, 2));
    await ctx.close();
  }
});
