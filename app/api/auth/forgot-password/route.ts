import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import { createOneTimeAuthToken, PASSWORD_RESET_TTL_MS } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { getAppBaseUrl, sendTransactionalEmail } from "@/lib/server/mailer";

export const runtime = "nodejs";

const ForgotSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address").max(160),
});

export async function POST(req: NextRequest) {
  try {
    const rl = await enforceRateLimit(req, { scope: "auth:forgot", limit: 6, windowMs: 15 * 60_000 });
    if (!rl.ok) return rl.response;

    const body = await req.json().catch(() => null);
    const parsed = ForgotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Please enter a valid email address" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });

    if (user) {
      const { rawToken } = await createOneTimeAuthToken(user.id, "password_reset", PASSWORD_RESET_TTL_MS);
      const resetUrl = `${getAppBaseUrl(req)}/login?reset=${encodeURIComponent(rawToken)}`;
      await sendTransactionalEmail({
        to: user.email,
        subject: "Reset your Farnavi password",
        text: `Use this one-time link within 15 minutes to reset your Farnavi password: ${resetUrl}`,
        html: `<p>You requested a password reset for your Farnavi account.</p><p><a href="${resetUrl}">Reset Password</a> (valid for 15 minutes, single-use).</p>`,
      });
    }

    return NextResponse.json(
      {
        ok: true,
        message: "If an account exists for that email, a password reset link has been sent (valid for 15 minutes).",
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[auth/forgot-password]", err);
    return NextResponse.json({ error: "Could not process password reset request" }, { status: 500 });
  }
}
