/**
 * FARNAVI - SINGLE-SOURCE PLAN POLICY & PRICING CONSTANTS.
 * Pure TypeScript (zero node:* or Prisma imports) so both server enforcement
 * and client marketing/app UI import the exact same numbers and policy flags.
 */

export type PlanId = "free" | "trial" | "pro";
export type BillingSku = "pass_30d" | "pass_90d" | "monthly_pro" | "yearly_pro";

export const PLAN_PRICING = {
  freeUsd: 0,
  monthlyProUsd: 12,
  pass30dUsd: 15,
  pass90dUsd: 39,
  pass30dDays: 30,
  pass90dDays: 90,
  refundWindowDays: 14,
} as const;

export const PASS_90D_MONTHLY_EQUIVALENT_USD = Math.round(
  PLAN_PRICING.pass90dUsd / (PLAN_PRICING.pass90dDays / 30)
);

export const FREE_MAX_RESUMES = 1;
export const FREE_MAX_COVER_LETTERS = 1;
/** Legacy combined constant retained for backwards compatibility (1 resume + 1 cover letter). */
export const FREE_MAX_DOCUMENTS = FREE_MAX_RESUMES + FREE_MAX_COVER_LETTERS;

export const FREE_TEMPLATE_COUNT = 3;
export const PRO_TEMPLATE_COUNT = 5;
export const TOTAL_TEMPLATE_COUNT = FREE_TEMPLATE_COUNT + PRO_TEMPLATE_COUNT;

export const FREE_AI_REWRITES_LIMIT = 5;
export const FREE_SEMANTIC_AUDITS_LIMIT = 3;
export const FREE_VISION_IMPORTS_LIMIT = 2;
export const FREE_BASIC_VERSION_RESTORE_LIMIT = 3;
export const PRO_VISION_IMPORTS_MONTHLY_LIMIT = 20;

export const TRIAL_DAYS = 7;
export const AI_WORDS: Record<PlanId, number> = {
  free: 0,
  trial: 2000,
  pro: 20000,
};

export const PDF_WATERMARK_ON_FREE_TEMPLATES = false as const;

export const PRO_AI_WORDS_FORMATTED = AI_WORDS.pro.toLocaleString("en-US");

export const FREE_PDF_WATERMARK_COPY = PDF_WATERMARK_ON_FREE_TEMPLATES
  ? `Free PDFs on the ${FREE_TEMPLATE_COUNT} Free ATS templates carry footer attribution.`
  : `Clean, watermark-free Vector PDF export on the ${FREE_TEMPLATE_COUNT} Free ATS templates.`;

export const REMOVE_BRANDING_COPY = PDF_WATERMARK_ON_FREE_TEMPLATES
  ? "Pro removes footer attribution from exported PDFs and public share links."
  : "Free PDFs are already watermark-free. Pro removes Farnavi branding from public share links.";

export const AI_WRITING_FEATURE_COPY = `Free includes ${FREE_AI_REWRITES_LIMIT} Bullet & Summary AI rewrites. Pro unlocks streaming AI Tailor, Cover Letter, Copilot, and ${PRO_AI_WORDS_FORMATTED} AI words/cycle.`;

export const JD_TARGETING_FEATURE_COPY = `Free includes ${FREE_SEMANTIC_AUDITS_LIMIT} semantic JD scans. Pro unlocks full job targeting and unlimited semantic scans.`;

export const FREE_LIMITS_SUMMARY = `${FREE_MAX_RESUMES} active resume, ${FREE_MAX_COVER_LETTERS} active cover letter, ${FREE_AI_REWRITES_LIMIT} free AI rewrites, ${FREE_SEMANTIC_AUDITS_LIMIT} semantic JD scans, and ${FREE_VISION_IMPORTS_LIMIT} Vision PDF imports`;
