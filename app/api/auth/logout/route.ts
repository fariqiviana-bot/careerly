import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/server/prisma";
import { clearSessionCookie, hashSessionToken, SESSION_COOKIE_NAME } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (rawToken) {
      const tokenHash = hashSessionToken(rawToken);
      await prisma.session.deleteMany({ where: { tokenHash } });
    }
    const res = NextResponse.json({ ok: true, authenticated: false });
    clearSessionCookie(res, req);
    return res;
  } catch (err) {
    console.error("[auth/logout]", err);
    const res = NextResponse.json({ ok: false, error: "Logout failed" }, { status: 500 });
    clearSessionCookie(res, req);
    return res;
  }
}
