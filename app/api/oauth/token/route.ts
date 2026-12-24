import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { hashToken } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import {
  MCP_TOKEN_DEFAULT_TTL_SEC,
  generateMcpAccessToken,
  parseOAuthFormOrJson,
  verifyPkceS256,
} from "@/lib/server/mcp-auth";

export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store", Pragma: "no-cache" };

export async function POST(req: NextRequest) {
  const rl = await enforceRateLimit(req, {
    scope: "oauth-token",
    limit: 30,
    windowMs: 60_000,
  });
  if (!rl.ok) return rl.response;

  const body = await parseOAuthFormOrJson(req);
  if (!body) {
    return NextResponse.json({ error: "invalid_request", error_description: "Malformed request body" }, { status: 400, headers: NO_STORE });
  }

  const grantType = body.grant_type || "authorization_code";
  if (grantType !== "authorization_code") {
    return NextResponse.json({ error: "unsupported_grant_type" }, { status: 400, headers: NO_STORE });
  }

  const code = (body.code || "").trim();
  const codeVerifier = (body.code_verifier || "").trim();
  const redirectUri = (body.redirect_uri || "").trim();
  const clientId = (body.client_id || "").trim();

  if (!code || !codeVerifier) {
    return NextResponse.json(
      { error: "invalid_request", error_description: "code and code_verifier are required" },
      { status: 400, headers: NO_STORE }
    );
  }

  const codeHash = hashToken(code);
  const record = await prisma.mcpOAuthCode.findUnique({ where: { codeHash } });
  const now = new Date();

  if (!record || record.usedAt || record.expiresAt.getTime() <= now.getTime()) {
    return NextResponse.json({ error: "invalid_grant", error_description: "Authorization code is invalid or expired" }, { status: 400, headers: NO_STORE });
  }
  if (!redirectUri || record.redirectUri !== redirectUri) {
    return NextResponse.json({ error: "invalid_grant", error_description: "redirect_uri is required and must match authorization request" }, { status: 400, headers: NO_STORE });
  }
  if (clientId && record.clientId !== clientId) {
    return NextResponse.json({ error: "invalid_grant", error_description: "client_id mismatch" }, { status: 400, headers: NO_STORE });
  }
  if (record.codeChallengeMethod !== "S256" || !verifyPkceS256(codeVerifier, record.codeChallenge)) {
    return NextResponse.json({ error: "invalid_grant", error_description: "PKCE verification failed" }, { status: 400, headers: NO_STORE });
  }

  // Atomic one-time consumption to prevent concurrent replay
  const consumed = await prisma.mcpOAuthCode.updateMany({
    where: { id: record.id, usedAt: null, expiresAt: { gt: now } },
    data: { usedAt: now },
  });
  if (consumed.count !== 1) {
    return NextResponse.json({ error: "invalid_grant", error_description: "Authorization code already consumed" }, { status: 400, headers: NO_STORE });
  }

  const accessToken = generateMcpAccessToken();
  const tokenHash = hashToken(accessToken);
  const expiresAt = new Date(now.getTime() + MCP_TOKEN_DEFAULT_TTL_SEC * 1000);

  await prisma.mcpAccessToken.create({
    data: {
      tokenHash,
      userId: record.userId,
      name: `OAuth: ${record.clientId}`.slice(0, 100),
      scopes: record.scopes,
      expiresAt,
    },
  });

  return NextResponse.json(
    {
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: MCP_TOKEN_DEFAULT_TTL_SEC,
      scope: record.scopes,
    },
    { status: 200, headers: NO_STORE }
  );
}
