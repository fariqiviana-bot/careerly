import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { recordFunnelEvent } from "@/lib/server/telemetry";
import { getUserEntitlements } from "@/lib/server/entitlements";
import { getAiStatus } from "@/lib/server/ai-client";
import {
  checkVisionImportEligibility,
  detectPromptInjection,
  guardVisionImport,
} from "@/lib/server/ai-guard";
import {
  evaluatePdfImportQualityGate,
  extractLinesFromDocxBuffer,
  extractLinesFromPdfBuffer,
  getPdfPageCount,
  maybeEnhanceWithAI,
  parsePdfWithVisionFallback,
  parseResumeLinesDeterministic,
  parseResumeTextDeterministic,
} from "@/lib/server/import-parser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_PASTE_BYTES = 250 * 1024;

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const rl = await enforceRateLimit(req, {
      scope: "import:parse",
      limit: 20,
      windowMs: 60_000,
      keySuffix: auth.user.id,
    });
    if (!rl.ok) return rl.response;

    const ent = getUserEntitlements(auth.user);
    const runSafeEnhance = async (
      rawText: string,
      base: ReturnType<typeof parseResumeTextDeterministic>
    ) => {
      if (!ent.can.aiWriting || detectPromptInjection([rawText])) {
        return base;
      }
      return maybeEnhanceWithAI(rawText, base);
    };

    const contentType = req.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const declaredMultipartLen = Number(req.headers.get("content-length") || 0);
      if (declaredMultipartLen > MAX_FILE_BYTES + 64 * 1024) {
        return NextResponse.json({ error: "File exceeds the 10 MB limit." }, { status: 413 });
      }
      let form: FormData;
      try {
        form = await req.formData();
      } catch (formErr: any) {
        const msg = String(formErr?.message || "").toLowerCase();
        if (
          msg.includes("size") ||
          msg.includes("limit") ||
          msg.includes("exceeded") ||
          msg.includes("too large") ||
          msg.includes("body")
        ) {
          return NextResponse.json({ error: "File exceeds the 10 MB limit." }, { status: 413 });
        }
        return NextResponse.json({ error: "Invalid multipart form upload." }, { status: 400 });
      }
      const file = form.get("file");
      const forceVisionRaw = String(form.get("forceVision") || form.get("useVision") || "").trim().toLowerCase();
      const forceVision = forceVisionRaw === "1" || forceVisionRaw === "true";

      if (!file || !(file instanceof File)) {
        return NextResponse.json(
          { error: "No file uploaded. Please attach a .pdf, .docx, or .txt resume." },
          { status: 400 }
        );
      }

      if (file.size === 0) {
        return NextResponse.json({ error: "Uploaded file is empty." }, { status: 400 });
      }
      if (file.size > MAX_FILE_BYTES) {
        return NextResponse.json({ error: "File exceeds the 10 MB limit." }, { status: 413 });
      }

      const fileName = file.name || "resume";
      const ext = fileName.split(".").pop()?.toLowerCase() || "";
      const buffer = Buffer.from(await file.arrayBuffer());

      let base: ReturnType<typeof parseResumeLinesDeterministic> | null = null;
      let rawText = "";

      if (ext === "pdf" || file.type === "application/pdf") {
        const headLatin = buffer.subarray(0, 1024).toString("latin1");
        if (!headLatin.includes("%PDF-")) {
          return NextResponse.json(
            { error: "Invalid PDF file. Please upload a valid PDF document." },
            { status: 400 }
          );
        }

        // Step 1: Fast deterministic unpdf text extraction
        let lines: Awaited<ReturnType<typeof extractLinesFromPdfBuffer>> = [];
        let pdfExtractFailed = false;
        try {
          lines = await extractLinesFromPdfBuffer(buffer);
        } catch (pdfErr) {
          console.warn("[POST /api/import/parse] PDF extract error:", pdfErr);
          pdfExtractFailed = true;
        }

        const pageCount = await getPdfPageCount(buffer);
        rawText = lines.map((l) => l.text).join("\n");
        const hasReadableText = !pdfExtractFailed && rawText.trim().length >= 15;
        if (hasReadableText) {
          base = parseResumeLinesDeterministic(lines, { sourceType: "pdf", fileName });
          base.stats.pageCount = pageCount;
        }

        // Step 2: Deterministic Quality Gate for Vision Fallback
        const qualityGate = evaluatePdfImportQualityGate({
          rawText,
          pageCount,
          base,
          forceVision,
        });

        // If user explicitly requested Vision, enforce paywall/verified-email gate immediately
        if (forceVision) {
          const preCheck = checkVisionImportEligibility(auth.user);
          if (!preCheck.ok) return preCheck.response;
        }

        // Step 3: Vision Multimodal Fallback (only when quality gate fires & AI provider is configured)
        const aiConfigured = getAiStatus().configured;
        if (qualityGate.shouldUseVision && aiConfigured) {
          const visionGuard = await guardVisionImport({ req, user: auth.user });
          if (!visionGuard.ok) {
            // If user explicitly forced Vision or deterministic extraction failed completely, surface paywall/quota error
            if (forceVision || !base) return visionGuard.response;
          } else {
            const visionRes = await parsePdfWithVisionFallback({
              pdfBuffer: buffer,
              fileName,
              pageCount,
              base,
              reasons: qualityGate.reasons,
              signal: req.signal,
            });

            if (visionRes.ok) {
              visionRes.result.stats.visionCreditsRemaining = visionGuard.remaining;
              await recordFunnelEvent({ event: "resume_imported", userId: auth.user.id, meta: { source: "vision", format: "pdf" } });
              return NextResponse.json(visionRes.result);
            }

            // Refund Vision credit ONLY on upstream error when NOT manually aborted
            await visionGuard
              .refund({
                upstreamError: Boolean(visionRes.upstreamError),
                aborted: Boolean(visionRes.aborted || req.signal.aborted),
              })
              .catch(() => {});

            if (visionRes.injectionBlocked) {
              return NextResponse.json(
                { error: visionRes.reason, code: "PROMPT_INJECTION_BLOCKED" },
                { status: 400 }
              );
            }
          }
        }

        if (!base) {
          return NextResponse.json(
            {
              error: pdfExtractFailed
                ? "Could not read this PDF file. It may be corrupted or password-protected."
                : "Could not extract readable text from this PDF. If it is a scanned image PDF, please paste the text or upload a text-based PDF/DOCX.",
              visionEligible: qualityGate.shouldUseVision,
              visionReasons: qualityGate.reasons,
            },
            { status: 422 }
          );
        }

        base.stats.visionUsed = false;
        base.stats.visionEligible = qualityGate.shouldUseVision;
        if (qualityGate.shouldUseVision) {
          base.stats.visionReasons = qualityGate.reasons;
        }
      } else if (
        ext === "docx" ||
        file.type === "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      ) {
        const isZipMagic = buffer.length >= 4 && buffer[0] === 0x50 && buffer[1] === 0x4b;
        if (!isZipMagic) {
          return NextResponse.json(
            { error: "Invalid DOCX file. Please upload a valid Word (.docx) document." },
            { status: 400 }
          );
        }
        let lines;
        try {
          lines = await extractLinesFromDocxBuffer(buffer);
        } catch (docxErr: any) {
          const msg = String(docxErr?.message || "Invalid or unsupported DOCX file.");
          const status = /maximum allowed|too many entries/i.test(msg) ? 413 : 422;
          return NextResponse.json({ error: msg }, { status });
        }
        rawText = lines.map((l) => l.text).join("\n");
        if (rawText.trim().length < 15) {
          return NextResponse.json(
            { error: "Could not extract readable text from this DOCX file." },
            { status: 422 }
          );
        }
        base = parseResumeLinesDeterministic(lines, { sourceType: "docx", fileName });
      } else if (ext === "txt" || file.type.startsWith("text/")) {
        rawText = buffer.toString("utf-8");
        base = parseResumeTextDeterministic(rawText, { sourceType: "txt", fileName });
      } else {
        return NextResponse.json(
          { error: `Unsupported file type ".${ext}". Please upload PDF, DOCX, or TXT.` },
          { status: 400 }
        );
      }

      const finalResult = await runSafeEnhance(rawText, base);
      await recordFunnelEvent({ event: "resume_imported", userId: auth.user.id, meta: { source: "upload", format: ext || "file" } });
      return NextResponse.json(finalResult);
    }

    const declaredLen = Number(req.headers.get("content-length") || 0);
    if (declaredLen > MAX_PASTE_BYTES) {
      return NextResponse.json({ error: "Pasted text exceeds the 250 KB limit." }, { status: 413 });
    }
    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_PASTE_BYTES) {
      return NextResponse.json({ error: "Pasted text exceeds the 250 KB limit." }, { status: 413 });
    }

    let body: any = null;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
    }

    const text = typeof body?.text === "string" ? body.text.trim() : "";
    const sourceType = body?.sourceType === "linkedin" ? "linkedin" : "paste";
    const linkedinUrl = typeof body?.linkedinUrl === "string" ? body.linkedinUrl.trim() : "";

    if (text.length < 20) {
      return NextResponse.json(
        {
          error:
            sourceType === "linkedin"
              ? "Please upload your LinkedIn 'Save to PDF' file or paste your LinkedIn profile text below."
              : "Please paste at least a few lines of your resume text.",
        },
        { status: 400 }
      );
    }

    const base = parseResumeTextDeterministic(text, { sourceType });
    if (linkedinUrl && !base.parsed.linkedin) {
      base.parsed.linkedin = linkedinUrl.replace(/^https?:\/\/(www\.)?/i, "");
    }
    const finalResult = await runSafeEnhance(text, base);
    await recordFunnelEvent({ event: "resume_imported", userId: auth.user.id, meta: { source: sourceType, format: "text" } });
    return NextResponse.json(finalResult);
  } catch (err) {
    console.error("[POST /api/import/parse]", err);
    return NextResponse.json({ error: "Failed to parse resume" }, { status: 500 });
  }
}