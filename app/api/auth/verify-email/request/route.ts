import { NextRequest, NextResponse } from "next/server";
import { createOneTimeAuthToken, EMAIL_VERIFY_TTL_MS, requireSessionUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { getAppBaseUrl, sendTransactionalEmail } from "@/lib/server/mailer";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;
    if (auth.user.emailVerifiedAt) {
      return NextResponse.json({ ok: true, alreadyVerified: true });
    }

    const rl = await enforceRateLimit(req, {
      scope: "auth:verify-req",
      limit: 5,
      windowMs: 15 * 60_000,
      keySuffix: auth.user.id,
    });
    if (!rl.ok) return rl.response;

    const { rawToken } = await createOneTimeAuthToken(auth.user.id, "email_verify", EMAIL_VERIFY_TTL_MS);
    const verifyUrl = `${getAppBaseUrl(req)}/login?verify=${encodeURIComponent(rawToken)}`;

    await sendTransactionalEmail({
      to: auth.user.email,
      subject: "Verify your Farnavi email address",
      text: `Confirm your email address by visiting: ${verifyUrl}`,
      html: `<p>Please verify your email address:</p><p><a href="${verifyUrl}">Verify Email</a> (valid for 24 hours).</p>`,
    });

    return NextResponse.json({ ok: true, message: "Verification email sent." });
  } catch (err) {
    console.error("[auth/verify-email/request]", err);
    return NextResponse.json({ error: "Could not send verification email" }, { status: 500 });
  }
}
