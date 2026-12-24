import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import {
  clearSessionCookie,
  consumeOneTimeAuthToken,
  hashPassword,
  revokeAllUserSessions,
} from "@/lib/server/auth";
import { enforceRateLimit, resetRateLimit } from "@/lib/server/rate-limit";
import { revokeAllUserMcpCredentials } from "@/lib/server/mcp-auth";

export const runtime = "nodejs";

const ResetSchema = z.object({
  token: z.string().trim().min(32).max(256),
  password: z.string().min(8, "New password must be at least 8 characters").max(128),
});

export async function POST(req: NextRequest) {
  try {
    const rl = await enforceRateLimit(req, { scope: "auth:reset", limit: 10, windowMs: 15 * 60_000 });
    if (!rl.ok) return rl.response;

    const body = await req.json().catch(() => null);
    const parsed = ResetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid password reset payload" },
        { status: 400 }
      );
    }

    const consumed = await consumeOneTimeAuthToken(parsed.data.token, "password_reset");
    if (!consumed.ok) {
      return NextResponse.json({ error: consumed.reason }, { status: 400 });
    }

    const updatedUser = await prisma.user.update({
      where: { id: consumed.userId },
      data: { passwordHash: await hashPassword(parsed.data.password) },
      select: { email: true },
    });

    await resetRateLimit(`login:acct:${updatedUser.email.toLowerCase()}`).catch(() => {});
    const revokedSessions = await revokeAllUserSessions(consumed.userId);
    const mcpRevoked = await revokeAllUserMcpCredentials(consumed.userId);
    const res = NextResponse.json(
      {
        ok: true,
        revokedSessions,
        revokedMcpTokens: mcpRevoked.revokedTokens,
        message: "Password updated. Please sign in with your new password.",
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
    clearSessionCookie(res, req);
    return res;
  } catch (err) {
    console.error("[auth/reset-password]", err);
    return NextResponse.json({ error: "Could not reset password" }, { status: 500 });
  }
}
