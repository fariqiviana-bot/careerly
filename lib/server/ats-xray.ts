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

export async function runAtsXrayFromBuffer(params: {
  buffer: Buffer;
  fileName: string;
  mimeType?: string;
  jobDescription?: string;
}): Promise<AtsXrayReport> {
  const name = (params.fileName || "resume").trim();
  const lower = name.toLowerCase();
  const mime = (params.mimeType || "").toLowerCase();

  const isPdf =
    lower.endsWith(".pdf") ||
    mime === "application/pdf" ||
    params.buffer.subarray(0, 5).toString("ascii") === "%PDF-";

  const isDocx =
    lower.endsWith(".docx") ||
    mime === "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

  const isTxt =
    lower.endsWith(".txt") ||
    lower.endsWith(".md") ||
    mime.startsWith("text/plain") ||
    mime.startsWith("text/markdown");

  if (isPdf) {
    const lines = await extractLinesFromPdfBuffer(params.buffer);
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

  if (isDocx) {
    const lines = await extractLinesFromDocxBuffer(params.buffer);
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

  if (isTxt) {
    const rawText = params.buffer.toString("utf8");
    return runAtsXrayFromText({
      rawText,
      sourceType: "txt",
      fileName: name,
      jobDescription: params.jobDescription,
    });
  }

  throw Object.assign(new Error("Unsupported file type. Upload a PDF, DOCX, or TXT resume."), {
    code: "UNSUPPORTED_FILE_TYPE",
  });
}
