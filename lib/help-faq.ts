import {
  FREE_AI_REWRITES_LIMIT,
  FREE_MAX_COVER_LETTERS,
  FREE_MAX_RESUMES,
  FREE_SEMANTIC_AUDITS_LIMIT,
  FREE_TEMPLATE_COUNT,
  FREE_VISION_IMPORTS_LIMIT,
  PLAN_PRICING,
  PRO_AI_WORDS_FORMATTED,
  TOTAL_TEMPLATE_COUNT,
  TRIAL_DAYS,
} from "@/lib/billing/plan-policy";

export interface HelpFaqItem {
  id: string;
  category: "Resumes & ATS" | "Billing & Passes" | "Jobs & Tailoring";
  question: string;
  answer: string;
}

export const HELP_FAQ_ITEMS: HelpFaqItem[] = [
  {
    id: "ats-templates",
    category: "Resumes & ATS",
    question: "Which Farnavi templates are ATS-friendly?",
    answer:
      `All ${TOTAL_TEMPLATE_COUNT} Farnavi templates export real selectable text in PDF and Word (.docx) with matching A4 and US Letter layouts. Single-column ATS layouts are tuned for legacy parsers like Workday and Taleo, while two-column layouts prioritize dense executive readability.`,
  },
  {
    id: "export-formats",
    category: "Resumes & ATS",
    question: "Can I export to PDF, Word (.docx), and A4 or US Letter?",
    answer:
      `Yes. Free accounts include clean PDF downloads with zero watermark on our ${FREE_TEMPLATE_COUNT} free templates (no credit card required). Pro and Job Hunt Passes unlock all ${TOTAL_TEMPLATE_COUNT} templates, Word (.docx) export, A4 and US Letter parity, and matching cover letters.`,
  },
  {
    id: "ats-xray-no-login",
    category: "Resumes & ATS",
    question: "How does the free ATS Raw-Text X-Ray work?",
    answer:
      "Upload a PDF, DOCX, or TXT resume at /ats-xray without creating an account. Farnavi extracts the exact reading-order text stream ATS parsers see, flags scanned image-only PDFs or column scrambles, and lists every blocker unblurred.",
  },
  {
    id: "import-resume",
    category: "Resumes & ATS",
    question: "How do I import my existing resume or LinkedIn PDF?",
    answer:
      `Upload any PDF, DOCX, or LinkedIn Save-to-PDF file in Studio or directly from /ats-xray. Free accounts include deterministic parsing plus ${FREE_VISION_IMPORTS_LIMIT} AI Vision PDF imports for complex layouts.`,
  },
  {
    id: "free-plan-limits",
    category: "Billing & Passes",
    question: "What is included in the Free plan?",
    answer:
      `The Free plan (${PLAN_PRICING.freeUsd}) includes ${FREE_MAX_RESUMES} active resume, ${FREE_MAX_COVER_LETTERS} active cover letter, ${FREE_TEMPLATE_COUNT} free templates with watermark-free PDF export, ${FREE_AI_REWRITES_LIMIT} AI bullet/summary rewrites, ${FREE_SEMANTIC_AUDITS_LIMIT} semantic job audits, and ${FREE_VISION_IMPORTS_LIMIT} Vision PDF imports.`,
  },
  {
    id: "passes-never-autorenew",
    category: "Billing & Passes",
    question: "Do Job Hunt Passes auto-renew?",
    answer:
      `No. Both the ${PLAN_PRICING.pass30dDays}-Day Job Hunt Pass (${PLAN_PRICING.pass30dUsd}) and ${PLAN_PRICING.pass90dDays}-Day Job Hunt Pass (${PLAN_PRICING.pass90dUsd}) are one-time purchases that never auto-renew. Monthly Pro (${PLAN_PRICING.monthlyProUsd}/mo) includes a ${TRIAL_DAYS}-day trial and 1-click cancellation in Settings.`,
  },
  {
    id: "delete-account",
    category: "Billing & Passes",
    question: "How do I export my data or delete my account?",
    answer:
      "Open Settings -> Account & Data to download a complete JSON archive of your documents and tracker records, or permanently delete your account and all stored files in one step.",
  },
  {
    id: "honest-tailoring",
    category: "Jobs & Tailoring",
    question: "How does Farnavi tailor my resume without fabricating experience?",
    answer:
      `Every tailoring diff is anchored to your source resume and checked by our Fact-Guard sanitizer. Unverified numbers are replaced with explicit verification placeholders, true missing skills are listed separately as honest gaps, and every tailored run includes an Interview Defensibility Sheet. Pro includes ${PRO_AI_WORDS_FORMATTED} AI words per billing cycle.`,
  },
  {
    id: "job-tracker",
    category: "Jobs & Tailoring",
    question: "How do the Job Tracker and Interview Prep tools work together?",
    answer:
      "Save roles to your Job Tracker board, clip job descriptions directly into Studio to generate grounded diffs, and practice STAR answers grounded in your tailored resume changes.",
  },
];

export const HELP_GUIDES = [
  {
    title: "How ATS Parsers Read Two-Column vs. Single-Column Resumes",
    href: "/ats-xray",
    summary: "Run a zero-login X-Ray scan to inspect your exact reading-order text stream.",
  },
  {
    title: "Choosing Between A4 and US Letter Resume Templates",
    href: "/templates",
    summary: "Browse all 8 recruiter-tested templates with live preview and static Word/PDF files.",
  },
  {
    title: "Honest Resume Tailoring & Interview Defensibility Guide",
    href: "/checker",
    summary: "Audit your resume against any job description with zero blurred paywall traps.",
  },
  {
    title: "Salary Offer Benchmarking & Negotiation Range Calculator",
    href: "/tools",
    summary: "Compare your base compensation offer against market bands before countering.",
  },
];
