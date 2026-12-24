import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { GOOGLE_STATE_COOKIE, shouldUseSecureCookie } from "@/lib/server/auth";
import { getAppBaseUrl } from "@/lib/server/mailer";
import { sanitizeNextRedirect } from "@/lib/safe-redirect";

export const runtime = "nodejs";


export async function GET(req: NextRequest) {
  const clientId = (process.env.GOOGLE_CLIENT_ID || "").trim();
  if (!clientId) {
    return NextResponse.redirect(new URL("/login?error=google_not_configured", getAppBaseUrl(req)));
  }

  const state = crypto.randomBytes(24).toString("hex");
  const redirectUri = `${getAppBaseUrl(req)}/api/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });

  const safeNext = sanitizeNextRedirect(req.nextUrl.searchParams.get("next"), "/dashboard");
  const res = NextResponse.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
  res.cookies.set(GOOGLE_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(req),
    path: "/",
    maxAge: 600,
  });
  res.cookies.set("fnv_oauth_next", safeNext, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(req),
    path: "/",
    maxAge: 600,
  });
  return res;
}
