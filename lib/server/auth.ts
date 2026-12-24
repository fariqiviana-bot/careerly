import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import type { User } from "@prisma/client";
import { prisma } from "@/lib/server/prisma";

export const SESSION_COOKIE_NAME = "farnavi_session";
export const GOOGLE_STATE_COOKIE = "farnavi_oauth_state";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const PASSWORD_RESET_TTL_MS = 15 * 60 * 1000; // 15 minutes
export const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
export const DEMO_WORKSPACE_EMAIL = (process.env.FARNAVI_DEMO_EMAIL || "demo@farnavi.local").trim().toLowerCase();

export function isDemoAuthEnabled(): boolean {
  if (process.env.ALLOW_DEMO_AUTH === "true") return true;
  if (process.env.ALLOW_DEMO_AUTH === "false") return false;
  return process.env.NODE_ENV !== "production";
}

export function hashToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export const hashSessionToken = hashToken;

function scryptAsync(password: string, salt: string, keylen: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = (await scryptAsync(password, salt, 64)).toString("hex");
  return `${salt}:${derived}`;
}

export async function verifyPassword(password: string, storedHash: string | null | undefined): Promise<boolean> {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  try {
    const derivedBuf = await scryptAsync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, "hex");
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch (err) {
    console.warn("[auth] password verification error:", err);
    return false;
  }
}

const PRO_SKU_NAMES = new Set(["pro", "monthly_pro", "yearly_pro", "pass_30d", "pass_90d"]);

export function normalizePlan(raw: string | null | undefined): "free" | "trial" | "pro" {
  const v = String(raw || "free").trim().toLowerCase();
  if (PRO_SKU_NAMES.has(v)) return "pro";
  if (v === "trial") return "trial";
  return "free";
}

export function toPublicUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    plan: normalizePlan(user.plan),
    emailVerified: Boolean(user.emailVerifiedAt),
    hasPassword: Boolean(user.passwordHash),
    hasGoogle: Boolean(user.googleId),
    trialEndsAt: user.trialEndsAt ? user.trialEndsAt.toISOString() : null,
    proUntil: user.proUntil ? user.proUntil.toISOString() : null,
    entitlementExpiresAt: user.entitlementExpiresAt ? user.entitlementExpiresAt.toISOString() : (user.proUntil ? user.proUntil.toISOString() : null),
    createdAt: user.createdAt.toISOString(),
  };
}

export function shouldUseSecureCookie(_req?: NextRequest | Request): boolean {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") {
    if (process.env.NODE_ENV !== "production") return false;
    const origin = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "").trim().toLowerCase();
    if (origin.startsWith("http://127.0.0.1") || origin.startsWith("http://localhost")) {
      return false;
    }
    return true;
  }
  return process.env.NODE_ENV === "production";
}

const MAX_ACTIVE_SESSIONS_PER_USER = 10;

export async function createSessionForUser(userId: string) {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await prisma.session
    .deleteMany({ where: { userId, expiresAt: { lt: new Date() } } })
    .catch(() => {});

  await prisma.session.create({
    data: { tokenHash, userId, expiresAt },
  });

  // Evict oldest active sessions beyond MAX_ACTIVE_SESSIONS_PER_USER
  const excess = await prisma.session
    .findMany({
      where: { userId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: MAX_ACTIVE_SESSIONS_PER_USER,
      select: { id: true },
    })
    .catch(() => []);
  if (excess.length > 0) {
    await prisma.session
      .deleteMany({ where: { id: { in: excess.map((s) => s.id) } } })
      .catch(() => {});
  }

  return { token, expiresAt };
}

export async function revokeAllUserSessions(userId: string): Promise<number> {
  const res = await prisma.session.deleteMany({ where: { userId } });
  return res.count;
}

export async function createOneTimeAuthToken(
  userId: string,
  type: "password_reset" | "email_verify",
  ttlMs: number
): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlMs);

  await prisma.authToken.deleteMany({ where: { userId, type } });
  await prisma.authToken.create({ data: { userId, type, tokenHash, expiresAt } });
  return { rawToken, expiresAt };
}

export async function consumeOneTimeAuthToken(
  rawToken: string,
  expectedType: "password_reset" | "email_verify"
): Promise<{ ok: true; userId: string } | { ok: false; reason: string }> {
  const trimmed = String(rawToken || "").trim();
  if (trimmed.length < 32 || trimmed.length > 256) {
    return { ok: false, reason: "Invalid or malformed token" };
  }
  const tokenHash = hashToken(trimmed);
  const now = new Date();

  const record = await prisma.authToken.findUnique({ where: { tokenHash } });
  if (!record || record.type !== expectedType) {
    return { ok: false, reason: "Invalid or expired token" };
  }
  if (record.usedAt) {
    return { ok: false, reason: "This token has already been used" };
  }
  if (record.expiresAt.getTime() < now.getTime()) {
    await prisma.authToken.delete({ where: { id: record.id } }).catch(() => {});
    return { ok: false, reason: "This token has expired" };
  }

  const claimed = await prisma.authToken.updateMany({
    where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  });
  if (claimed.count !== 1) {
    return { ok: false, reason: "This token has already been used" };
  }
  return { ok: true, userId: record.userId };
}

export function attachSessionCookie(
  res: NextResponse,
  token: string,
  expiresAt: Date,
  req?: NextRequest | Request
) {
  res.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(req),
    path: "/",
    expires: expiresAt,
  });
}

export function clearSessionCookie(res: NextResponse, req?: NextRequest | Request) {
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: shouldUseSecureCookie(req),
    path: "/",
    maxAge: 0,
  });
}

export async function getSessionUser(): Promise<User | null> {
  try {
    const cookieStore = await cookies();
    const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!rawToken || rawToken.length < 32 || rawToken.length > 256) return null;

    const tokenHash = hashToken(rawToken);
    const session = await prisma.session.findUnique({
      where: { tokenHash },
      include: { user: true },
    });
    if (!session) return null;

    if (session.expiresAt.getTime() < Date.now()) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
      return null;
    }
    return session.user;
  } catch (err) {
    console.warn("[auth] getSessionUser failed:", err);
    return null;
  }
}

export async function requireSessionUser(): Promise<
  { ok: true; user: User } | { ok: false; response: NextResponse }
> {
  const user = await getSessionUser();
  if (!user) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Authentication required" },
        { status: 401, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }
  return { ok: true, user };
}

export async function getOrCreateDemoUser(): Promise<User> {
  return prisma.user.upsert({
    where: { email: DEMO_WORKSPACE_EMAIL },
    update: {},
    create: {
      email: DEMO_WORKSPACE_EMAIL,
      name: "Demo Guest",
      plan: "free",
    },
  });
}
