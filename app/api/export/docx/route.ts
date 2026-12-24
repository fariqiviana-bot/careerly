import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/server/auth";
import { requireEntitlement } from "@/lib/server/entitlements";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { recordFunnelEvent } from "@/lib/server/telemetry";
import { generateInjectedDocxBuffer } from "@/lib/server/docx-injector";
import { generateAtsSafeDocxBuffer } from "@/lib/server/ats-docx-builder";
import { applyVisibilityToContent, buildSafeContentDisposition } from "@/lib/server/export-options";

export const runtime = "nodejs";

const DocxExportSchema = z.object({
  seriesId: z.string().default("11"),
  kind: z.enum(["resume", "cover", "references"]).default("resume"),
  pageSize: z.string().optional().default("A4").transform((v): "A4" | "Letter" => (v.toLowerCase() === "letter" ? "Letter" : "A4")),
  pageCount: z.coerce.number().int().min(1).max(3).catch(1).transform((n): 1 | 2 | 3 => (n === 2 ? 2 : n === 3 ? 3 : 1)),
  fileName: z.string().optional(),
  mode: z.enum(["visual", "ats"]).optional().default("visual"),
  accent: z.string().optional(),
  font: z.string().optional(),
  visibility: z.record(z.boolean()).optional(),
  sectionOrder: z.array(z.any()).optional(),
  customLabels: z.record(z.string()).optional(),
  language: z.string().optional(),
  content: z
    .record(z.any())
    .refine((c) => Object.keys(c).length > 0, { message: "Resume content is required" })
    .refine((c) => !Array.isArray(c.experience) || c.experience.length <= 60, { message: "Maximum 60 experience entries allowed" })
    .refine((c) => typeof c.summary !== "string" || c.summary.length <= 50000, { message: "Summary exceeds maximum allowed length" }),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;
    const ent = requireEntitlement(auth.user, "exportDocx");
    if (!ent.ok) return ent.response;

    const rl = await enforceRateLimit(req, {
      scope: "export:docx",
      limit: 80,
      windowMs: 60_000,
      keySuffix: auth.user.id,
    });
    if (!rl.ok) return rl.response;

    const MAX_EXPORT_BYTES = 4 * 1024 * 1024;
    const declaredLen = Number(req.headers.get("content-length") || 0);
    if (declaredLen > MAX_EXPORT_BYTES) {
      return NextResponse.json({ error: "Export payload exceeds 4 MB limit" }, { status: 413 });
    }
    const rawText = await req.text();
    if (Buffer.byteLength(rawText, "utf8") > MAX_EXPORT_BYTES) {
      return NextResponse.json({ error: "Export payload exceeds 4 MB limit" }, { status: 413 });
    }
    let raw: any;
    try { raw = JSON.parse(rawText); } catch { return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 }); }
    const parsed = DocxExportSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid DOCX export payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const SINGLE_COL_ATS_SERIES = new Set(["11", "12", "14"]);
    if (d.mode === "ats" && !SINGLE_COL_ATS_SERIES.has(String(d.seriesId))) {
      return NextResponse.json(
        {
          error: "ATS single-column Word export is only available for ATS-Native single-column templates (Ivy League, Single Column, and Minimal). For two-column templates, use Vector PDF for ATS portals or True Word (.docx) for 1:1 visual editing.",
        },
        { status: 400 }
      );
    }
    const { buffer } = d.mode === "ats"
      ? await generateAtsSafeDocxBuffer({
          seriesId: d.seriesId,
          kind: d.kind,
          pageSize: d.pageSize,
          accent: d.accent,
          font: d.font,
          content: d.content,
          visibility: d.visibility,
          sectionOrder: d.sectionOrder,
          customLabels: d.customLabels,
        })
      : await generateInjectedDocxBuffer({
          seriesId: d.seriesId,
          kind: d.kind,
          pageSize: d.pageSize,
          pageCount: d.pageCount,
          content: applyVisibilityToContent(d.content, d.visibility, d.sectionOrder),
          customLabels: d.customLabels,
          sectionOrder: d.sectionOrder,
          language: d.language,
          userId: auth.user.id,
        });

    await recordFunnelEvent({ event: "export_completed", userId: auth.user.id, meta: { format: "docx", seriesId: String(d.seriesId || "11"), isFree: false, source: d.mode } });
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": buildSafeContentDisposition(
          d.fileName || String(d.content?.name || "Farnavi_Document"),
          `_${d.kind}_${d.pageSize}${d.mode === "ats" ? "_ATS" : ""}.docx`
        ),
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[POST /api/export/docx]", err);
    return NextResponse.json({ error: "Failed to generate DOCX" }, { status: 500 });
  }
}
