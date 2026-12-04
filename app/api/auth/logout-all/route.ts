import { NextRequest, NextResponse } from "next/server";
import { clearSessionCookie, requireSessionUser, revokeAllUserSessions } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const revokedCount = await revokeAllUserSessions(auth.user.id);
    const res = NextResponse.json({ ok: true, revokedCount });
    clearSessionCookie(res, req);
    return res;
  } catch (err) {
    console.error("[auth/logout-all]", err);
    return NextResponse.json({ error: "Failed to revoke sessions" }, { status: 500 });
  }
}
