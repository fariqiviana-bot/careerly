import { NextRequest, NextResponse } from "next/server";
import { consumePdfRenderToken } from "@/lib/server/pdf-render-store";

export const runtime = "nodejs";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const host = (req.headers.get("host") || "").split(":")[0].toLowerCase();
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { token } = await context.params;
  const snapshot = consumePdfRenderToken(token);
  if (!snapshot) {
    return NextResponse.json({ error: "Snapshot expired or already used" }, { status: 404 });
  }

  return NextResponse.json(
    { snapshot },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
