import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { recordFunnelEvent } from "@/lib/server/telemetry";
import { buildPlainTextExport } from "@/lib/server/docx-injector";
import { buildSafeContentDisposition } from "@/lib/server/export-options";

export const runtime = "nodejs";
const MAX_TXT_EXPORT_BYTES = 4 * 1024 * 1024;

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const rl = await enforceRateLimit(req, {
      scope: "export:txt",
      limit: 60,
      windowMs: 60_000,
      keySuffix: auth.user.id,
    });
    if (!rl.ok) return rl.response;

    const declaredLen = Number(req.headers.get("content-length") || 0);
    if (declaredLen > MAX_TXT_EXPORT_BYTES) {
      return NextResponse.json({ error: "Export payload exceeds 4 MB limit" }, { status: 413 });
    }
    const rawText = await req.text();
    if (Buffer.byteLength(rawText, "utf8") > MAX_TXT_EXPORT_BYTES) {
      return NextResponse.json({ error: "Export payload exceeds 4 MB limit" }, { status: 413 });
    }
    let body: any;
    try {
      body = JSON.parse(rawText);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }
    if (!body || typeof body !== "object") {
      return NextResponse.json({ error: "Invalid TXT export payload" }, { status: 400 });
    }

    const txt = buildPlainTextExport(body?.content || {}, {
      visibility: body?.visibility,
      sectionOrder: body?.sectionOrder,
      customLabels: body?.customLabels,
    });

    await recordFunnelEvent({ event: "export_completed", userId: auth.user.id, meta: { format: "txt", ...(typeof body?.seriesId === "string" ? { seriesId: body.seriesId } : {}), isFree: auth.user.plan === "free" } });
    return new NextResponse(txt, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": buildSafeContentDisposition(
          String(body?.fileName || body?.content?.name || "Farnavi_Resume"),
          "_ATS.txt"
        ),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[POST /api/export/txt]", err);
    return NextResponse.json({ error: "Failed to export TXT" }, { status: 500 });
  }
}
