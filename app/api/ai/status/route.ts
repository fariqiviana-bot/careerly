import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/server/auth";
import { getAiStatus } from "@/lib/server/ai-client";
import { getUserEntitlements } from "@/lib/server/entitlements";

export const runtime = "nodejs";

export async function GET() {
  const auth = await requireSessionUser();
  if (!auth.ok) return auth.response;
  const st = getAiStatus();
  const ent = getUserEntitlements(auth.user);
  return NextResponse.json(
    {
      configured: st.configured,
      modeLabel: st.modeLabel,
      plan: ent.plan,
      aiAllowed: ent.can.aiWriting,
      aiWordsQuota: ent.aiWordsQuota,
      aiWordsLeft: ent.aiWordsLeft,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}
