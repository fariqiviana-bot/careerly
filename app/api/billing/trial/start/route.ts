import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser, toPublicUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { claimOneTimeTrial } from "@/lib/server/entitlements";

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

    const outcome = await claimOneTimeTrial(auth.user.id);
    if (!outcome.ok) {
      return NextResponse.json({ error: outcome.error }, { status: outcome.status });
    }

    return NextResponse.json(
      {
        ok: true,
        user: toPublicUser(outcome.user),
        entitlements: outcome.entitlements,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[POST /api/billing/trial/start]", err);
    return NextResponse.json({ error: "Could not start free trial" }, { status: 500 });
  }
}
