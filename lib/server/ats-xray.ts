import {
  extractLinesFromDocxBuffer,
  extractLinesFromPdfBuffer,
  parseResumeLinesDeterministic,
  parseResumeTextDeterministic,
  type ImportParseResult,
} from "@/lib/server/import-parser";
import {
  analyzeResume,
  type AnalysisCheckItem,
  type JobMatchAnalysis,
} from "@/lib/server/resume-analyzer";

export const MAX_XRAY_FILE_BYTES = 4 * 1024 * 1024; // 4 MB cap for public unauthenticated uploads
export const MAX_XRAY_TEXT_CHARS = 30_000;
export const MAX_XRAY_JD_CHARS = 15_000;
export const XRAY_PARSE_TIMEOUT_MS = 10_000;

export interface AtsXrayReport {
  parseHealth: "healthy" | "degraded" | "unreadable";
  overallScore: number;
  grade: "Excellent" | "Strong" | "Good" | "Needs Work";
  parseRate: number;
  wordCount: number;
  estimatedPages: number;
  sourceType: "pdf" | "docx" | "txt" | "paste";
  fileName?: string;
  scannedPdfLikely: boolean;
  multiColumnRisk: boolean;
  detectedSections: string[];
  detectedFields: Array<{ label: string; value: string; ok: boolean }>;
  subscores: {
    ats: number;
    impact: number;
    language: number;
    recruiter: number;
  };
  topBlockers: Array<Pick<AnalysisCheckItem, "code" | "title" | "severity" | "message" | "section" | "impactPoints">>;
  rawExtractedText: string;
  jobMatch?: JobMatchAnalysis;
}

function buildXrayFromImportResult(params: {
  importResult: ImportParseResult;
  rawText: string;
  sourceType: "pdf" | "docx" | "txt" | "paste";
  fileName?: string;
  jobDescription?: string;
}): AtsXrayReport {
  const { importResult, rawText, sourceType, fileName, jobDescription } = params;
  const parsed = importResult.parsed;

  const jdClean = (jobDescription || "").trim().slice(0, MAX_XRAY_JD_CHARS);
  const analysis = analyzeResume({
    content: parsed,
    seriesId: "11",
    jobDescription: jdClean.length >= 30 ? jdClean : undefined,
  });

  const scannedPdfLikely = sourceType === "pdf" && importResult.stats.rawChars < 120;
  const multiColumnRisk =
    !scannedPdfLikely &&
    rawText.split(/\r?\n/).some((line) => /\s{5,}/.test(line.trim())) &&
    importResult.stats.experienceCount === 0;

  let parseHealth: AtsXrayReport["parseHealth"] = "healthy";
  if (scannedPdfLikely || importResult.stats.rawChars < 80 || analysis.atsView.parseRate < 50) {
    parseHealth = "unreadable";
  } else if (
    multiColumnRisk ||
    analysis.atsView.parseRate < 75 ||
    importResult.stats.experienceCount === 0
  ) {
    parseHealth = "degraded";
  }

  const topBlockers = analysis.checks
    .filter((c) => c.severity === "error" || c.severity === "warning")
    .sort((a, b) => {
      if (a.severity !== b.severity) return a.severity === "error" ? -1 : 1;
      return b.impactPoints - a.impactPoints;
    })
    .slice(0, 5)
    .map((c) => ({
      code: c.code,
      title: c.title,
      severity: c.severity,
      message: c.message,
      section: c.section,
      impactPoints: c.impactPoints,
    }));

  return {
    parseHealth,
    overallScore: analysis.overallScore,
    grade: analysis.grade,
    parseRate: analysis.atsView.parseRate,
    wordCount: analysis.stats.wordCount,
    estimatedPages: analysis.atsView.estimatedPages,
    sourceType,
    ...(fileName ? { fileName } : {}),
    scannedPdfLikely,
    multiColumnRisk,
    detectedSections: importResult.stats.detectedSections,
    detectedFields: analysis.atsView.detectedFields,
    subscores: analysis.subscores,
    topBlockers,
    rawExtractedText: rawText.slice(0, 12_000),
    ...(analysis.jobMatch ? { jobMatch: analysis.jobMatch } : {}),
  };
}

export function runAtsXrayFromText(params: {
  rawText: string;
  sourceType?: "txt" | "paste";
  fileName?: string;
  jobDescription?: string;
}): AtsXrayReport {
  const sourceType = params.sourceType ?? "paste";
  const cleaned = String(params.rawText || "").trim().slice(0, MAX_XRAY_TEXT_CHARS);
  const importResult = parseResumeTextDeterministic(cleaned, { sourceType, fileName: params.fileName });
  return buildXrayFromImportResult({
    importResult,
    rawText: cleaned,
    sourceType,
    fileName: params.fileName,
    jobDescription: params.jobDescription,
  });
}

function hasPdfMagic(buf: Buffer): boolean {
  return buf.length >= 5 && buf.subarray(0, 5).toString("ascii") === "%PDF-";
}

function hasDocxZipMagic(buf: Buffer): boolean {
  return (
    buf.length >= 4 &&
    buf[0] === 0x50 &&
    buf[1] === 0x4b &&
    buf[2] === 0x03 &&
    buf[3] === 0x04
  );
}

function hasBinaryExecutableHeader(buf: Buffer): boolean {
  if (buf.length >= 2 && buf[0] === 0x4d && buf[1] === 0x5a) return true; // MZ (PE/EXE)
  if (buf.length >= 4 && buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) return true; // ELF
  if (buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return true; // PNG
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true; // JPEG
  return false;
}

function decodeStrictUtf8Text(buf: Buffer): string {
  if (buf.includes(0) || hasBinaryExecutableHeader(buf) || hasPdfMagic(buf) || hasDocxZipMagic(buf)) {
    throw Object.assign(
      new Error("Invalid text file. Upload a valid UTF-8 TXT, PDF, or DOCX resume."),
      { code: "UNSUPPORTED_FILE_TYPE" }
    );
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    throw Object.assign(
      new Error("Invalid UTF-8 text file. Upload a valid UTF-8 TXT, PDF, or DOCX resume."),
      { code: "UNSUPPORTED_FILE_TYPE" }
    );
  }
}

async function withParseTimeout<T>(promise: Promise<T>, timeoutMs = XRAY_PARSE_TIMEOUT_MS): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(
            Object.assign(
              new Error("Resume parsing timed out. Please upload a smaller or text-based resume."),
              { code: "PARSE_TIMEOUT" }
            )
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export async function runAtsXrayFromBuffer(params: {
  buffer: Buffer;
  fileName: string;
  mimeType?: string;
  jobDescription?: string;
  timeoutMs?: number;
}): Promise<AtsXrayReport> {
  const name = (params.fileName || "resume").trim();
  const lower = name.toLowerCase();
  const mime = (params.mimeType || "").toLowerCase();
  const timeoutMs = params.timeoutMs ?? XRAY_PARSE_TIMEOUT_MS;

  const claimsPdf = lower.endsWith(".pdf") || mime === "application/pdf";
  const claimsDocx =
    lower.endsWith(".docx") ||
    mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  const claimsTxt =
    lower.endsWith(".txt") ||
    lower.endsWith(".md") ||
    mime.startsWith("text/plain") ||
    mime.startsWith("text/markdown");

  const pdfMagic = hasPdfMagic(params.buffer);
  const docxMagic = hasDocxZipMagic(params.buffer);

  // Strict magic-byte enforcement: never trust spoofed .pdf or .docx extensions/MIME types
  if (claimsPdf) {
    if (!pdfMagic) {
      throw Object.assign(
        new Error("Invalid PDF file header. Please upload a real PDF document."),
        { code: "UNSUPPORTED_FILE_TYPE" }
      );
    }
    const lines = await withParseTimeout(extractLinesFromPdfBuffer(params.buffer), timeoutMs);
    const rawText = lines.map((l) => l.text).join("\n");
    const importResult = parseResumeLinesDeterministic(lines, { sourceType: "pdf", fileName: name });
    return buildXrayFromImportResult({
      importResult,
      rawText,
      sourceType: "pdf",
      fileName: name,
      jobDescription: params.jobDescription,
    });
  }

  if (claimsDocx) {
    if (!docxMagic) {
      throw Object.assign(
        new Error("Invalid DOCX file header. Please upload a real Word (.docx) document."),
        { code: "UNSUPPORTED_FILE_TYPE" }
      );
    }
    const lines = await withParseTimeout(extractLinesFromDocxBuffer(params.buffer), timeoutMs);
    const rawText = lines.map((l) => l.text).join("\n");
    const importResult = parseResumeLinesDeterministic(lines, { sourceType: "docx", fileName: name });
    return buildXrayFromImportResult({
      importResult,
      rawText,
      sourceType: "docx",
      fileName: name,
      jobDescription: params.jobDescription,
    });
  }

  if (claimsTxt) {
    const rawText = decodeStrictUtf8Text(params.buffer);
    return runAtsXrayFromText({
      rawText,
      sourceType: "txt",
      fileName: name,
      jobDescription: params.jobDescription,
    });
  }

  // Fallback by real magic bytes when extension/MIME is omitted
  if (pdfMagic) {
    const lines = await withParseTimeout(extractLinesFromPdfBuffer(params.buffer), timeoutMs);
    const rawText = lines.map((l) => l.text).join("\n");
    const importResult = parseResumeLinesDeterministic(lines, { sourceType: "pdf", fileName: name });
    return buildXrayFromImportResult({
      importResult,
      rawText,
      sourceType: "pdf",
      fileName: name,
      jobDescription: params.jobDescription,
    });
  }

  throw Object.assign(new Error("Unsupported file type. Upload a PDF, DOCX, or TXT resume."), {
    code: "UNSUPPORTED_FILE_TYPE",
  });
}
