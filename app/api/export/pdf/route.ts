import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import { requireSessionUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { shouldShowFreePdfBranding } from "@/lib/server/entitlements";
import {
  checkPdfPayloadSize,
  validatePdfExportEntitlements,
} from "@/lib/server/pdf-export-guard";
import { createPdfRenderToken, deletePdfRenderToken } from "@/lib/server/pdf-render-store";
import { renderVectorPdfFromLoopback } from "@/lib/server/pdf-renderer";
import { serializeDocument } from "@/lib/server/workspace";
import { logger } from "@/lib/server/logger";
import { recordFunnelEvent } from "@/lib/server/telemetry";

export const runtime = "nodejs";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

const PdfExportSchema = z.object({
  documentId: z.string().trim().min(1).max(120).optional(),
  seriesId: z.string().trim().max(12).optional(),
  mode: z.enum(["resume", "cover", "references", "combined"]).optional().default("resume"),
  pageSize: z.enum(["A4", "Letter"]).optional(),
  pageCount: z.union([z.literal(1), z.literal(2), z.literal(3)]).optional(),
  fileName: z.string().max(120).optional(),
  accent: z.string().max(32).optional(),
  font: z.string().max(64).optional(),
  language: z.string().max(32).optional(),
  content: z.record(z.any()).optional(),
  settings: z.record(z.any()).optional(),
  visibility: z.record(z.boolean()).optional(),
  sectionOrder: z.array(z.any()).optional(),
  customLabels: z.record(z.string()).optional(),
  headerFooter: z.record(z.any()).optional(),
});

function resolveLoopbackOrigin(req: NextRequest): string {
  const port = process.env.PORT || req.nextUrl.port || "3000";
  return `http://127.0.0.1:${port}`;
}

export async function POST(req: NextRequest) {
  let token = "";
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const rl = await enforceRateLimit(req, {
      scope: "export:pdf",
      limit: 15,
      windowMs: 60_000,
      keySuffix: auth.user.id,
    });
    if (!rl.ok) return rl.response;

    const headerSizeCheck = checkPdfPayloadSize({
      contentLengthHeader: req.headers.get("content-length"),
    });
    if (!headerSizeCheck.ok) return headerSizeCheck.response;

    const rawText = await req.text();
    const bodySizeCheck = checkPdfPayloadSize({ rawText });
    if (!bodySizeCheck.ok) return bodySizeCheck.response;

    let raw: unknown;
    try {
      raw = JSON.parse(rawText);
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const parsed = PdfExportSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid PDF export payload", issues: parsed.error.flatten() },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const d = parsed.data;
    let baseDoc: ReturnType<typeof serializeDocument> | null = null;
    if (d.documentId) {
      const dbDoc = await prisma.document.findFirst({
        where: { id: d.documentId, userId: auth.user.id, deletedAt: null },
      });
      if (dbDoc) baseDoc = serializeDocument(dbDoc);
    }

    if (!baseDoc && !d.content) {
      return NextResponse.json(
        { error: "Either documentId or content is required" },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const seriesId = String(d.seriesId || baseDoc?.seriesId || "11");
    const effectiveAccent = d.accent || baseDoc?.accent || "#202124";
    const effectiveFont = d.font || baseDoc?.font || "Merriweather";
    const mergedContent = d.content || baseDoc?.content || {};

    const entCheck = validatePdfExportEntitlements({
      user: auth.user,
      seriesId,
      accent: d.accent ?? baseDoc?.accent,
      font: d.font ?? baseDoc?.font,
      content: mergedContent,
    });
    if (!entCheck.ok) return entCheck.response;

    const showFreeBranding = shouldShowFreePdfBranding(auth.user);

    const mergedSettings = {
      ...(baseDoc?.settings || {}),
      ...(d.settings || {}),
      ...(d.pageSize ? { pageSize: d.pageSize } : {}),
      ...(d.pageCount ? { pageCount: d.pageCount } : {}),
    };
    const pageSize: "A4" | "Letter" =
      String(mergedSettings.pageSize || "A4").toLowerCase() === "letter" ? "Letter" : "A4";
    const docId = d.documentId || baseDoc?.id || "export_doc";
    const title = d.fileName || baseDoc?.title || "Farnavi_Resume";

    token = createPdfRenderToken({
      id: docId,
      title,
      seriesId,
      accent: effectiveAccent,
      font: effectiveFont,
      language: d.language || baseDoc?.language || "English",
      content: mergedContent,
      settings: mergedSettings,
      visibility: d.visibility || baseDoc?.visibility || {},
      sectionOrder: d.sectionOrder || baseDoc?.sectionOrder || [],
      customLabels: d.customLabels || baseDoc?.customLabels || {},
      headerFooter: d.headerFooter || baseDoc?.headerFooter || {},
      showFreeBranding,
    });

    const pdfBuffer = await renderVectorPdfFromLoopback({
      origin: resolveLoopbackOrigin(req),
      docId,
      seriesId,
      mode: d.mode,
      pageSize,
      renderToken: token,
    });

    const safeName = title.replace(/[^a-zA-Z0-9_\-]/g, "_") || "Farnavi_Resume";
    const modeTag =
      d.mode === "cover"
        ? "Cover_Letter"
        : d.mode === "references"
        ? "References"
        : d.mode === "combined"
        ? "Resume_And_Cover"
        : "Resume";

    await recordFunnelEvent({ event: "export_completed", userId: auth.user.id, meta: { format: "pdf", seriesId, isFree: auth.user.plan === "free", source: d.mode } });
    return new NextResponse(new Uint8Array(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${safeName}_${modeTag}_${pageSize}.pdf"`,
        "Content-Length": String(pdfBuffer.length),
        "X-Farnavi-Pdf-Branding": showFreeBranding ? "free" : "clean",
        "Cache-Control": "no-store",
      },
    });
  } catch (err: any) {
    if ((err as any)?.code === "PDF_QUEUE_FULL") {
      return NextResponse.json(
        { error: "PDF renderer is temporarily busy. Please retry in a few seconds.", code: "PDF_QUEUE_FULL" },
        { status: 503, headers: { "Retry-After": "3", "Cache-Control": "no-store" } }
      );
    }
    if (token) deletePdfRenderToken(token);
    logger.error("export.pdf.failed", { error: err });
    return NextResponse.json(
      { error: "Server PDF generation failed", code: "PDF_RENDER_FAILED" },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
