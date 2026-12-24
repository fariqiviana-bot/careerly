import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import { hashToken, requireSessionUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import {
  MCP_CODE_TTL_SEC,
  generateMcpAuthCode,
  isAllowedOAuthClientId,
  isAllowedOAuthRedirectUri,
  isSameOriginRequest,
  parseRequestedScopes,
} from "@/lib/server/mcp-auth";

export const runtime = "nodejs";

const AuthorizeSchema = z.object({
  client_id: z.string().trim().min(1).max(160).optional().default("mcp-client"),
  redirect_uri: z.string().trim().min(1).max(2048),
  code_challenge: z.string().trim().regex(/^[A-Za-z0-9\-_]{43,128}$/, "Invalid PKCE code_challenge"),
  code_challenge_method: z.literal("S256").optional().default("S256"),
  scope: z.string().max(200).optional(),
  state: z.string().max(512).optional(),
});

export async function POST(req: NextRequest) {
  if (!isSameOriginRequest(req)) {
    return NextResponse.json(
      { error: "access_denied", error_description: "Cross-site authorization request rejected" },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }
  const auth = await requireSessionUser();
  if (!auth.ok) return auth.response;

  const rl = await enforceRateLimit(req, {
    scope: "oauth-authorize",
    limit: 30,
    windowMs: 60_000,
    keySuffix: auth.user.id,
  });
  if (!rl.ok) return rl.response;

  const raw = await req.json().catch(() => null);
  const parsed = AuthorizeSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_request", error_description: parsed.error.issues[0]?.message || "Invalid authorization request" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const d = parsed.data;
  if (!isAllowedOAuthClientId(d.client_id)) {
    return NextResponse.json(
      { error: "unauthorized_client", error_description: "Unregistered or disallowed OAuth client_id" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
  if (!isAllowedOAuthRedirectUri(d.redirect_uri)) {
    return NextResponse.json(
      { error: "invalid_request", error_description: "redirect_uri must use https:// or http://localhost loopback without fragments" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const scopes = parseRequestedScopes(d.scope);
  if (!scopes) {
    return NextResponse.json(
      { error: "invalid_scope", error_description: "Unsupported OAuth scope requested" },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const code = generateMcpAuthCode();
  const codeHash = hashToken(code);
  const expiresAt = new Date(Date.now() + MCP_CODE_TTL_SEC * 1000);
  const scopeStr = scopes.join(" ");

  await prisma.mcpOAuthCode.create({
    data: {
      codeHash,
      userId: auth.user.id,
      clientId: d.client_id,
      redirectUri: d.redirect_uri,
      codeChallenge: d.code_challenge,
      codeChallengeMethod: "S256",
      scopes: scopeStr,
      expiresAt,
    },
  });

  const redirectUrl = new URL(d.redirect_uri);
  redirectUrl.searchParams.set("code", code);
  if (d.state) redirectUrl.searchParams.set("state", d.state);

  return NextResponse.json(
    {
      code,
      ...(d.state ? { state: d.state } : {}),
      redirect_uri: d.redirect_uri,
      redirect_url: redirectUrl.toString(),
      expires_in: MCP_CODE_TTL_SEC,
      scope: scopeStr,
    },
    { status: 201, headers: { "Cache-Control": "no-store", Pragma: "no-cache" } }
  );
}
