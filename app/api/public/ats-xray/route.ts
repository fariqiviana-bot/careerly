import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { recordFunnelEvent } from "@/lib/server/telemetry";
import {
  MAX_XRAY_FILE_BYTES,
  MAX_XRAY_JD_CHARS,
  MAX_XRAY_TEXT_CHARS,
  runAtsXrayFromBuffer,
  runAtsXrayFromText,
} from "@/lib/server/ats-xray";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

const JsonXraySchema = z.object({
  text: z.string().trim().min(40, "Please provide at least 40 characters of resume text.").max(MAX_XRAY_TEXT_CHARS),
  jobDescription: z.string().trim().max(MAX_XRAY_JD_CHARS).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const rl = await enforceRateLimit(req, {
      scope: "public:ats-xray",
      limit: 15,
      windowMs: 60_000,
    });
    if (!rl.ok) return rl.response;

    const declaredLen = Number(req.headers.get("content-length") || 0);
    if (Number.isFinite(declaredLen) && declaredLen > MAX_XRAY_FILE_BYTES + 64 * 1024) {
      return NextResponse.json(
        { error: "Upload exceeds the 4 MB limit." },
        { status: 413, headers: NO_STORE }
      );
    }

    const ct = (req.headers.get("content-type") || "").toLowerCase();

    if (ct.includes("multipart/form-data")) {
      let form: FormData;
      try {
        form = await req.formData();
      } catch {
        return NextResponse.json(
          { error: "Invalid multipart upload." },
          { status: 400, headers: NO_STORE }
        );
      }

      const file = form.get("file");
      const jdRaw = String(form.get("jobDescription") || "").trim();

      if (!file || !(file instanceof File)) {
        return NextResponse.json(
          { error: "Please attach a PDF, DOCX, or TXT resume file." },
          { status: 400, headers: NO_STORE }
        );
      }

      if (file.size <= 0) {
        return NextResponse.json(
          { error: "Uploaded file is empty." },
          { status: 400, headers: NO_STORE }
        );
      }

      if (file.size > MAX_XRAY_FILE_BYTES) {
        return NextResponse.json(
          { error: "File exceeds the 4 MB limit." },
          { status: 413, headers: NO_STORE }
        );
      }

      const buffer = Buffer.from(await file.arrayBuffer());
      if (buffer.length > MAX_XRAY_FILE_BYTES) {
        return NextResponse.json(
          { error: "File exceeds the 4 MB limit." },
          { status: 413, headers: NO_STORE }
        );
      }

      try {
        const report = await runAtsXrayFromBuffer({
          buffer,
          fileName: file.name || "resume.pdf",
          mimeType: file.type,
          jobDescription: jdRaw || undefined,
        });
        const anonId = req.headers.get("x-farnavi-anon-id") || req.cookies.get("fnv_anon_id")?.value || undefined;
        await recordFunnelEvent({ event: "xray_run", anonId, meta: { source: "upload", format: report.sourceType || "file" } });
        return NextResponse.json({ ok: true, report }, { status: 200, headers: NO_STORE });
      } catch (err: any) {
        if (err?.code === "UNSUPPORTED_FILE_TYPE") {
          return NextResponse.json({ error: err.message }, { status: 400, headers: NO_STORE });
        }
        if (err?.code === "PARSE_TIMEOUT") {
          return NextResponse.json({ error: err.message }, { status: 408, headers: NO_STORE });
        }
        const msg = String(err?.message || "");
        if (/maximum allowed|too many entries|exceeds/i.test(msg)) {
          return NextResponse.json({ error: msg }, { status: 413, headers: NO_STORE });
        }
        if (/corrupt|invalid|password|encrypted|zip|word\/document\.xml|pdf/i.test(msg)) {
          return NextResponse.json(
            { error: "Could not parse this file. Please upload a non-corrupted PDF, DOCX, or TXT resume." },
            { status: 422, headers: NO_STORE }
          );
        }
        throw err;
      }
    }

    const rawTextBody = await req.text();
    if (Buffer.byteLength(rawTextBody, "utf8") > 128 * 1024) {
      return NextResponse.json(
        { error: "JSON payload exceeds limit." },
        { status: 413, headers: NO_STORE }
      );
    }

    let rawJson: unknown = null;
    try {
      rawJson = JSON.parse(rawTextBody);
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400, headers: NO_STORE }
      );
    }

    const parsed = JsonXraySchema.safeParse(rawJson);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid ATS X-Ray request", issues: parsed.error.flatten() },
        { status: 400, headers: NO_STORE }
      );
    }

    const report = runAtsXrayFromText({
      rawText: parsed.data.text,
      sourceType: "paste",
      jobDescription: parsed.data.jobDescription,
    });

    const anonId = req.headers.get("x-farnavi-anon-id") || req.cookies.get("fnv_anon_id")?.value || undefined;
    await recordFunnelEvent({ event: "xray_run", anonId, meta: { source: "paste", format: "text" } });
    return NextResponse.json({ ok: true, report }, { status: 200, headers: NO_STORE });
  } catch (err) {
    console.error("[POST /api/public/ats-xray]", err);
    return NextResponse.json(
      { error: "Failed to analyze resume." },
      { status: 500, headers: NO_STORE }
    );
  }
}
