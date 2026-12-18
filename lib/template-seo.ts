import { TEMPLATE_CATALOG, fileOf, previewOf, type Tpl } from "@/lib/template-catalog";
import {
  FREE_TEMPLATE_COUNT,
  PLAN_PRICING,
  TOTAL_TEMPLATE_COUNT,
} from "@/lib/billing/plan-policy";

export interface TemplateSeoEntry {
  id: string;
  slug: string;
  seoTitle: string;
  seoDescription: string;
  headline: string;
  subtitle: string;
  bestFor: string[];
  atsNote: string;
  whyFarnavi: string[];
}

export const TEMPLATE_SEO_ENTRIES: TemplateSeoEntry[] = [
  {
    id: "11",
    slug: "ivy-league-resume-template",
    seoTitle: "Ivy League Resume Template (Free Word .docx & PDF) | Farnavi",
    seoDescription:
      "Download the free Ivy League single-column ATS resume template in Word (.docx), PDF, and Google Docs (A4 & US Letter). 100/100 ATS parse score with Playfair Display & Merriweather typography.",
    headline: "Ivy League Resume Template",
    subtitle:
      "Classic single-column editorial structure engineered for finance, consulting, law, and senior corporate applications where clean ATS parsing is mandatory.",
    bestFor: ["Investment Banking & Finance", "Management Consulting", "Law & Policy", "Academic & Research"],
    atsNote:
      "100/100 ATS parse score. Strict single-column reading order with zero floating text boxes, tables, or photo slots—parsed cleanly by Workday, Greenhouse, Lever, and Taleo.",
    whyFarnavi: [
      `Free template ($${PLAN_PRICING.freeUsd}) with watermark-free PDF export in Studio—no credit card required.`,
      "Real selectable-text Word (.docx) and PDF files in both A4 and US Letter with matching cover letter and references.",
      "Zero-login .docx sample download right below so you can inspect the typography before opening Studio.",
    ],
  },
  {
    id: "12",
    slug: "single-column-resume-template",
    seoTitle: "Single Column ATS Resume Template (Free Word .docx & PDF) | Farnavi",
    seoDescription:
      "Download our free Single Column ATS resume template in Word (.docx) and PDF (A4 & US Letter). Built for 100/100 recruiter readability and deterministic ATS parsing.",
    headline: "Single Column Resume Template",
    subtitle:
      "Balanced single-column hierarchy pairing Libre Baskerville headings with Work Sans body copy for engineering, product, and operations candidates.",
    bestFor: ["Software Engineering", "Product Management", "Data & Analytics", "Operations & Strategy"],
    atsNote:
      "100/100 ATS parse score. Linear top-to-bottom section flow ensures recruiters and legacy ATS parsers extract every title, date, and metric in exact order.",
    whyFarnavi: [
      `One of ${FREE_TEMPLATE_COUNT} free Farnavi templates with clean PDF export and zero watermarks.`,
      "Includes 1-page and 2-page layouts plus matching cover letter and references in A4 and US Letter.",
      "Backed by Farnavi Fact-Guard tailoring and Interview Defensibility Sheets inside Studio.",
    ],
  },
  {
    id: "14",
    slug: "minimal-resume-template",
    seoTitle: "Minimal ATS Resume Template (Free Word .docx & PDF) | Farnavi",
    seoDescription:
      "Download the free Minimal resume template in Word (.docx) and PDF (A4 & US Letter). Crisp Poppins & Inter sans-serif typography with a 100/100 ATS parse rating.",
    headline: "Minimal Resume Template",
    subtitle:
      "Ultra-clean modern sans-serif single-column layout designed for tech, startup, UX, and marketing roles that value whitespace and effortless skimming.",
    bestFor: ["Tech & Startups", "UX & Product Design", "Growth & Marketing", "Early-Career & Graduates"],
    atsNote:
      "100/100 ATS parse score. Zero visual clutter, single-column structure, and standard section headings keep automated screening accuracy at maximum.",
    whyFarnavi: [
      `Completely free in Studio ($${PLAN_PRICING.freeUsd}) with watermark-free PDF downloads.`,
      "True Word (.docx) and PDF parity across A4 and US Letter—unlike builders that lock you out of native Word files.",
      "Instant one-click sample download with zero signup wall.",
    ],
  },
  {
    id: "2",
    slug: "executive-resume-template",
    seoTitle: "Executive Resume Template (Word .docx & PDF Sample) | Farnavi",
    seoDescription:
      "Preview and download the Executive two-column resume template sample in Word (.docx) and PDF (A4 & US Letter). Built for directors, VPs, and direct recruiter submissions.",
    headline: "Executive Resume Template",
    subtitle:
      "Authoritative two-column leadership layout pairing Libre Baskerville with Rubik to organize board impact, core competencies, and multi-page career history.",
    bestFor: ["VP & C-Suite Leadership", "Directors & Principals", "Direct Recruiter Outreach", "Board & Advisory Roles"],
    atsNote:
      "65/100 ATS parse score (visual-first two-column layout). Ideal for direct hiring-manager emails, LinkedIn applications, and executive search; for strict legacy portals like Workday or Taleo, pair with one of our 100/100 single-column ATS templates.",
    whyFarnavi: [
      `Included in Pro ($${PLAN_PRICING.monthlyProUsd}/mo) and non-renewing Job Hunt Passes ($${PLAN_PRICING.pass30dUsd} / $${PLAN_PRICING.pass90dUsd}) across all ${TOTAL_TEMPLATE_COUNT} templates.`,
      "Supports 1-page, 2-page, and 3-page executive CVs plus matching cover letter and references.",
      "Free static .docx sample download available immediately with zero login.",
    ],
  },
  {
    id: "3",
    slug: "elegant-resume-template",
    seoTitle: "Elegant Resume Template (Word .docx & PDF Sample) | Farnavi",
    seoDescription:
      "Download the Elegant two-column resume template sample in Word (.docx) and PDF (A4 & US Letter). Refined Playfair Display & Open Sans styling for editorial, brand, and client-facing roles.",
    headline: "Elegant Resume Template",
    subtitle:
      "Refined serif-accented two-column layout crafted for brand leaders, consultants, and client-facing professionals who want calm editorial presence.",
    bestFor: ["Brand & Communications", "Luxury & Retail Leadership", "Client Advisory", "Creative Direction"],
    atsNote:
      "65/100 ATS parse score (two-column visual layout). Excels for portfolio reviews and direct recruiter sends; if applying through older automated ATS portals, verify your file with our free ATS Raw-Text X-Ray.",
    whyFarnavi: [
      `Full Studio editing and native Word (.docx) export unlocked with Pro ($${PLAN_PRICING.monthlyProUsd}/mo) or one-time Job Hunt Passes that never auto-renew.`,
      "Ships in 1, 2, and 3-page editions with matching cover letter and references in A4 & US Letter.",
      "Download the static .docx sample below without creating an account.",
    ],
  },
  {
    id: "4",
    slug: "double-column-resume-template",
    seoTitle: "Double Column Resume Template (Word .docx & PDF Sample) | Farnavi",
    seoDescription:
      "Download the Double Column resume template sample in Word (.docx) and PDF (A4 & US Letter). High-density two-column layout for technical specialists and multi-project histories.",
    headline: "Double Column Resume Template",
    subtitle:
      "Structured two-column information grid combining Source Sans 3 and Merriweather to display skills, certifications, and project impact side by side.",
    bestFor: ["Solutions Architects", "Project & Program Managers", "Technical Consultants", "Multi-Disciplinary Specialists"],
    atsNote:
      "55/100 ATS parse score (dense two-column grid). Designed for human reviewers and direct PDF/Word submissions; test with /ats-xray or switch to a single-column template in one click inside Studio when applying to legacy ATS portals.",
    whyFarnavi: [
      "Switch between two-column and 100/100 single-column ATS layouts in Studio without retyping a single bullet.",
      `Unlocked across all ${TOTAL_TEMPLATE_COUNT} templates via Monthly Pro or one-time ${PLAN_PRICING.pass30dDays}-day / ${PLAN_PRICING.pass90dDays}-day Job Hunt Passes.`,
      "Validated OOXML Word (.docx) sample ready for instant no-login download.",
    ],
  },
  {
    id: "22",
    slug: "photo-column-resume-template",
    seoTitle: "Photo Column Resume Template (Word .docx & PDF Sample) | Farnavi",
    seoDescription:
      "Download the Photo Column international CV template sample in Word (.docx) and PDF (A4 & US Letter). Clean two-column layout with dedicated headshot slot for European & global markets.",
    headline: "Photo Column Resume Template",
    subtitle:
      "International two-column CV with an integrated portrait frame, pairing Merriweather and Source Sans 3 for European, MENA, and APAC hiring norms.",
    bestFor: ["European & DACH Markets", "International Applications", "Hospitality & Client Relations", "Account Management"],
    atsNote:
      "60/100 ATS parse score (two-column layout with photo slot). Best suited for regions where CV photos are standard and direct recruiter submissions; avoid photo templates for US/UK/Canada automated ATS portals.",
    whyFarnavi: [
      "Native A4 and US Letter layouts with matching cover letter and references included.",
      `Transparent pricing: unlock all ${TOTAL_TEMPLATE_COUNT} templates with a one-time $${PLAN_PRICING.pass30dUsd} Pass that never auto-renews.`,
      "Free no-login .docx and .pdf sample files verified for clean Microsoft Word compatibility.",
    ],
  },
  {
    id: "24",
    slug: "modern-resume-template",
    seoTitle: "Modern Resume Template (Word .docx & PDF Sample) | Farnavi",
    seoDescription:
      "Download the Modern two-column resume template sample in Word (.docx) and PDF (A4 & US Letter). Contemporary Rubik & Inter design with optional headshot frame.",
    headline: "Modern Resume Template",
    subtitle:
      "Contemporary geometric sans-serif two-column layout built with Rubik and Inter for creative technologists, marketers, and international startup roles.",
    bestFor: ["Product & Growth Marketing", "Creative Technologists", "Design Leads", "International Startups"],
    atsNote:
      "55/100 ATS parse score (modern two-column design with photo). Built for visual impact with human hiring managers; when applying through automated corporate ATS portals, switch to Minimal or Single Column in one click inside Studio.",
    whyFarnavi: [
      "1:1 visual fidelity between live Studio preview, PDF export, and Word (.docx) sample files.",
      `Zero subscription traps: choose Monthly Pro ($${PLAN_PRICING.monthlyProUsd}/mo) or a one-time Job Hunt Pass ($${PLAN_PRICING.pass30dUsd} / $${PLAN_PRICING.pass90dUsd}).`,
      "Instant static .docx sample download below—no signup or credit card required.",
    ],
  },
];

export interface TemplateSeoWithCatalog {
  seo: TemplateSeoEntry;
  tpl: Tpl;
  primaryDocxA4Url: string;
  primaryDocxLetterUrl: string;
  primaryPdfA4Url: string;
  primaryPreviewUrl: string;
}

export function getTemplateSeoBySlug(slug: string): TemplateSeoEntry | undefined {
  return TEMPLATE_SEO_ENTRIES.find((e) => e.slug === slug);
}

export function getTemplateSeoById(id: string): TemplateSeoEntry | undefined {
  return TEMPLATE_SEO_ENTRIES.find((e) => e.id === id);
}

export function getTemplateSeoWithCatalogBySlug(slug: string): TemplateSeoWithCatalog | undefined {
  const seo = getTemplateSeoBySlug(slug);
  if (!seo) return undefined;
  const tpl = TEMPLATE_CATALOG.find((t) => t.id === seo.id);
  if (!tpl) return undefined;
  return {
    seo,
    tpl,
    primaryDocxA4Url: fileOf(tpl.id, "resume", "a4", "docx", 1)?.url || "",
    primaryDocxLetterUrl: fileOf(tpl.id, "resume", "letter", "docx", 1)?.url || "",
    primaryPdfA4Url: fileOf(tpl.id, "resume", "a4", "pdf", 1)?.url || "",
    primaryPreviewUrl: previewOf(tpl.id, "resume", 1, "a4"),
  };
}

export function getAllTemplateSeoWithCatalog(): TemplateSeoWithCatalog[] {
  return TEMPLATE_SEO_ENTRIES.map((seo) => getTemplateSeoWithCatalogBySlug(seo.slug)).filter(
    (item): item is TemplateSeoWithCatalog => Boolean(item)
  );
}
