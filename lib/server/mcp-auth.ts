import crypto from "crypto";
import { NextResponse } from "next/server";
import type { McpAccessToken, User } from "@prisma/client";
import { prisma } from "@/lib/server/prisma";
import { hashToken } from "@/lib/server/auth";

export const MCP_SUPPORTED_SCOPES = ["resume:read", "resume:write"] as const;
export type McpScope = (typeof MCP_SUPPORTED_SCOPES)[number];

export const MCP_CODE_TTL_SEC = 5 * 60; // 5 minutes
export const MCP_TOKEN_DEFAULT_TTL_DAYS = 30;
export const MCP_TOKEN_MAX_TTL_DAYS = 90;
export const MCP_TOKEN_DEFAULT_TTL_SEC = MCP_TOKEN_DEFAULT_TTL_DAYS * 24 * 60 * 60;
export const MCP_MAX_ACTIVE_TOKENS_PER_USER = 20;

const MCP_CODE_PREFIX = "fnv_code_";
const MCP_TOKEN_PREFIX = "fnv_mcp_";
const VALID_SCOPE_SET = new Set<string>(MCP_SUPPORTED_SCOPES);
const LAST_USED_TOUCH_INTERVAL_MS = 60_000;

export function getPublicOrigin(req: Request): string {
  const configured = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "").trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      // Fall back to request headers
    }
  }
  if (process.env.NODE_ENV === "production") {
    return "https://www.farnavi.com";
  }
  const fwdHost = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = fwdHost || req.headers.get("host")?.trim();
  if (host) {
    const fwdProto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim().toLowerCase();
    const isLocal = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(host);
    const proto = fwdProto === "https" || fwdProto === "http" ? fwdProto : isLocal ? "http" : "https";
    return `${proto}://${host}`;
  }
  try {
    return new URL(req.url).origin;
  } catch {
    return "https://www.farnavi.com";
  }
}

export function isSameOriginRequest(req: Request): boolean {
  const fetchSite = req.headers.get("sec-fetch-site")?.trim().toLowerCase();
  if (fetchSite === "cross-site") return false;

  const allowedHosts = new Set<string>();
  const host = req.headers.get("host")?.trim().toLowerCase();
  if (host) allowedHosts.add(host);
  if (process.env.TRUST_PROXY === "true") {
    const fwdHost = req.headers.get("x-forwarded-host")?.split(",").at(0)?.trim().toLowerCase();
    if (fwdHost) allowedHosts.add(fwdHost);
  }
  for (const origin of (process.env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean)) {
    try {
      allowedHosts.add(new URL(origin).host.toLowerCase());
    } catch {
      allowedHosts.add(origin.toLowerCase());
    }
  }

  const origin = req.headers.get("origin")?.trim();
  if (origin) {
    try {
      if (!allowedHosts.has(new URL(origin).host.toLowerCase())) return false;
    } catch {
      return false;
    }
  }

  const referer = req.headers.get("referer")?.trim();
  if (referer) {
    try {
      if (!allowedHosts.has(new URL(referer).host.toLowerCase())) return false;
    } catch {
      return false;
    }
  }
  return true;
}

export function parseRequestedScopes(raw: string | string[] | undefined): McpScope[] | null {
  if (raw === undefined || raw === null) return ["resume:read"];
  const parts = Array.isArray(raw)
    ? raw.flatMap((s) => String(s).trim().split(/\s+/))
    : String(raw).trim().split(/\s+/);
  const filtered = parts.map((s) => s.trim()).filter(Boolean);
  if (filtered.length === 0) return ["resume:read"];
  const out = new Set<McpScope>();
  for (const s of filtered) {
    if (!VALID_SCOPE_SET.has(s)) return null;
    out.add(s as McpScope);
  }
  return Array.from(out);
}

/**
 * Allows https:// redirect URIs or RFC 8252 loopback http://localhost / 127.0.0.1 / [::1].
 * Rejects fragments, credentials, control chars, plain http:// non-loopback, and unsafe schemes.
 */
const DEFAULT_ALLOWED_OAUTH_CLIENTS = new Set([
  "claude-desktop",
  "claude-code",
  "cursor",
  "chatgpt",
  "vscode",
  "farnavi-web",
  "mcp-client",
]);

export function isAllowedOAuthClientId(raw: string): boolean {
  if (typeof raw !== "string") return false;
  const id = raw.trim().toLowerCase();
  if (!id || id.length > 160) return false;
  if (DEFAULT_ALLOWED_OAUTH_CLIENTS.has(id)) return true;
  const extra = (process.env.OAUTH_ALLOWED_CLIENTS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return extra.includes(id);
}

export async function revokeAllUserMcpCredentials(userId: string): Promise<{ revokedTokens: number; deletedCodes: number }> {
  const now = new Date();
  const [tokRes, codeRes] = await Promise.all([
    prisma.mcpAccessToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: now },
    }),
    prisma.mcpOAuthCode.deleteMany({
      where: { userId },
    }),
  ]);
  return { revokedTokens: tokRes.count, deletedCodes: codeRes.count };
}

export function isAllowedOAuthRedirectUri(raw: string): boolean {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048 || /[\u0000-\u001f\u007f]/.test(trimmed)) return false;
  try {
    const u = new URL(trimmed);
    if (u.hash || u.username || u.password) return false;
    if (u.protocol === "https:") {
      const h = u.hostname.toLowerCase();
      const extraHosts = (process.env.OAUTH_ALLOWED_REDIRECT_HOSTS || "")
        .split(",")
        .map((s) => s.trim().toLowerCase())
        .filter(Boolean);
      const allowed = new Set([
        "farnavi.com",
        "www.farnavi.com",
        "claude.ai",
        "cursor.sh",
        "chatgpt.com",
        "vscode.dev",
        ...extraHosts,
      ]);
      return allowed.has(h);
    }
    if (u.protocol === "http:") {
      const h = u.hostname.toLowerCase();
      return h === "localhost" || h === "127.0.0.1" || h === "[::1]";
    }
    return false;
  } catch {
    return false;
  }
}

export function verifyPkceS256(codeVerifier: string, expectedChallenge: string): boolean {
  if (typeof codeVerifier !== "string" || typeof expectedChallenge !== "string") return false;
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(codeVerifier)) return false;
  if (!/^[A-Za-z0-9\-_]{43,128}$/.test(expectedChallenge)) return false;
  const computed = crypto.createHash("sha256").update(codeVerifier, "ascii").digest("base64url");
  const a = Buffer.from(computed, "utf8");
  const b = Buffer.from(expectedChallenge, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateMcpAuthCode(): string {
  return MCP_CODE_PREFIX + crypto.randomBytes(32).toString("base64url");
}

export function generateMcpAccessToken(): string {
  return MCP_TOKEN_PREFIX + crypto.randomBytes(32).toString("base64url");
}

export function extractBearerToken(req: Request): string | null {
  const header = req.headers.get("authorization") || "";
  const match = header.match(/^Bearer\s+([^\s]+)$/i);
  if (!match || !match[1] || match[1].length > 512) return null;
  return match[1];
}

export function serializePublicMcpToken(row: Pick<McpAccessToken, "id" | "name" | "scopes" | "expiresAt" | "revokedAt" | "lastUsedAt" | "createdAt">) {
  return {
    id: row.id,
    name: row.name,
    scopes: row.scopes.split(/\s+/).filter(Boolean),
    expiresAt: row.expiresAt.toISOString(),
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
    lastUsedAt: row.lastUsedAt ? row.lastUsedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export type McpBearerAuthResult =
  | { ok: true; token: McpAccessToken; user: User; scopes: Set<string> }
  | { ok: false; response: NextResponse };

export async function authenticateMcpBearer(req: Request): Promise<McpBearerAuthResult> {
  const origin = getPublicOrigin(req);
  const resourceMeta = `${origin}/.well-known/oauth-protected-resource`;
  const unauthorized = (reason: string) =>
    NextResponse.json(
      { error: "unauthorized", error_description: reason },
      {
        status: 401,
        headers: {
          "WWW-Authenticate": `Bearer realm="farnavi-mcp", resource_metadata="${resourceMeta}", error="invalid_token"`,
          "Cache-Control": "no-store",
        },
      }
    );

  const rawToken = extractBearerToken(req);
  if (!rawToken) return { ok: false, response: unauthorized("Missing Bearer access token") };

  const tokenHash = hashToken(rawToken);
  const record = await prisma.mcpAccessToken.findUnique({
    where: { tokenHash },
    include: { user: true },
  });

  if (!record || !record.user || record.revokedAt) {
    return { ok: false, response: unauthorized("Invalid or revoked access token") };
  }
  const now = Date.now();
  if (record.expiresAt.getTime() <= now) {
    return { ok: false, response: unauthorized("Access token expired") };
  }

  if (!record.lastUsedAt || now - record.lastUsedAt.getTime() >= LAST_USED_TOUCH_INTERVAL_MS) {
    prisma.mcpAccessToken
      .update({ where: { id: record.id }, data: { lastUsedAt: new Date(now) } })
      .catch(() => {});
  }

  return {
    ok: true,
    token: record,
    user: record.user,
    scopes: new Set(record.scopes.split(/\s+/).filter(Boolean)),
  };
}

export async function parseOAuthFormOrJson(req: Request): Promise<Record<string, string> | null> {
  const ct = (req.headers.get("content-type") || "").toLowerCase();
  try {
    if (ct.includes("application/x-www-form-urlencoded")) {
      const text = await req.text();
      if (text.length > 32_768) return null;
      const params = new URLSearchParams(text);
      const out: Record<string, string> = {};
      params.forEach((v, k) => {
        if (!(k in out)) out[k] = v;
      });
      return out;
    }
    const raw = await req.json();
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  } catch {
    return null;
  }
}
