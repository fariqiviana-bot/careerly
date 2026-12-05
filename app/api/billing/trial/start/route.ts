import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { requireSessionUser, toPublicUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { getUserEntitlements, startTrial, userToBillingAccount } from "@/lib/server/entitlements";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const rl = await enforceRateLimit(req, {
      scope: "billing:trial",
      limit: 5,
      windowMs: 60_000,
      keySuffix: auth.user.id,
    });
    if (!rl.ok) return rl.response;

    const currentEnt = getUserEntitlements(auth.user);
    if (currentEnt.plan === "pro") {
      return NextResponse.json({ error: "Account already has an active Pro subscription" }, { status: 409 });
    }
    if (auth.user.trialStartedAt) {
      return NextResponse.json(
        { error: "Your one-time 7-day free trial has already been used." },
        { status: 409 }
      );
    }

    const now = Date.now();
    const nextAcc = startTrial(userToBillingAccount(auth.user), now);
    const updated = await prisma.user.update({
      where: { id: auth.user.id },
      data: {
        plan: "trial",
        trialStartedAt: new Date(nextAcc.trialStartedAt!),
        trialEndsAt: new Date(nextAcc.trialEndsAt!),
        aiWordsUsed: 0,
        aiQuotaResetAt: new Date(nextAcc.trialEndsAt!),
      },
    });

    return NextResponse.json(
      {
        ok: true,
        user: toPublicUser(updated),
        entitlements: getUserEntitlements(updated),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[POST /api/billing/trial/start]", err);
    return NextResponse.json({ error: "Could not start free trial" }, { status: 500 });
  }
}
