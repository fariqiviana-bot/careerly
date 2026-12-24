import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readBoundedJson } from "@/lib/server/ai-guard";
import { authenticateMcpBearer, getPublicOrigin } from "@/lib/server/mcp-auth";
import { MCP_TOOL_DEFINITIONS, dispatchMcpTool } from "@/lib/server/mcp-tools";
import { logger } from "@/lib/server/logger";

export const runtime = "nodejs";

const MCP_PROTOCOL_VERSION = "2025-03-26";
const NO_STORE = { "Cache-Control": "no-store" };

function getMcpCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("origin")?.trim();
  if (!origin) return {};
  const isExt =
    /^chrome-extension:\/\/[a-p]{32}$/i.test(origin) ||
    /^moz-extension:\/\/[a-f0-9-]{36}$/i.test(origin);
  const isSame = origin === getPublicOrigin(req);
  if (!isExt && !isSame) return {};
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type, MCP-Protocol-Version",
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}

function withCors(res: NextResponse, cors: Record<string, string>): NextResponse {
  for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
  return res;
}

export async function OPTIONS(req: NextRequest) {
  const cors = getMcpCorsHeaders(req);
  return new NextResponse(null, { status: 204, headers: { ...NO_STORE, ...cors } });
}

export async function POST(req: NextRequest) {
  const cors = getMcpCorsHeaders(req);
  const baseHeaders = { ...NO_STORE, ...cors };
  const rpcOk = (id: string | number | null, result: unknown) =>
    NextResponse.json({ jsonrpc: "2.0", id, result }, { status: 200, headers: baseHeaders });
  const rpcErr = (id: string | number | null, code: number, message: string, data?: unknown, status = 200) =>
    NextResponse.json(
      { jsonrpc: "2.0", id, error: { code, message, ...(data !== undefined ? { data } : {}) } },
      { status, headers: baseHeaders }
    );

  const auth = await authenticateMcpBearer(req);
  if (!auth.ok) return withCors(auth.response, cors);

  const rl = await enforceRateLimit(req, {
    scope: "mcp-rpc",
    limit: 120,
    windowMs: 60_000,
    keySuffix: auth.token.id,
  });
  if (!rl.ok) return withCors(rl.response, cors);

  const bodyRead = await readBoundedJson(req, 256 * 1024);
  if (!bodyRead.ok) {
    if (bodyRead.response.status === 413) {
      return withCors(bodyRead.response, cors);
    }
    return rpcErr(null, -32700, "Parse error: invalid JSON", undefined, 400);
  }
  const body: any = bodyRead.data;

  if (!body || typeof body !== "object" || Array.isArray(body) || body.jsonrpc !== "2.0" || typeof body.method !== "string") {
    return rpcErr(null, -32600, "Invalid Request: expected JSON-RPC 2.0 object", undefined, 400);
  }

  const hasId = Object.prototype.hasOwnProperty.call(body, "id") && (typeof body.id === "string" || typeof body.id === "number" || body.id === null);
  const id: string | number | null = hasId ? body.id : null;
  const method: string = body.method;
  const params = body.params;

  try {
    if (method === "notifications/initialized") {
      if (!hasId) return new NextResponse(null, { status: 202, headers: baseHeaders });
      return rpcOk(id, {});
    }

    if (method === "ping") {
      return rpcOk(id, {});
    }

    if (method === "initialize") {
      return rpcOk(id, {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {
          tools: { listChanged: false },
        },
        serverInfo: {
          name: "farnavi-mcp",
          version: "1.0.0",
        },
      });
    }

    if (method === "tools/list") {
      return rpcOk(id, { tools: MCP_TOOL_DEFINITIONS });
    }

    if (method === "tools/call") {
      const toolName = typeof params?.name === "string" ? params.name.trim() : "";
      if (!toolName) {
        return rpcErr(id, -32602, "Invalid params: tool name is required");
      }
      const result = await dispatchMcpTool(toolName, params?.arguments ?? {}, {
        user: auth.user,
        scopes: auth.scopes,
      });
      return rpcOk(id, result);
    }

    return rpcErr(id, -32601, `Method not found: ${method}`);
  } catch (err) {
    logger.error("mcp.rpc.failed", { method, userId: auth.user.id, error: err });
    return rpcErr(id, -32603, "Internal server error", undefined, 500);
  }
}
