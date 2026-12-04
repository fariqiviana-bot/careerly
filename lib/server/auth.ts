import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import type { User } from "@prisma/client";
import { prisma } from "@/lib/server/prisma";

export const SESSION_COOKIE_NAME = "farnavi_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const DEMO_WORKSPACE_EMAIL = (process.env.FARNAVI_DEMO_EMAIL || "demo@farnavi.local").trim().toLowerCase();

export function isDemoAuthEnabled(): boolean {
  if (process.env.ALLOW_DEMO_AUTH === "true") return true;
  if (process.env.ALLOW_DEMO_AUTH === "false") return false;
  return process.env.NODE_ENV !== "production";
}

export function hashSessionToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string | null | undefined): boolean {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  if (!salt || !expectedHex) return false;
  try {
    const derivedBuf = crypto.scryptSync(password, salt, 64);
    const expectedBuf = Buffer.from(expectedHex, "hex");
    if (derivedBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch (err) {
    console.warn("[auth] password verification error:", err);
    return false;
  }
}

export function toPublicUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    plan: user.plan,
    createdAt: user.createdAt.toISOString(),
  };
}

export function shouldUseSecureCookie(req?: NextRequest | Request): boolean {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  if (process.env.NODE_ENV !== "production") return false;
  if (req) {
    const proto = (req.headers.get("x-forwarded-proto") || "").split(",")[0].trim().toLowerCase();
    const host = (req.headers.get("host") || "").trim();
    if (proto === "https") return true;
    if (/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)) return false;
  }
  return true;
}

export async function createSessionForUser(userId: string) {
  const token = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashSessionToken(token);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  // Prune expired sessions for this user opportunistically
  await prisma.session
    .deleteMany({ where: { userId, expiresAt: { lt: new Date() } } })
    .catch(() => {});

  await prisma.session.create({
    data: { tokenHash, userId, expiresAt },
  });
  return { token, expiresAt };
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

    const tokenHash = hashSessionToken(rawToken);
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
      plan: "Free",
    },
  });
}
