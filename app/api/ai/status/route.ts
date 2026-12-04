import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/server/auth";
import { getAiStatus } from "@/lib/server/ai-client";

export const runtime = "nodejs";

export async function GET() {
  const auth = await requireSessionUser();
  if (!auth.ok) return auth.response;
  const st = getAiStatus();
  return NextResponse.json(
    { configured: st.configured, modeLabel: st.modeLabel },
    { headers: { "Cache-Control": "no-store" } }
  );
}
