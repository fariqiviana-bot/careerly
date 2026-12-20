import { NextResponse } from "next/server";
import { getPublicOrigin, MCP_SUPPORTED_SCOPES } from "@/lib/server/mcp-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const origin = getPublicOrigin(req);
  return NextResponse.json(
    {
      resource: `${origin}/api/mcp`,
      authorization_servers: [origin],
      scopes_supported: [...MCP_SUPPORTED_SCOPES],
      bearer_methods_supported: ["header"],
    },
    { status: 200, headers: { "Cache-Control": "public, max-age=300" } }
  );
}
