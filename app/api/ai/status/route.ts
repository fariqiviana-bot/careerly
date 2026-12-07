import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/server/auth";
import { getAiStatus } from "@/lib/server/ai-client";
import { buildEntitlementsPayload } from "@/lib/server/entitlements";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireSessionUser();
  if (!auth.ok) return auth.response;
  const st = getAiStatus();
  const ent = buildEntitlementsPayload(auth.user);
  return NextResponse.json(
    {
      configured: st.configured,
      provider: st.provider,
      model: st.model,
      models: st.models,
      modeLabel: st.modeLabel,
      tier: ent.tier,
      plan: ent.plan,
      aiAllowed: ent.can.aiWriting,
      aiWordsQuota: ent.aiWordsQuota,
      aiWordsLeft: ent.aiWordsLeft,
      freeCredits: ent.freeCredits,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}