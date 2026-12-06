import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import { attachSessionCookie, createSessionForUser, toPublicUser, verifyPassword } from "@/lib/server/auth";
import { checkRateLimit, enforceRateLimit, getClientIp, recordRateLimitHit, resetRateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

const LoginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

const LOGIN_MAX_FAILURES = 10;
const LOGIN_WINDOW_MS = 60_000;

export async function POST(req: NextRequest) {
  try {
    const ipRl = await enforceRateLimit(req, { scope: "auth:login:ip", limit: 30, windowMs: 60_000 });
    if (!ipRl.ok) return ipRl.response;

    const body = await req.json().catch(() => null);
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid login credentials" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const ip = getClientIp(req);
    const rlKey = `login:${ip}:${email}`;

    const rl = await checkRateLimit(rlKey, LOGIN_MAX_FAILURES, LOGIN_WINDOW_MS);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many failed login attempts. Please try again shortly." },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfterSec), "Cache-Control": "no-store" },
        }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !(await verifyPassword(parsed.data.password, user.passwordHash))) {
      await recordRateLimitHit(rlKey, LOGIN_WINDOW_MS);
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    await resetRateLimit(rlKey);
    const { token, expiresAt } = await createSessionForUser(user.id);
    const res = NextResponse.json({ authenticated: true, user: toPublicUser(user) }, { status: 200 });
    attachSessionCookie(res, token, expiresAt, req);
    return res;
  } catch (err) {
    console.error("[auth/login]", err);
    return NextResponse.json({ error: "Login failed" }, { status: 500 });
  }
}
