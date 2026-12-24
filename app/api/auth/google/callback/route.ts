import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/server/prisma";
import {
  attachSessionCookie,
  createSessionForUser,
  GOOGLE_STATE_COOKIE,
  revokeAllUserSessions,
  shouldUseSecureCookie,
} from "@/lib/server/auth";
import { getAppBaseUrl } from "@/lib/server/mailer";
import { revokeAllUserMcpCredentials } from "@/lib/server/mcp-auth";
import { sanitizeNextRedirect } from "@/lib/safe-redirect";
import { logger } from "@/lib/server/logger";

export const runtime = "nodejs";

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 10_000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function GET(req: NextRequest) {
  const baseUrl = getAppBaseUrl(req);
  const clientId = (process.env.GOOGLE_CLIENT_ID || "").trim();
  const clientSecret = (process.env.GOOGLE_CLIENT_SECRET || "").trim();
  if (!clientId || !clientSecret) {
    return NextResponse.redirect(new URL("/login?error=google_not_configured", baseUrl));
  }

  try {
    const code = req.nextUrl.searchParams.get("code") || "";
    const state = req.nextUrl.searchParams.get("state") || "";
    const cookieStore = await cookies();
    const expectedState = cookieStore.get(GOOGLE_STATE_COOKIE)?.value || "";

    if (!code || !state || !expectedState || state !== expectedState) {
      return NextResponse.redirect(new URL("/login?error=oauth_state_mismatch", baseUrl));
    }

    const tokenRes = await fetchWithTimeout("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${baseUrl}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });
    if (!tokenRes.ok) {
      return NextResponse.redirect(new URL("/login?error=oauth_token_exchange_failed", baseUrl));
    }
    const tokenData = await tokenRes.json();
    const accessToken = String(tokenData.access_token || "");
    if (!accessToken) {
      return NextResponse.redirect(new URL("/login?error=oauth_missing_token", baseUrl));
    }

    const userRes = await fetchWithTimeout("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!userRes.ok) {
      return NextResponse.redirect(new URL("/login?error=oauth_profile_failed", baseUrl));
    }
    const profile = await userRes.json();
    const email = String(profile.email || "").trim().toLowerCase();
    const googleId = String(profile.sub || "").trim();
    const name = String(profile.name || email.split("@")[0] || "Farnavi User").trim().slice(0, 80);
    if (!email || !googleId || profile.email_verified !== true) {
      return NextResponse.redirect(new URL("/login?error=oauth_unverified_email", baseUrl));
    }

    let user = await prisma.user.findFirst({ where: { OR: [{ googleId }, { email }] } });
    if (!user) {
      user = await prisma.user.create({
        data: { email, name, googleId, plan: "free", emailVerifiedAt: new Date() },
      });
    } else if (user.googleId && user.googleId !== googleId) {
      logger.warn("auth.google.id_conflict", { userId: user.id });
      return NextResponse.redirect(new URL("/login?error=oauth_account_conflict", baseUrl));
    } else {
      // Pre-Account Takeover defense: if an unverified password account existed for this email,
      // wipe its unverified password and revoke all prior sessions before attaching Google OAuth.
      const hadUnverifiedPassword = Boolean(user.passwordHash && !user.emailVerifiedAt && !user.googleId);
      if (hadUnverifiedPassword) {
        await revokeAllUserSessions(user.id);
        await revokeAllUserMcpCredentials(user.id);
      }
      if (!user.googleId || !user.emailVerifiedAt || hadUnverifiedPassword) {
        user = await prisma.user.update({
          where: { id: user.id },
          data: {
            googleId: user.googleId ?? googleId,
            emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
            ...(hadUnverifiedPassword ? { passwordHash: null } : {}),
          },
        });
      }
    }

    const { token, expiresAt } = await createSessionForUser(user.id);
    const safeNext = sanitizeNextRedirect(cookieStore.get("fnv_oauth_next")?.value, "/dashboard");
    const res = NextResponse.redirect(new URL(safeNext, baseUrl));
    attachSessionCookie(res, token, expiresAt, req);
    res.cookies.set(GOOGLE_STATE_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureCookie(req),
      path: "/",
      maxAge: 0,
    });
    res.cookies.set("fnv_oauth_next", "", {
      httpOnly: true,
      sameSite: "lax",
      secure: shouldUseSecureCookie(req),
      path: "/",
      maxAge: 0,
    });
    return res;
  } catch (err) {
    logger.error("auth.google.callback_failed", { error: err });
    return NextResponse.redirect(new URL("/login?error=oauth_failed", baseUrl));
  }
}
