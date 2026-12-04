import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import { consumeOneTimeAuthToken } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

const VerifySchema = z.object({
  token: z.string().trim().min(32).max(256),
});

export async function POST(req: NextRequest) {
  try {
    const rl = await enforceRateLimit(req, { scope: "auth:verify-confirm", limit: 15, windowMs: 15 * 60_000 });
    if (!rl.ok) return rl.response;

    const body = await req.json().catch(() => null);
    const parsed = VerifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid verification token" }, { status: 400 });
    }

    const consumed = await consumeOneTimeAuthToken(parsed.data.token, "email_verify");
    if (!consumed.ok) {
      return NextResponse.json({ error: consumed.reason }, { status: 400 });
    }

    await prisma.user.update({
      where: { id: consumed.userId },
      data: { emailVerifiedAt: new Date() },
    });

    return NextResponse.json({ ok: true, verified: true });
  } catch (err) {
    console.error("[auth/verify-email/confirm]", err);
    return NextResponse.json({ error: "Email verification failed" }, { status: 500 });
  }
}
