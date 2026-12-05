import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/server/auth";
import {
  FREE_MAX_DOCUMENTS,
  FREE_SERIES_IDS,
  getUserEntitlements,
  trialDaysLeft,
  userToBillingAccount,
} from "@/lib/server/entitlements";

export const runtime = "nodejs";

export async function GET() {
  const auth = await requireSessionUser();
  if (!auth.ok) return auth.response;

  const now = Date.now();
  const ent = getUserEntitlements(auth.user, now);
  const acc = userToBillingAccount(auth.user);

  return NextResponse.json(
    {
      plan: ent.plan,
      can: ent.can,
      lockedFeatures: ent.lockedFeatures,
      aiWordsQuota: ent.aiWordsQuota,
      aiWordsLeft: ent.aiWordsLeft,
      trialDaysLeft: trialDaysLeft(acc, now),
      canStartTrial: !auth.user.trialStartedAt,
      proUntil: auth.user.proUntil ? auth.user.proUntil.toISOString() : null,
      limits: {
        freeMaxDocuments: FREE_MAX_DOCUMENTS,
        freeSeriesIds: Array.from(FREE_SERIES_IDS),
      },
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
