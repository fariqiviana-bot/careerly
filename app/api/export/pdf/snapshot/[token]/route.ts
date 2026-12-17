import { NextRequest, NextResponse } from "next/server";
import {
  consumePdfRenderToken,
  PDF_RENDER_SECRET_HEADER,
  verifyPdfRenderInternalSecret,
} from "@/lib/server/pdf-render-store";

export const runtime = "nodejs";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  const host = (req.headers.get("host") || "").split(":")[0].toLowerCase();
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
    return NextResponse.json(
      { error: "Forbidden" },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const secretHeader = req.headers.get(PDF_RENDER_SECRET_HEADER);
  if (!verifyPdfRenderInternalSecret(secretHeader)) {
    return NextResponse.json(
      { error: "Forbidden" },
      { status: 403, headers: { "Cache-Control": "no-store" } }
    );
  }

  const { token } = await context.params;
  const snapshot = consumePdfRenderToken(token);
  if (!snapshot) {
    return NextResponse.json(
      { error: "Snapshot expired or already used" },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  return NextResponse.json(
    { snapshot },
    { status: 200, headers: { "Cache-Control": "no-store" } }
  );
}
