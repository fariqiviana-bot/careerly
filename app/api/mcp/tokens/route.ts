import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import { hashToken, requireSessionUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import {
  MCP_MAX_ACTIVE_TOKENS_PER_USER,
  MCP_TOKEN_DEFAULT_TTL_DAYS,
  MCP_TOKEN_MAX_TTL_DAYS,
  generateMcpAccessToken,
  parseRequestedScopes,
  serializePublicMcpToken,
} from "@/lib/server/mcp-auth";

export const runtime = "nodejs";

const NO_STORE = { "Cache-Control": "no-store" };

const CreateTokenSchema = z.object({
  name: z.string().trim().min(1).max(100).optional().default("Personal MCP Token"),
  scopes: z.union([z.string().max(200), z.array(z.string().max(50)).max(5)]).optional(),
  expiresInDays: z.number().int().min(1).max(MCP_TOKEN_MAX_TTL_DAYS).optional().default(MCP_TOKEN_DEFAULT_TTL_DAYS),
});

export async function GET() {
  const auth = await requireSessionUser();
  if (!auth.ok) return auth.response;

  const rows = await prisma.mcpAccessToken.findMany({
    where: { userId: auth.user.id, revokedAt: null, expiresAt: { gt: new Date() } },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      name: true,
      scopes: true,
      expiresAt: true,
      revokedAt: true,
      lastUsedAt: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ tokens: rows.map(serializePublicMcpToken) }, { status: 200, headers: NO_STORE });
}

export async function POST(req: NextRequest) {
  const auth = await requireSessionUser();
  if (!auth.ok) return auth.response;

  const rl = await enforceRateLimit(req, {
    scope: "mcp-tokens-create",
    limit: 20,
    windowMs: 60_000,
    keySuffix: auth.user.id,
  });
  if (!rl.ok) return rl.response;

  const raw = await req.json().catch(() => ({}));
  const parsed = CreateTokenSchema.safeParse(raw ?? {});
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Invalid token request" },
      { status: 400, headers: NO_STORE }
    );
  }

  const scopes = parseRequestedScopes(parsed.data.scopes);
  if (!scopes) {
    return NextResponse.json({ error: "Unsupported MCP scope requested" }, { status: 400, headers: NO_STORE });
  }

  const activeCount = await prisma.mcpAccessToken.count({
    where: { userId: auth.user.id, revokedAt: null, expiresAt: { gt: new Date() } },
  });
  if (activeCount >= MCP_MAX_ACTIVE_TOKENS_PER_USER) {
    return NextResponse.json(
      { error: `Maximum of ${MCP_MAX_ACTIVE_TOKENS_PER_USER} active MCP tokens reached. Revoke an unused token first.` },
      { status: 409, headers: NO_STORE }
    );
  }

  const rawToken = generateMcpAccessToken();
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + parsed.data.expiresInDays * 24 * 60 * 60 * 1000);

  const created = await prisma.mcpAccessToken.create({
    data: {
      tokenHash,
      userId: auth.user.id,
      name: parsed.data.name,
      scopes: scopes.join(" "),
      expiresAt,
    },
    select: {
      id: true,
      name: true,
      scopes: true,
      expiresAt: true,
      revokedAt: true,
      lastUsedAt: true,
      createdAt: true,
    },
  });

  return NextResponse.json(
    {
      token: rawToken,
      record: serializePublicMcpToken(created),
    },
    { status: 201, headers: { "Cache-Control": "no-store", Pragma: "no-cache" } }
  );
}
