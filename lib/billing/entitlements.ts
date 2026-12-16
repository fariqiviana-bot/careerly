/**
 * FARNAVI - ENTITLEMENTS (provider-agnostic).
 * No Stripe / Paddle import here. A payment provider only has to produce
 * { plan, proUntil / entitlementExpiresAt }. Swap providers later without touching any UI.
 *
 * Trial model: 7 days, NO card, started BY THE USER at the first Pro wall.
 * On expiry -> downgrade to free. Editing is NEVER locked.
 */
import { FEATURES, PRO_FEATURE_IDS } from "./features";
import type { FeatureId, PlanId } from "./features";
import { FREE_PDF_BRANDING } from "./branding";
import type { BrandingSpec } from "./branding";

export const TRIAL_DAYS = 7;
export const AI_WORDS: Record<PlanId, number> = { free: 0, trial: 2000, pro: 20000 };
export const PDF_WATERMARK_ON_FREE_TEMPLATES = false;

const PRO_SKU_VALUES = new Set(["pro", "monthly_pro", "yearly_pro", "pass_30d", "pass_90d"]);
const PASS_30D_TRANSLATE_REASON =
  "Resume translation is included with the 90-day Pass and Monthly Pro.";

export type Account = {
  plan: PlanId | string;
  trialStartedAt: string | null;
  trialEndsAt: string | null;
  proUntil: string | null;
  entitlementExpiresAt?: string | null;
  aiWordsUsed: number;
};

export const freeAccount = (): Account => ({
  plan: "free",
  trialStartedAt: null,
  trialEndsAt: null,
  proUntil: null,
  entitlementExpiresAt: null,
  aiWordsUsed: 0,
});

const ts = (v: string | null | undefined): number => (v ? Date.parse(v) : NaN);

/** Server clock is authoritative. `now` is injected so this stays pure/testable. */
export function effectivePlan(a: Account, now: number): PlanId {
  const raw = String(a.plan || "free").trim().toLowerCase();
  const entExp = ts(a.entitlementExpiresAt);
  const proExp = ts(a.proUntil);

  if (PRO_SKU_VALUES.has(raw)) {
    const end = !Number.isNaN(entExp) ? entExp : proExp;
    return Number.isNaN(end) || end > now ? "pro" : "free";
  }
  if (!Number.isNaN(entExp) && entExp > now) {
    return "pro";
  }
  if (raw === "trial") {
    const end = ts(a.trialEndsAt);
    return !Number.isNaN(end) && end > now ? "trial" : "free";
  }
  return "free";
}

export function startTrial(a: Account, now: number): Account {
  if (a.trialStartedAt) return a; // one trial per account, ever
  const end = now + TRIAL_DAYS * 86400000;
  return {
    ...a,
    plan: "trial",
    trialStartedAt: new Date(now).toISOString(),
    trialEndsAt: new Date(end).toISOString(),
  };
}

export function trialDaysLeft(a: Account, now: number): number {
  const end = ts(a.trialEndsAt);
  if (Number.isNaN(end) || end <= now) return 0;
  return Math.ceil((end - now) / 86400000);
}

/** Show the amber banner at T-3 and T-1 (Enhancv's early, explicit warning). */
export function trialBanner(a: Account, now: number): { show: boolean; daysLeft: number } {
  const d = trialDaysLeft(a, now);
  return { show: effectivePlan(a, now) === "trial" && d <= 3, daysLeft: d };
}

export type Entitlements = {
  tier: "free" | "pro";
  plan: PlanId;
  can: Record<FeatureId, boolean>;
  aiWordsQuota: number;
  aiWordsLeft: number;
  pdfBranding: BrandingSpec | null;
  sharePageBranded: boolean;
  lockedFeatures: FeatureId[];
  reasonFor: (id: FeatureId) => string;
};

export function resolveEntitlements(
  a: Account,
  now: number,
  opts?: { pdfWatermarkOnFreeTemplates?: boolean }
): Entitlements {
  const rawSku = String(a.plan || "free").trim().toLowerCase();
  const plan = effectivePlan(a, now);
  const isPro = plan === "pro" || plan === "trial";
  const can = {} as Record<FeatureId, boolean>;
  for (const id of Object.keys(FEATURES) as FeatureId[]) {
    can[id] = FEATURES[id].minPlan === "free" ? true : isPro;
  }
  if (plan === "pro" && rawSku === "pass_30d") {
    can.translate = false;
  }
  const watermarkEnabled = opts?.pdfWatermarkOnFreeTemplates ?? PDF_WATERMARK_ON_FREE_TEMPLATES;
  const quota = AI_WORDS[plan];
  return {
    tier: isPro ? "pro" : "free",
    plan,
    can,
    aiWordsQuota: quota,
    aiWordsLeft: Math.max(0, quota - a.aiWordsUsed),
    pdfBranding: !isPro && watermarkEnabled ? FREE_PDF_BRANDING : null,
    sharePageBranded: !isPro,
    lockedFeatures: PRO_FEATURE_IDS.filter((id) => !can[id]),
    reasonFor: (id) => {
      if (id === "translate" && rawSku === "pass_30d") {
        return PASS_30D_TRANSLATE_REASON;
      }
      return FEATURES[id].reason;
    },
  };
}
