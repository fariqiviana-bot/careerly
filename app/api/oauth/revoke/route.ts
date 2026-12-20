import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { getSessionUser, hashToken } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { extractBearerToken, isSameOriginRequest, parseOAuthFormOrJson } from "@/lib/server/mcp-auth";

export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };

export async function POST(req: NextRequest) {
  const rl = await enforceRateLimit(req, {
    scope: "oauth-revoke",
    limit: 60,
    windowMs: 60_000,
  });
  if (!rl.ok) return rl.response;

  const bearer = extractBearerToken(req);
  const body = (await parseOAuthFormOrJson(req)) || {};
  const bodyToken = (body.token || "").trim();
  const tokenToRevoke = bearer || bodyToken;

  if (tokenToRevoke) {
    const tokenHash = hashToken(tokenToRevoke);
    const updated = await prisma.mcpAccessToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return NextResponse.json({ revoked: updated.count > 0 }, { status: 200, headers: NO_STORE });
  }

  // Cookie-authenticated revocation by tokenId requires strict same-origin verification
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ error: "Authentication or Bearer token required" }, { status: 401, headers: NO_STORE });
  }
  if (!isSameOriginRequest(req)) {
    return NextResponse.json({ error: "Cross-site state-changing request blocked" }, { status: 403, headers: NO_STORE });
  }

  const tokenId = (body.tokenId || "").trim();
  if (!tokenId) {
    return NextResponse.json({ error: "token or tokenId is required" }, { status: 400, headers: NO_STORE });
  }

  const updated = await prisma.mcpAccessToken.updateMany({
    where: { id: tokenId, userId: user.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  return NextResponse.json({ revoked: updated.count > 0 }, { status: 200, headers: NO_STORE });
}
