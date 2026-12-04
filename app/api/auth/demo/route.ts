import { NextRequest, NextResponse } from "next/server";
import {
  attachSessionCookie,
  createSessionForUser,
  getOrCreateDemoUser,
  isDemoAuthEnabled,
  toPublicUser,
} from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    if (!isDemoAuthEnabled()) {
      return NextResponse.json(
        { error: "Demo workspace login is disabled in production" },
        { status: 403 }
      );
    }

    const rl = await enforceRateLimit(req, { scope: "auth:demo", limit: 10, windowMs: 60_000 });
    if (!rl.ok) return rl.response;

    const user = await getOrCreateDemoUser();
    const { token, expiresAt } = await createSessionForUser(user.id);
    const res = NextResponse.json({ authenticated: true, demo: true, user: toPublicUser(user) });
    attachSessionCookie(res, token, expiresAt, req);
    return res;
  } catch (err) {
    console.error("[auth/demo]", err);
    return NextResponse.json({ error: "Could not open demo workspace" }, { status: 500 });
  }
}
