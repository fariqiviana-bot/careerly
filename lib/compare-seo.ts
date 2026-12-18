import {
  FREE_AI_REWRITES_LIMIT,
  FREE_MAX_COVER_LETTERS,
  FREE_MAX_RESUMES,
  FREE_SEMANTIC_AUDITS_LIMIT,
  FREE_TEMPLATE_COUNT,
  FREE_VISION_IMPORTS_LIMIT,
  PDF_WATERMARK_ON_FREE_TEMPLATES,
  PLAN_PRICING,
  PRO_AI_WORDS_FORMATTED,
  TOTAL_TEMPLATE_COUNT,
  TRIAL_DAYS,
} from "@/lib/billing/plan-policy";

export interface CompareRow {
  criterion: string;
  farnavi: string;
  competitor: string;
}

export interface CompareFaq {
  question: string;
  answer: string;
}

export interface CompareEntry {
  slug: string;
  competitorName: string;
  seoTitle: string;
  seoDescription: string;
  headline: string;
  subheadline: string;
  competitorPricingSummary: string;
  whereCompetitorShines: string[];
  whereFarnaviWins: string[];
  comparisonRows: CompareRow[];
  faqs: CompareFaq[];
  verifiedDateLabel: "December 2026";
}

export const VERIFIED_DATE_LABEL = "December 2026" as const;

export const FARNAVI_PRICING_LINE = `Free ($${PLAN_PRICING.freeUsd}), Monthly Pro ($${PLAN_PRICING.monthlyProUsd}/mo, 1-click cancel), or one-time ${PLAN_PRICING.pass30dDays}-Day ($${PLAN_PRICING.pass30dUsd}) & ${PLAN_PRICING.pass90dDays}-Day ($${PLAN_PRICING.pass90dUsd}) Passes that never auto-renew`;

const FARNAVI_FREE_EXPORT = PDF_WATERMARK_ON_FREE_TEMPLATES
  ? `PDF export on ${FREE_TEMPLATE_COUNT} ATS templates (footer attribution)`
  : `Watermark-free Vector PDF on ${FREE_TEMPLATE_COUNT} ATS templates (no credit card)`;

const FARNAVI_FREE_QUOTA = `${FREE_MAX_RESUMES} active resume, ${FREE_MAX_COVER_LETTERS} cover letter, ${FREE_AI_REWRITES_LIMIT} AI rewrites, ${FREE_SEMANTIC_AUDITS_LIMIT} semantic JD scans, ${FREE_VISION_IMPORTS_LIMIT} Vision PDF imports`;

const FARNAVI_REFUND_LINE = `${PLAN_PRICING.refundWindowDays}-day refund window + 1-click cancellation in Settings`;

const FARNAVI_EXPORT_PARITY = `Native 1:1 MS Word (.docx) + Vector PDF + TXT across all ${TOTAL_TEMPLATE_COUNT} templates (A4 & US Letter)`;

const FARNAVI_AI_GUARD = `Fact-locked AI (${PRO_AI_WORDS_FORMATTED} words/cycle on Pro) + Interview Defensibility Sheet`;

const FARNAVI_XRAY = "Zero-login ATS Raw-Text X-Ray (/ats-xray) with 100% unblurred blockers";

export const COMPARE_ENTRIES: CompareEntry[] = [
  {
    slug: "farnavi-vs-zety",
    competitorName: "Zety",
    seoTitle: "Farnavi vs Zety (2026): Pricing, Word .docx Parity & Honest ATS Check",
    seoDescription: `Compare Farnavi vs Zety on transparent pricing ($${PLAN_PRICING.monthlyProUsd}/mo or non-renewing Passes vs 4-week recurring trials), watermark-free free PDFs, native Word (.docx) parity, and zero-login ATS X-Ray.`,
    headline: "Farnavi vs Zety: Transparent Passes vs. 4-Week Recurring Trials",
    subheadline:
      "Zety offers a polished guided wizard, but its 14-day paid trial converts into 4-week recurring billing (13 charges/year). Farnavi gives you watermark-free free PDFs and one-time Job Hunt Passes that never auto-renew.",
    competitorPricingSummary:
      "14-day $2.95 trial converting to recurring 4-week billing ($25.95–$29.95 every 4 weeks / 13 charges per year); styled exports gated behind paywall.",
    whereCompetitorShines: [
      "Friendly step-by-step guided wizard with pre-written bullet suggestions for first-time resume writers.",
      "Large catalog of stylized templates and quick cover letter pairing inside one flow.",
      "Helpful inline grammar and phrasing prompts during initial drafting.",
    ],
    whereFarnaviWins: [
      `Zero billing traps: choose Free ($${PLAN_PRICING.freeUsd}), Monthly Pro ($${PLAN_PRICING.monthlyProUsd}/mo), or one-time ${PLAN_PRICING.pass30dDays}-Day ($${PLAN_PRICING.pass30dUsd}) / ${PLAN_PRICING.pass90dDays}-Day ($${PLAN_PRICING.pass90dUsd}) Passes that never auto-renew.`,
      `No download ambush: ${FARNAVI_FREE_EXPORT}.`,
      "Zero-login ATS Raw-Text X-Ray (/ats-xray) shows the exact reading-order text Workday and Greenhouse parse.",
      "Fact-locked AI tailoring with an Interview Defensibility Sheet so no metrics are fabricated.",
    ],
    comparisonRows: [
      {
        criterion: "Pricing & Billing Model",
        farnavi: FARNAVI_PRICING_LINE,
        competitor: "14-day $2.95 trial converting to $25.95–$29.95 every 4 weeks (13x/year)",
      },
      {
        criterion: "Free Export Reality",
        farnavi: FARNAVI_FREE_EXPORT,
        competitor: "Plain TXT only on free; styled PDF/DOCX require paid trial or plan",
      },
      {
        criterion: "Word (.docx) & PDF Parity",
        farnavi: FARNAVI_EXPORT_PARITY,
        competitor: "PDF & DOCX on paid plans; formatting can shift in Word",
      },
      {
        criterion: "Public ATS Raw-Text X-Ray",
        farnavi: FARNAVI_XRAY,
        competitor: "No zero-login raw-text ATS parser inspection",
      },
      {
        criterion: "AI Honesty & Provenance",
        farnavi: FARNAVI_AI_GUARD,
        competitor: "Generic pre-written bullet templates without fact-guard provenance",
      },
      {
        criterion: "Cancellation & Refund",
        farnavi: FARNAVI_REFUND_LINE,
        competitor: "Recurring 4-week cycle; cancellation required before trial ends",
      },
    ],
    faqs: [
      {
        question: "Does Farnavi auto-renew like Zety's 4-week trial?",
        answer: `No. Farnavi's ${PLAN_PRICING.pass30dDays}-Day Pass ($${PLAN_PRICING.pass30dUsd}) and ${PLAN_PRICING.pass90dDays}-Day Pass ($${PLAN_PRICING.pass90dUsd}) are one-time purchases that never auto-renew. Monthly Pro ($${PLAN_PRICING.monthlyProUsd}/mo) includes a ${TRIAL_DAYS}-day trial, 1-click cancellation in Settings, and a ${PLAN_PRICING.refundWindowDays}-day refund window.`,
      },
      {
        question: "Can I export a styled PDF on Farnavi without entering a credit card?",
        answer: `Yes. Farnavi includes ${FARNAVI_FREE_EXPORT}, plus free no-login .docx sample files on /templates.`,
      },
      {
        question: "How does Farnavi's ATS check differ from Zety's score?",
        answer:
          "Farnavi's /ats-xray lets you upload a PDF, DOCX, or TXT with zero login and inspect the exact raw reading-order text ATS parsers extract—with zero blurred blockers.",
      },
    ],
    verifiedDateLabel: VERIFIED_DATE_LABEL,
  },
  {
    slug: "farnavi-vs-resume-io",
    competitorName: "Resume.io",
    seoTitle: "Farnavi vs Resume.io (2026): Free PDF Export, Word .docx & Pricing",
    seoDescription: `Compare Farnavi vs Resume.io: watermark-free free PDFs vs TXT-only free tier, non-renewing Passes ($${PLAN_PRICING.pass30dUsd}/$${PLAN_PRICING.pass90dUsd}) vs 4-week billing, and fact-locked AI.`,
    headline: "Farnavi vs Resume.io: Clean Free PDFs Without 4-Week Auto-Renewal",
    subheadline:
      "Resume.io delivers crisp visual polish, but limits free exports to plain TXT and converts its 7-day $2.95 trial into 4-week recurring charges. Farnavi ships watermark-free free PDFs and honest one-time Passes.",
    competitorPricingSummary:
      "7-day $2.95 trial converting to recurring 4-week billing ($24.95–$29.95 every 4 weeks); free tier restricted to plain TXT export.",
    whereCompetitorShines: [
      "Clean, modern visual templates with fast real-time preview inside the editor.",
      "Polished onboarding flow and built-in job search tracker.",
      "Strong multi-language template support for European markets.",
    ],
    whereFarnaviWins: [
      `Free tier actually exports styled PDFs: ${FARNAVI_FREE_EXPORT} (instead of plain TXT only).`,
      `Predictable pricing: ${FARNAVI_PRICING_LINE}.`,
      "Zero-login ATS Raw-Text X-Ray (/ats-xray) plus native A4 & US Letter Word (.docx) parity.",
      "Every AI tailoring suggestion is anchored by Fact-Guard and paired with an Interview Defensibility Sheet.",
    ],
    comparisonRows: [
      {
        criterion: "Pricing & Billing Model",
        farnavi: FARNAVI_PRICING_LINE,
        competitor: "7-day $2.95 trial converting to $24.95–$29.95 every 4 weeks",
      },
      {
        criterion: "Free Export Format",
        farnavi: FARNAVI_FREE_EXPORT,
        competitor: "Plain TXT file only on free tier",
      },
      {
        criterion: "Word (.docx) & A4/Letter",
        farnavi: FARNAVI_EXPORT_PARITY,
        competitor: "DOCX & PDF gated behind paid plan",
      },
      {
        criterion: "ATS Parse Verification",
        farnavi: FARNAVI_XRAY,
        competitor: "Basic checklist; no zero-login raw-text ATS parser view",
      },
      {
        criterion: "Fact-Locked AI Tailoring",
        farnavi: FARNAVI_AI_GUARD,
        competitor: "Standard AI summary/bullet prompts without defensibility sheet",
      },
      {
        criterion: "Free Tier Allowance",
        farnavi: FARNAVI_FREE_QUOTA,
        competitor: "1 resume, plain TXT download only",
      },
    ],
    faqs: [
      {
        question: "Why switch from Resume.io to Farnavi?",
        answer: `If you want a watermark-free PDF on the free tier, native 1:1 Word (.docx) export, or a one-time ${PLAN_PRICING.pass30dDays}-day ($${PLAN_PRICING.pass30dUsd}) / ${PLAN_PRICING.pass90dDays}-day ($${PLAN_PRICING.pass90dUsd}) Pass that never auto-renews, Farnavi removes the 4-week trial cycle.`,
      },
      {
        question: "Does Farnavi support both A4 and US Letter like Resume.io?",
        answer: `Yes. All ${TOTAL_TEMPLATE_COUNT} Farnavi templates support native A4 and US Letter across PDF, Word (.docx), and matching cover letters.`,
      },
      {
        question: "Can I test Farnavi's ATS parser before signing up?",
        answer:
          "Yes. Visit /ats-xray to upload any PDF, DOCX, or TXT file with zero login and see the exact reading-order text stream.",
      },
    ],
    verifiedDateLabel: VERIFIED_DATE_LABEL,
  },
  {
    slug: "farnavi-vs-jobscan",
    competitorName: "Jobscan",
    seoTitle: "Farnavi vs Jobscan (2026): No-Login ATS X-Ray, Full Studio & Pricing",
    seoDescription: `Compare Farnavi vs Jobscan: zero-login ATS Raw-Text X-Ray + full resume builder starting at $${PLAN_PRICING.freeUsd} ($${PLAN_PRICING.monthlyProUsd}/mo Pro, ${PLAN_PRICING.refundWindowDays}-day refund) vs $49.95/mo.`,
    headline: "Farnavi vs Jobscan: Zero-Login ATS X-Ray + Full Studio at a Fraction of the Cost",
    subheadline:
      "Jobscan built a deep keyword-matching database, but costs $49.95/mo, gates its checker behind login, and enforces a strict 2-day refund window with a 3.5% fee. Farnavi pairs a free no-login ATS X-Ray with a complete honest resume Studio.",
    competitorPricingSummary:
      "$49.95/mo (or quarterly billing); login-gated ATS checker; strict 2-day refund window with a 3.5% processing fee.",
    whereCompetitorShines: [
      "Established keyword-matching database tailored to specific enterprise ATS vendors.",
      "Dedicated LinkedIn profile optimization scanner alongside resume matching.",
      "Helpful side-by-side hard-skill frequency comparisons for keyword-heavy roles.",
    ],
    whereFarnaviWins: [
      "Zero-login ATS Raw-Text X-Ray (/ats-xray): inspect exact extracted reading-order text and unblurred blockers immediately.",
      `Transparent pricing: ${FARNAVI_PRICING_LINE}—with a ${PLAN_PRICING.refundWindowDays}-day refund window and zero processing-fee penalties.`,
      `Complete Resume Studio included: ${FARNAVI_EXPORT_PARITY}.`,
      "Fact-Guard prevents fabricated metrics and generates a live Interview Defensibility Sheet for every tailored edit.",
    ],
    comparisonRows: [
      {
        criterion: "Pricing",
        farnavi: FARNAVI_PRICING_LINE,
        competitor: "$49.95/mo (or discounted quarterly subscription)",
      },
      {
        criterion: "No-Login ATS Inspection",
        farnavi: FARNAVI_XRAY,
        competitor: "Login required before viewing full scan results",
      },
      {
        criterion: "Refund Policy",
        farnavi: FARNAVI_REFUND_LINE,
        competitor: "2-day refund window with 3.5% processing fee",
      },
      {
        criterion: "Built-In Resume Builder & .docx",
        farnavi: FARNAVI_EXPORT_PARITY,
        competitor: "Primarily a scanner; secondary builder with limited layout parity",
      },
      {
        criterion: "Hallucination & Interview Guard",
        farnavi: FARNAVI_AI_GUARD,
        competitor: "Keyword gap lists without fact-locked interview defense scripts",
      },
      {
        criterion: "Free Tier Allowance",
        farnavi: FARNAVI_FREE_QUOTA,
        competitor: "Limited free match scans behind account signup",
      },
    ],
    faqs: [
      {
        question: "Do I need an account to run an ATS scan on Farnavi?",
        answer:
          "No. Farnavi's /ats-xray and /checker run deterministic ATS parsing and JD keyword checks with zero login and zero blurred blockers.",
      },
      {
        question: "How does Farnavi's refund policy compare to Jobscan's?",
        answer: `Farnavi provides a full ${PLAN_PRICING.refundWindowDays}-day refund window with 1-click cancellation in Settings—no 2-day cutoff and no 3.5% fee.`,
      },
      {
        question: "Can Farnavi both scan AND edit my resume in Word (.docx) and PDF?",
        answer:
          "Yes. One click on 'Fix Automatically in Studio' carries your /ats-xray scan straight into Farnavi's editor with native PDF and Word (.docx) export.",
      },
    ],
    verifiedDateLabel: VERIFIED_DATE_LABEL,
  },
  {
    slug: "farnavi-vs-teal",
    competitorName: "Teal",
    seoTitle: "Farnavi vs Teal (2026): Pricing Transparency, ATS Layouts & Fact-Guard AI",
    seoDescription: `Compare Farnavi vs Teal: upfront $${PLAN_PRICING.monthlyProUsd}/mo Pro & non-renewing Passes vs $29/mo ($9/wk), strict single-column free ATS templates, and Interview Defensibility Sheets.`,
    headline: "Farnavi vs Teal: Upfront Pricing, Strict ATS Layouts & Fact-Locked AI",
    subheadline:
      "Teal offers a strong Chrome job-tracker extension, but charges $29/mo ($9/wk) and mixes two-column layouts into its free templates. Farnavi keeps pricing upfront, defaults free templates to 100/100 single-column ATS, and grounds every AI rewrite.",
    competitorPricingSummary:
      "$29/mo ($9/week recurring); top-nav pricing often de-emphasized; free templates include two-column layouts.",
    whereCompetitorShines: [
      "Mature Chrome extension for clipping jobs across LinkedIn, Indeed, and Greenhouse.",
      "Clean Kanban-style job application tracker and contact notes.",
      "Modular resume bullet library for reusing experience across applications.",
    ],
    whereFarnaviWins: [
      `Upfront, lower pricing: ${FARNAVI_PRICING_LINE} (vs $29/mo or $9/wk).`,
      `All ${FREE_TEMPLATE_COUNT} free Farnavi templates are 100/100 single-column ATS layouts with watermark-free PDF export.`,
      "Fact-locked AI tailoring with an Interview Defensibility Sheet—so AI never invents metrics you cannot defend.",
      "Zero-login ATS Raw-Text X-Ray (/ats-xray) and validated native Word (.docx) export.",
    ],
    comparisonRows: [
      {
        criterion: "Pricing",
        farnavi: FARNAVI_PRICING_LINE,
        competitor: "$29/mo (or $9/week recurring)",
      },
      {
        criterion: "Free ATS Template Discipline",
        farnavi: `${FREE_TEMPLATE_COUNT} single-column 100/100 ATS templates (${FARNAVI_FREE_EXPORT})`,
        competitor: "Free templates include 2-column layouts that can scramble legacy ATS",
      },
      {
        criterion: "Word (.docx) Parity",
        farnavi: FARNAVI_EXPORT_PARITY,
        competitor: "PDF-first builder; limited native Word layout parity",
      },
      {
        criterion: "AI Fact-Guard & Defense Sheet",
        farnavi: FARNAVI_AI_GUARD,
        competitor: "LLM bullet rewrites without fact-guard provenance or defense sheet",
      },
      {
        criterion: "Public ATS Raw-Text X-Ray",
        farnavi: FARNAVI_XRAY,
        competitor: "Login-gated resume matcher inside workspace",
      },
      {
        criterion: "Pricing Transparency",
        farnavi: "Direct /pricing link in header & app shell + one-time non-renewing Passes",
        competitor: "Weekly/monthly recurring plans; pricing less prominent in top nav",
      },
    ],
    faqs: [
      {
        question: "How much can I save with Farnavi compared to Teal+?",
        answer: `Farnavi's ${PLAN_PRICING.pass90dDays}-Day Job Hunt Pass is a one-time $${PLAN_PRICING.pass90dUsd} purchase (never auto-renews) and Monthly Pro is $${PLAN_PRICING.monthlyProUsd}/mo—less than half of Teal's $29/mo recurring plan.`,
      },
      {
        question: "Does Farnavi prevent AI from fabricating resume metrics?",
        answer:
          "Yes. Farnavi's Fact-Guard verifies every tailored suggestion against your source resume, flags any unverified numbers with explicit placeholders, and builds an Interview Defensibility Sheet.",
      },
      {
        question: "Does Farnavi include a job tracker?",
        answer:
          "Yes. Farnavi includes an integrated Job Tracker and Job Clipper that feeds job descriptions straight into Studio tailoring.",
      },
    ],
    verifiedDateLabel: VERIFIED_DATE_LABEL,
  },
  {
    slug: "farnavi-vs-enhancv",
    competitorName: "Enhancv",
    seoTitle: "Farnavi vs Enhancv (2026): Native Word .docx, Zero Watermarks & Pricing",
    seoDescription: `Compare Farnavi vs Enhancv: native MS Word (.docx) + watermark-free free PDFs + $${PLAN_PRICING.monthlyProUsd}/mo Pro vs $39/mo ($69/qtr) with no native .docx export.`,
    headline: "Farnavi vs Enhancv: Native Word (.docx), Zero Free Watermarks & Fair Pricing",
    subheadline:
      "Enhancv offers empathetic onboarding and rich layout controls, but costs $39/mo ($69/quarter), offers no native Word (.docx) export, and adds branding to free exports. Farnavi delivers 1:1 Word + PDF parity and watermark-free free PDFs.",
    competitorPricingSummary:
      "$39/mo ($69/quarter), 7-day cardless trial; no native .docx Word export; free tier includes branding/watermark; version history gated.",
    whereCompetitorShines: [
      "Warm, empathetic onboarding experience and interactive layout customization controls.",
      "Distinctive visual sections (e.g., Life Philosophy, My Time) suited for creative portfolios.",
      "7-day cardless trial to explore editor layouts before committing.",
    ],
    whereFarnaviWins: [
      `Native Word (.docx) export: ${FARNAVI_EXPORT_PARITY} (Enhancv does not export native .docx).`,
      `Zero free PDF watermark: ${FARNAVI_FREE_EXPORT}.`,
      `Much lower, non-trapping pricing: ${FARNAVI_PRICING_LINE} (vs $39/mo or $69/quarter).`,
      "Unblurred zero-login ATS Raw-Text X-Ray (/ats-xray) and Fact-Guard Interview Defensibility Sheets.",
    ],
    comparisonRows: [
      {
        criterion: "Pricing",
        farnavi: FARNAVI_PRICING_LINE,
        competitor: "$39/mo or $69/quarter (7-day cardless trial)",
      },
      {
        criterion: "Native MS Word (.docx) Export",
        farnavi: FARNAVI_EXPORT_PARITY,
        competitor: "No native .docx export (PDF / TXT only)",
      },
      {
        criterion: "Free PDF Watermark",
        farnavi: FARNAVI_FREE_EXPORT,
        competitor: "Free exports include Enhancv branding/watermark",
      },
      {
        criterion: "Unblurred ATS Checker",
        farnavi: FARNAVI_XRAY,
        competitor: "Some deep audit checks gated behind Pro",
      },
      {
        criterion: "Fact-Locked AI & Defense Sheet",
        farnavi: FARNAVI_AI_GUARD,
        competitor: "AI content assistant without fact-guard provenance sheet",
      },
      {
        criterion: "Version Backups",
        farnavi: "Automatic pre-tailor version backups & restore inside Studio",
        competitor: "Version history gated behind paid tier",
      },
    ],
    faqs: [
      {
        question: "Why does native Word (.docx) export matter when comparing Farnavi and Enhancv?",
        answer:
          "Many staffing agencies, executive recruiters, and legacy ATS portals explicitly request an editable .docx file. Farnavi ships true 1:1 Word (.docx) and PDF parity across all templates, while Enhancv does not offer native .docx export.",
      },
      {
        question: "Does Farnavi put a watermark on free PDFs?",
        answer: `No. ${FARNAVI_FREE_EXPORT}.`,
      },
      {
        question: "Are Farnavi's Job Hunt Passes cheaper than Enhancv's quarterly plan?",
        answer: `Yes. Farnavi's ${PLAN_PRICING.pass90dDays}-Day Job Hunt Pass is $${PLAN_PRICING.pass90dUsd} one-time (never auto-renews), compared to Enhancv's $69 recurring quarterly plan.`,
      },
    ],
    verifiedDateLabel: VERIFIED_DATE_LABEL,
  },
  {
    slug: "farnavi-vs-rezi",
    competitorName: "Rezi",
    seoTitle: "Farnavi vs Rezi (2026): Editorial Design, Fact-Locked AI & Pricing",
    seoDescription: `Compare Farnavi vs Rezi: Fact-Guard AI that never fabricates metrics, 100% unblurred ATS X-Ray, editorial Word/PDF templates, and $${PLAN_PRICING.monthlyProUsd}/mo Pro or non-renewing Passes vs $29/mo.`,
    headline: "Farnavi vs Rezi: Fact-Locked AI & Editorial Templates Without Locked Score Checks",
    subheadline:
      "Rezi pioneered structured ATS checklists and .docx SEO libraries, but costs $29/mo, locks 4 of its 27 Rezi Score checks behind Pro, and can hallucinate unverified metrics. Farnavi keeps every ATS check unblurred and fact-locks every AI rewrite.",
    competitorPricingSummary:
      "$29/mo, $57/3 months, or $149 Lifetime; free tier capped at 1 resume / 3 PDFs with no .docx or cover letter; 4 of 27 Rezi Score checks locked behind Pro.",
    whereCompetitorShines: [
      "Structured 27-point Rezi Score rubric focused specifically on ATS formatting hygiene.",
      "Extensive library of role-specific resume examples and .docx SEO resources.",
      "One-time $149 Lifetime tier option for long-term users.",
    ],
    whereFarnaviWins: [
      "Zero hallucinated metrics: Fact-Guard quarantines unverified numbers into explicit verification placeholders and generates an Interview Defensibility Sheet.",
      "100% unblurred ATS inspection: zero locked checks—inspect the exact raw reading-order text at /ats-xray with zero login.",
      `Richer free tier: includes ${FREE_MAX_COVER_LETTERS} cover letter, ${FREE_AI_REWRITES_LIMIT} AI rewrites, ${FREE_SEMANTIC_AUDITS_LIMIT} semantic JD scans, and watermark-free PDFs on ${FREE_TEMPLATE_COUNT} editorial templates.`,
      `Lower short-term cost: ${FARNAVI_PRICING_LINE} (vs $29/mo or $57/3mo).`,
    ],
    comparisonRows: [
      {
        criterion: "Pricing",
        farnavi: FARNAVI_PRICING_LINE,
        competitor: "$29/mo, $57/3 months, or $149 Lifetime",
      },
      {
        criterion: "AI Hallucination Protection",
        farnavi: FARNAVI_AI_GUARD,
        competitor: "LLM bullet writer without source-fact quarantine or defense sheet",
      },
      {
        criterion: "ATS Score Transparency",
        farnavi: FARNAVI_XRAY,
        competitor: "4 of 27 Rezi Score checks locked behind Pro paywall",
      },
      {
        criterion: "Free Tier Scope",
        farnavi: FARNAVI_FREE_QUOTA,
        competitor: "1 resume, 3 PDF downloads, no cover letter, no .docx",
      },
      {
        criterion: "Template Design & Word Parity",
        farnavi: FARNAVI_EXPORT_PARITY,
        competitor: "Minimalist utilitarian templates; Word export requires Pro",
      },
      {
        criterion: "No-Login .docx Samples",
        farnavi: `All ${TOTAL_TEMPLATE_COUNT} templates include validated free no-login .docx samples on /templates`,
        competitor: "Builder exports require signup + Pro plan",
      },
    ],
    faqs: [
      {
        question: "How does Farnavi prevent fabricated metrics compared to Rezi?",
        answer:
          "Farnavi runs every AI tailoring proposal through Fact-Guard (ai-fact-guard), replacing any number not found in your source resume with explicit placeholders like [X%] and explaining every edit in an Interview Defensibility Sheet.",
      },
      {
        question: "Does Farnavi lock ATS score checks behind Pro like Rezi?",
        answer:
          "No. Every ATS parse check, subscore, and blocker on /ats-xray and /checker is 100% unblurred—even without logging in.",
      },
      {
        question: "How does Farnavi's 90-day cost compare to Rezi's 3-month plan?",
        answer: `Farnavi's ${PLAN_PRICING.pass90dDays}-Day Job Hunt Pass is $${PLAN_PRICING.pass90dUsd} one-time (never auto-renews), compared to Rezi's $57 quarterly plan.`,
      },
    ],
    verifiedDateLabel: VERIFIED_DATE_LABEL,
  },
  {
    slug: "farnavi-vs-flowcv",
    competitorName: "FlowCV",
    seoTitle: "Farnavi vs FlowCV (2026): Native Word .docx, ATS X-Ray & Honest AI",
    seoDescription: `Compare Farnavi vs FlowCV: both offer watermark-free free PDFs and ${PLAN_PRICING.refundWindowDays}-day refunds, while Farnavi adds native Word (.docx) export, zero-login ATS X-Ray, and fact-locked AI tailoring.`,
    headline: "Farnavi vs FlowCV: Adding Native Word (.docx), ATS X-Ray & Fact-Locked AI",
    subheadline:
      "FlowCV is respected for its instant lag-free editor, clean pricing, and watermark-free free PDF—but offers no native Word (.docx) or TXT export, no ATS checker, and gates downloads behind login. Farnavi keeps that same pricing honesty while adding .docx parity and ATS X-Ray.",
    competitorPricingSummary:
      "$19/mo, $12/mo quarterly, or $5/mo annual; 1 free watermark-free PDF & 14-day refund; no native .docx/TXT export, no ATS checker, login required on download.",
    whereCompetitorShines: [
      "Fast, lag-free browser editor with granular spacing, typography, and layout controls.",
      "Clean, honest pricing page with 1 free watermark-free PDF and a 14-day refund policy.",
      "Affordable annual plan ($5/mo billed annually) for users who only need PDF export.",
    ],
    whereFarnaviWins: [
      `True native MS Word (.docx) + PDF + TXT export: ${FARNAVI_EXPORT_PARITY} (FlowCV is PDF-only).`,
      "Built-in zero-login ATS Raw-Text X-Ray (/ats-xray) and unblurred JD keyword checker (/checker).",
      "Fact-locked AI tailoring + Interview Defensibility Sheet so you can tailor honestly for every application.",
      `One-time non-renewing Job Hunt Passes ($${PLAN_PRICING.pass30dUsd} for ${PLAN_PRICING.pass30dDays} days / $${PLAN_PRICING.pass90dUsd} for ${PLAN_PRICING.pass90dDays} days) alongside $${PLAN_PRICING.monthlyProUsd}/mo Pro—plus free no-login .docx samples.`,
    ],
    comparisonRows: [
      {
        criterion: "Pricing & Passes",
        farnavi: FARNAVI_PRICING_LINE,
        competitor: "$19/mo monthly, $12/mo quarterly, $5/mo annual (recurring)",
      },
      {
        criterion: "Free PDF & Refund Honesty",
        farnavi: `${FARNAVI_FREE_EXPORT}; ${FARNAVI_REFUND_LINE}`,
        competitor: "1 free watermark-free PDF; 14-day refund policy",
      },
      {
        criterion: "Native Word (.docx) & TXT Export",
        farnavi: FARNAVI_EXPORT_PARITY,
        competitor: "No native .docx or plain TXT export (PDF only)",
      },
      {
        criterion: "ATS Checker & Raw-Text X-Ray",
        farnavi: FARNAVI_XRAY,
        competitor: "No built-in ATS parser or JD keyword checker",
      },
      {
        criterion: "Fact-Locked AI Tailoring",
        farnavi: FARNAVI_AI_GUARD,
        competitor: "No fact-guarded tailoring or Interview Defensibility Sheet",
      },
      {
        criterion: "No-Login Free Samples",
        farnavi: `All ${TOTAL_TEMPLATE_COUNT} templates offer direct no-login .docx & .pdf sample downloads`,
        competitor: "Account signup required to download exported resume",
      },
    ],
    faqs: [
      {
        question: "When should I pick Farnavi over FlowCV?",
        answer:
          "Pick Farnavi whenever you need editable Microsoft Word (.docx) files for recruiters, want to verify how ATS parsers read your resume via /ats-xray, or want fact-locked AI job tailoring with an Interview Defensibility Sheet.",
      },
      {
        question: "Does Farnavi match FlowCV's watermark-free free PDF and refund window?",
        answer: `Yes. Farnavi offers ${FARNAVI_FREE_EXPORT} and a ${PLAN_PRICING.refundWindowDays}-day refund window—plus one-time Passes that never auto-renew.`,
      },
      {
        question: "Is Farnavi cheaper than FlowCV for a single-month job hunt?",
        answer: `Yes. Farnavi Monthly Pro is $${PLAN_PRICING.monthlyProUsd}/mo and a one-time ${PLAN_PRICING.pass30dDays}-Day Pass is $${PLAN_PRICING.pass30dUsd}, compared to FlowCV's $19/mo monthly plan.`,
      },
    ],
    verifiedDateLabel: VERIFIED_DATE_LABEL,
  },
];

export function getCompareBySlug(slug: string): CompareEntry | undefined {
  return COMPARE_ENTRIES.find((entry) => entry.slug === slug);
}
