import { NextResponse } from "next/server";
import type { Prisma, User } from "@prisma/client";
import {
  FREE_MAX_RESUMES,
  FREE_MAX_COVER_LETTERS,
  FREE_MAX_DOCUMENTS,
  FREE_AI_REWRITES_LIMIT,
  FREE_SEMANTIC_AUDITS_LIMIT,
  FREE_VISION_IMPORTS_LIMIT,
  PRO_VISION_IMPORTS_MONTHLY_LIMIT,
  PDF_WATERMARK_ON_FREE_TEMPLATES,
} from "@/lib/billing/plan-policy";
import {
  AI_WORDS,
  resolveEntitlements,
  startTrial,
  trialDaysLeft,
  type Account,
  type Entitlements,
  type FeatureId,
} from "@/lib/billing";
import { normalizePlan } from "@/lib/server/auth";
import { withKeyLock } from "@/lib/server/concurrency";
import { prisma } from "@/lib/server/prisma";

export type EntitlementTier = "free" | "pro";
export type PaywallErrorCode = "PAYWALL_FEATURE_LOCKED" | "PAYWALL_LIMIT_REACHED";

export interface EntitlementOverrides {
  features?: Partial<Record<FeatureId, boolean>>;
  limits?: {
    maxResumes?: number;
    maxCoverLetters?: number;
    freeAiRewrites?: number;
    freeSemanticAudits?: number;
    freeVisionImports?: number;
  };
  pdfWatermarkOnFreeTemplates?: boolean;
  requireVerifiedEmailForFreeVision?: boolean;
}

export const FREE_SERIES_IDS = new Set(["11", "12", "14"]);
export const PRO_SERIES_IDS = new Set(["2", "3", "4", "22", "24"]);

export {
  FREE_MAX_RESUMES,
  FREE_MAX_COVER_LETTERS,
  FREE_MAX_DOCUMENTS,
  FREE_AI_REWRITES_LIMIT,
  FREE_SEMANTIC_AUDITS_LIMIT,
  FREE_VISION_IMPORTS_LIMIT,
  PRO_VISION_IMPORTS_MONTHLY_LIMIT,
  PDF_WATERMARK_ON_FREE_TEMPLATES,
};

export const ENTITLEMENT_POLICY = {
  pdfWatermarkOnFreeTemplates: PDF_WATERMARK_ON_FREE_TEMPLATES,
  get requireVerifiedEmailForFreeVision(): boolean {
    return process.env.REQUIRE_VERIFIED_EMAIL_FOR_FREE_VISION === "true";
  },
  free: {
    maxResumes: FREE_MAX_RESUMES,
    maxCoverLetters: FREE_MAX_COVER_LETTERS,
    aiRewrites: FREE_AI_REWRITES_LIMIT,
    semanticAudits: FREE_SEMANTIC_AUDITS_LIMIT,
    visionImports: FREE_VISION_IMPORTS_LIMIT,
    aiDailyIpLimit: 15,
    visionDailyIpLimit: 6,
  },
  pro: {
    aiWordsPerCycle: AI_WORDS.pro,
    trialAiWordsPerCycle: AI_WORDS.trial,
    visionImportsPerMonth: PRO_VISION_IMPORTS_MONTHLY_LIMIT,
  },
} as const;

const PRO_SKU_SET = new Set(["pro", "monthly_pro", "yearly_pro", "pass_30d", "pass_90d"]);

export function safeJsonParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw || typeof raw !== "string") return fallback;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

export function getUserEntitlementOverrides(user: Pick<User, "entitlementOverridesJson">): EntitlementOverrides {
  return safeJsonParse<EntitlementOverrides>(user.entitlementOverridesJson, {});
}

export function getEffectiveEntitlementExpiry(
  user: Pick<User, "plan" | "entitlementExpiresAt" | "proUntil" | "trialEndsAt">
): Date | null {
  const rawPlan = String(user.plan || "free").trim().toLowerCase();
  if (user.entitlementExpiresAt) return user.entitlementExpiresAt;
  if (PRO_SKU_SET.has(rawPlan) && user.proUntil) return user.proUntil;
  if (rawPlan === "trial" && user.trialEndsAt) return user.trialEndsAt;
  if (user.proUntil) return user.proUntil;
  return null;
}

export function userToBillingAccount(user: User): Account {
  const effectiveExpiry = user.entitlementExpiresAt ?? user.proUntil;
  const rawPlan = String(user.plan || "free").trim().toLowerCase();
  const preservedPlan = PRO_SKU_SET.has(rawPlan) ? rawPlan : normalizePlan(rawPlan);
  return {
    plan: preservedPlan,
    trialStartedAt: user.trialStartedAt ? user.trialStartedAt.toISOString() : null,
    trialEndsAt: user.trialEndsAt ? user.trialEndsAt.toISOString() : null,
    proUntil: user.proUntil ? user.proUntil.toISOString() : null,
    entitlementExpiresAt: effectiveExpiry ? effectiveExpiry.toISOString() : null,
    aiWordsUsed: user.aiWordsUsed ?? 0,
  };
}

export function getUserEntitlements(user: User, now = Date.now()): Entitlements {
  const overrides = getUserEntitlementOverrides(user);
  const watermarkFlag =
    typeof overrides.pdfWatermarkOnFreeTemplates === "boolean"
      ? overrides.pdfWatermarkOnFreeTemplates
      : ENTITLEMENT_POLICY.pdfWatermarkOnFreeTemplates;

  const base = resolveEntitlements(userToBillingAccount(user), now, {
    pdfWatermarkOnFreeTemplates: watermarkFlag,
  });

  if (overrides.features && typeof overrides.features === "object") {
    const can = { ...base.can };
    for (const [k, v] of Object.entries(overrides.features)) {
      if (k in can && typeof v === "boolean") {
        can[k as FeatureId] = v;
      }
    }
    return {
      ...base,
      can,
      lockedFeatures: (Object.keys(can) as FeatureId[]).filter((id) => !can[id]),
    };
  }

  return base;
}

export function getEffectiveTier(user: User, now = Date.now()): EntitlementTier {
  return getUserEntitlements(user, now).tier;
}

export function isProSeries(seriesId: string | undefined | null): boolean {
  if (!seriesId) return false;
  return PRO_SERIES_IDS.has(String(seriesId).trim());
}

export function shouldShowFreePdfBranding(user: User, now = Date.now()): boolean {
  const ent = getUserEntitlements(user, now);
  return ent.pdfBranding !== null;
}

export function getUserLimits(user: Pick<User, "entitlementOverridesJson">) {
  const ov = getUserEntitlementOverrides(user).limits || {};
  return {
    maxResumes:
      typeof ov.maxResumes === "number" && ov.maxResumes >= 0
        ? Math.floor(ov.maxResumes)
        : ENTITLEMENT_POLICY.free.maxResumes,
    maxCoverLetters:
      typeof ov.maxCoverLetters === "number" && ov.maxCoverLetters >= 0
        ? Math.floor(ov.maxCoverLetters)
        : ENTITLEMENT_POLICY.free.maxCoverLetters,
    freeAiRewrites:
      typeof ov.freeAiRewrites === "number" && ov.freeAiRewrites >= 0
        ? Math.floor(ov.freeAiRewrites)
        : ENTITLEMENT_POLICY.free.aiRewrites,
    freeSemanticAudits:
      typeof ov.freeSemanticAudits === "number" && ov.freeSemanticAudits >= 0
        ? Math.floor(ov.freeSemanticAudits)
        : ENTITLEMENT_POLICY.free.semanticAudits,
    freeVisionImports:
      typeof ov.freeVisionImports === "number" && ov.freeVisionImports >= 0
        ? Math.floor(ov.freeVisionImports)
        : ENTITLEMENT_POLICY.free.visionImports,
  };
}

export type ClaimTrialOutcome =
  | { ok: true; user: User; entitlements: Entitlements }
  | { ok: false; status: 404 | 409; error: string; count: 0 };

/**
 * Atomic, lock-guarded one-time 7-day trial claim using conditional updateMany.
 * Prevents concurrent race conditions from granting or resetting multiple trials.
 */
export async function claimOneTimeTrial(
  userId: string,
  now = Date.now()
): Promise<ClaimTrialOutcome> {
  return withKeyLock(`billing-trial:${userId}`, async () => {
    const freshUser = await prisma.user.findUnique({ where: { id: userId } });
    if (!freshUser) {
      return { ok: false, status: 404, error: "Account not found.", count: 0 };
    }

    const currentEnt = getUserEntitlements(freshUser, now);
    if (currentEnt.plan === "pro") {
      return {
        ok: false,
        status: 409,
        error: "Account already has an active Pro subscription",
        count: 0,
      };
    }

    const nextAcc = startTrial(userToBillingAccount(freshUser), now);
    if (!nextAcc.trialStartedAt || !nextAcc.trialEndsAt) {
      return {
        ok: false,
        status: 409,
        error: "Your one-time 7-day free trial has already been used.",
        count: 0,
      };
    }

    const trialStartDate = new Date(nextAcc.trialStartedAt);
    const trialEndDate = new Date(nextAcc.trialEndsAt);

    const claimed = await prisma.user.updateMany({
      where: { id: userId, trialStartedAt: null },
      data: {
        plan: "trial",
        trialStartedAt: trialStartDate,
        trialEndsAt: trialEndDate,
        aiWordsUsed: 0,
        aiQuotaResetAt: trialEndDate,
      },
    });

    if (claimed.count !== 1) {
      return {
        ok: false,
        status: 409,
        error: "Your one-time 7-day free trial has already been used.",
        count: 0,
      };
    }

    const updated = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    return {
      ok: true,
      user: updated,
      entitlements: getUserEntitlements(updated, now),
    };
  });
}

export function buildPaywallResponse(params: {
  code: PaywallErrorCode;
  feature: FeatureId | string;
  reason: string;
  extra?: Record<string, any>;
}): NextResponse {
  return NextResponse.json(
    {
      error: params.reason,
      code: params.code,
      feature: params.feature,
      upgradeUrl: "/pricing",
      ...(params.extra || {}),
    },
    { status: 403, headers: { "Cache-Control": "no-store" } }
  );
}

/** Backwards-compatible helper routed to standard PAYWALL_FEATURE_LOCKED / PAYWALL_LIMIT_REACHED codes. */
export function buildProRequiredResponse(
  feature: FeatureId,
  reason: string,
  extra?: Record<string, any>
): NextResponse {
  const requestedCode =
    extra?.code === "PAYWALL_LIMIT_REACHED" ? "PAYWALL_LIMIT_REACHED" : "PAYWALL_FEATURE_LOCKED";
  const rest = { ...(extra || {}) };
  delete rest.code;
  return buildPaywallResponse({
    code: requestedCode,
    feature,
    reason,
    extra: rest,
  });
}

/**
 * Standard feature gate: returns 403 PAYWALL_FEATURE_LOCKED if user's effective tier lacks `feature`.
 */
export function assertFeature(
  user: User,
  feature: FeatureId,
  opts?: { reason?: string; extra?: Record<string, any> }
): { ok: true; entitlements: Entitlements } | { ok: false; response: NextResponse } {
  const ent = getUserEntitlements(user);
  if (!ent.can[feature]) {
    return {
      ok: false,
      response: buildPaywallResponse({
        code: "PAYWALL_FEATURE_LOCKED",
        feature,
        reason: opts?.reason || ent.reasonFor(feature),
        extra: {
          tier: ent.tier,
          plan: ent.plan,
          canStartTrial: !user.trialStartedAt,
          ...(opts?.extra || {}),
        },
      }),
    };
  }
  return { ok: true, entitlements: ent };
}

/**
 * Standard numeric limit gate: returns 403 PAYWALL_LIMIT_REACHED when `current >= limit`.
 */
export function assertLimit(params: {
  current: number;
  limit: number;
  limitKey: string;
  reason: string;
  feature?: FeatureId | string;
  extra?: Record<string, any>;
}): { ok: true } | { ok: false; response: NextResponse } {
  if (params.current >= params.limit) {
    return {
      ok: false,
      response: buildPaywallResponse({
        code: "PAYWALL_LIMIT_REACHED",
        feature: params.feature || params.limitKey,
        reason: params.reason,
        extra: {
          limitKey: params.limitKey,
          limit: params.limit,
          current: params.current,
          ...(params.extra || {}),
        },
      }),
    };
  }
  return { ok: true };
}

export function requireEntitlement(
  user: User,
  feature: FeatureId
): { ok: true; entitlements: Entitlements } | { ok: false; response: NextResponse } {
  return assertFeature(user, feature);
}

/**
 * Enforces Free tier document caps inside an active transaction + lock:
 * - Max 1 active resume (type = "resume" / "tailored")
 * - Max 1 active cover letter (type = "cover")
 * Never blocks editing or downloading existing grandfathered documents.
 */
export async function assertFreeDocumentCapInTx(
  tx: Prisma.TransactionClient,
  user: User,
  docType: string
): Promise<{ ok: true } | { ok: false; response: NextResponse }> {
  const ent = getUserEntitlements(user);
  if (ent.tier === "pro") return { ok: true };

  const limits = getUserLimits(user);
  const normalizedType = String(docType || "resume").trim().toLowerCase();

  if (normalizedType === "cover") {
    const current = await tx.document.count({
      where: { userId: user.id, deletedAt: null, type: "cover" },
    });
    return assertLimit({
      current,
      limit: limits.maxCoverLetters,
      limitKey: "maxCoverLetters",
      feature: "coverLetters",
      reason: `Free plan supports up to ${limits.maxCoverLetters} active cover letter. Upgrade to Pro for unlimited cover letters.`,
      extra: {
        tier: ent.tier,
        plan: ent.plan,
        documentType: "cover",
        canStartTrial: !user.trialStartedAt,
      },
    });
  }

  if (normalizedType === "resume" || normalizedType === "tailored") {
    const current = await tx.document.count({
      where: {
        userId: user.id,
        deletedAt: null,
        type: { in: ["resume", "tailored"] },
      },
    });
    return assertLimit({
      current,
      limit: limits.maxResumes,
      limitKey: "maxResumes",
      feature: "resumes",
      reason: `Free plan supports up to ${limits.maxResumes} active resume. Upgrade to Pro for unlimited resumes.`,
      extra: {
        tier: ent.tier,
        plan: ent.plan,
        documentType: "resume",
        canStartTrial: !user.trialStartedAt,
      },
    });
  }

  return { ok: true };
}

export function buildEntitlementsPayload(user: User, now = Date.now()) {
  const ent = getUserEntitlements(user, now);
  const acc = userToBillingAccount(user);
  const limits = getUserLimits(user);
  const overrides = getUserEntitlementOverrides(user);
  const effectiveExpiry = getEffectiveEntitlementExpiry(user);

  const rewritesUsed = user.freeAiRewritesUsed ?? 0;
  const auditsUsed = user.freeSemanticAuditsUsed ?? 0;
  const visionUsed = user.freeVisionImportsUsed ?? 0;

  return {
    tier: ent.tier,
    plan: ent.plan,
    sku: String(user.plan || "free").trim().toLowerCase(),
    entitlementExpiresAt: effectiveExpiry ? effectiveExpiry.toISOString() : null,
    proUntil: user.proUntil ? user.proUntil.toISOString() : null,
    can: ent.can,
    lockedFeatures: ent.lockedFeatures,
    aiWordsQuota: ent.aiWordsQuota,
    aiWordsLeft: ent.aiWordsLeft,
    trialDaysLeft: trialDaysLeft(acc, now),
    canStartTrial: !user.trialStartedAt,
    freeCredits: {
      aiRewrites: {
        used: rewritesUsed,
        limit: limits.freeAiRewrites,
        remaining: Math.max(0, limits.freeAiRewrites - rewritesUsed),
      },
      semanticAudits: {
        used: auditsUsed,
        limit: limits.freeSemanticAudits,
        remaining: Math.max(0, limits.freeSemanticAudits - auditsUsed),
      },
      visionImports: {
        used: visionUsed,
        limit: limits.freeVisionImports,
        remaining: Math.max(0, limits.freeVisionImports - visionUsed),
      },
    },
    policy: {
      pdfWatermarkOnFreeTemplates:
        typeof overrides.pdfWatermarkOnFreeTemplates === "boolean"
          ? overrides.pdfWatermarkOnFreeTemplates
          : ENTITLEMENT_POLICY.pdfWatermarkOnFreeTemplates,
      requireVerifiedEmailForFreeVision:
        typeof overrides.requireVerifiedEmailForFreeVision === "boolean"
          ? overrides.requireVerifiedEmailForFreeVision
          : ENTITLEMENT_POLICY.requireVerifiedEmailForFreeVision,
    },
    proQuotas: {
      visionImportsMonthly: {
        used: user.proVisionImportsUsed ?? 0,
        limit: PRO_VISION_IMPORTS_MONTHLY_LIMIT,
        remaining: Math.max(0, PRO_VISION_IMPORTS_MONTHLY_LIMIT - (user.proVisionImportsUsed ?? 0)),
        resetAt: user.proVisionQuotaResetAt ? user.proVisionQuotaResetAt.toISOString() : null,
      },
    },
    limits: {
      maxResumes: limits.maxResumes,
      maxCoverLetters: limits.maxCoverLetters,
      freeMaxResumes: limits.maxResumes,
      freeMaxCoverLetters: limits.maxCoverLetters,
      freeMaxDocuments: limits.maxResumes + limits.maxCoverLetters,
      freeSeriesIds: Array.from(FREE_SERIES_IDS),
      proSeriesIds: Array.from(PRO_SERIES_IDS),
    },
  };
}

export function buildEntitlementsResponse(user: User, now = Date.now()): NextResponse {
  return NextResponse.json(buildEntitlementsPayload(user, now), {
    headers: { "Cache-Control": "no-store" },
  });
}

export { AI_WORDS, startTrial, trialDaysLeft };
