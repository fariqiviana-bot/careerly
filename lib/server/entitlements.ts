import { NextResponse } from "next/server";
import type { User } from "@prisma/client";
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

export const FREE_MAX_DOCUMENTS = 3;
export const FREE_SERIES_IDS = new Set(["11", "12", "14"]);
export const PRO_SERIES_IDS = new Set(["2", "3", "4", "22", "24"]);

export function userToBillingAccount(user: User): Account {
  return {
    plan: normalizePlan(user.plan),
    trialStartedAt: user.trialStartedAt ? user.trialStartedAt.toISOString() : null,
    trialEndsAt: user.trialEndsAt ? user.trialEndsAt.toISOString() : null,
    proUntil: user.proUntil ? user.proUntil.toISOString() : null,
    aiWordsUsed: user.aiWordsUsed ?? 0,
  };
}

export function getUserEntitlements(user: User, now = Date.now()): Entitlements {
  return resolveEntitlements(userToBillingAccount(user), now);
}

export function isProSeries(seriesId: string | undefined | null): boolean {
  if (!seriesId) return false;
  return PRO_SERIES_IDS.has(String(seriesId).trim());
}

export function buildProRequiredResponse(feature: FeatureId, reason: string, extra?: Record<string, any>) {
  return NextResponse.json(
    {
      error: reason,
      code: "PRO_REQUIRED",
      feature,
      upgradeUrl: "/pricing",
      ...(extra || {}),
    },
    { status: 403, headers: { "Cache-Control": "no-store" } }
  );
}

export function requireEntitlement(
  user: User,
  feature: FeatureId
): { ok: true; entitlements: Entitlements } | { ok: false; response: NextResponse } {
  const ent = getUserEntitlements(user);
  if (!ent.can[feature]) {
    return {
      ok: false,
      response: buildProRequiredResponse(feature, ent.reasonFor(feature), {
        plan: ent.plan,
        canStartTrial: !user.trialStartedAt,
      }),
    };
  }
  return { ok: true, entitlements: ent };
}

export { AI_WORDS, startTrial, trialDaysLeft };
