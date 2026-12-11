import type { AiRuntimeStatus } from "@/lib/server/ai-client";
import type { TailorCriticalGap, TailorProposal } from "@/app/api/ai/tailor/route";
import type { SummaryVariant } from "@/app/api/ai/summary/route";
import type { AiChatPatch } from "@/app/api/ai/chat/route";
import type { DirectSkillMatch, SemanticCriticalGap, TransferableSkillItem } from "@/lib/server/semantic-matcher";
import type { ParsedJobPosting } from "@/lib/server/job-parser";
import { extractPaywallError, PaywallError } from "@/lib/api/entitlements-client";

export type {
  AiRuntimeStatus,
  TailorProposal,
  TailorCriticalGap,
  SummaryVariant,
  AiChatPatch,
  DirectSkillMatch,
  TransferableSkillItem,
  SemanticCriticalGap,
  ParsedJobPosting,
};

export class JobClipFallbackError extends Error {
  public readonly code: string;
  public readonly fallbackToText: boolean;
  public readonly status: number;

  constructor(message: string, opts: { code?: string; fallbackToText?: boolean; status: number }) {
    super(message);
    this.name = "JobClipFallbackError";
    this.code = opts.code || "CLOSED_BOARD";
    this.fallbackToText = opts.fallbackToText ?? true;
    this.status = opts.status;
  }
}

export interface AiStreamCallbacks {
  signal?: AbortSignal;
  onStatus?: (status: { stage?: string; message?: string }) => void;
  onDelta?: (delta: { text?: string; stage?: string; progress?: number }) => void;
}

async function consumeAiSse<T>(res: Response, callbacks?: AiStreamCallbacks): Promise<T> {
  const ct = (res.headers.get("content-type") || "").toLowerCase();
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    const pw = extractPaywallError(res.status, errData);
    if (pw) throw new PaywallError(pw);
    throw new Error(errData?.error || `AI request failed (${res.status})`);
  }
  if (!ct.includes("text/event-stream") || !res.body) {
    return (await res.json()) as T;
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finalResult: T | null = null;
  let streamError: string | null = null;

  const processBlock = (block: string) => {
    const lines = block.split(/\r?\n/);
    let eventName = "message";
    const dataLines: string[] = [];
    for (const line of lines) {
      if (line.startsWith("event:")) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith("data:")) {
        dataLines.push(line.slice(5).trim());
      }
    }
    if (dataLines.length === 0) return;
    const rawData = dataLines.join("\n");
    let parsed: any = rawData;
    try {
      parsed = JSON.parse(rawData);
    } catch {
      // keep raw string
    }

    if (eventName === "status") {
      callbacks?.onStatus?.(typeof parsed === "object" && parsed ? parsed : { message: String(parsed) });
    } else if (eventName === "delta") {
      callbacks?.onDelta?.(typeof parsed === "object" && parsed ? parsed : { text: String(parsed) });
    } else if (eventName === "result") {
      finalResult = parsed as T;
    } else if (eventName === "error") {
      streamError = parsed?.error || "AI stream error";
    }
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = blocks.pop() ?? "";
      for (const block of blocks) {
        if (block.trim()) processBlock(block);
      }
    }
    if (buffer.trim()) processBlock(buffer);
  } finally {
    reader.releaseLock();
  }

  if (streamError) throw new Error(streamError);
  if (finalResult === null) throw new Error("AI stream ended without a result payload");
  return finalResult;
}

export async function apiGetAiStatus(): Promise<AiRuntimeStatus> {
  const res = await fetch("/api/ai/status", { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to check AI status");
  return res.json();
}

export async function apiGenerateBullets(payload: {
  role?: string;
  company?: string;
  existingBullet?: string;
  keyword?: string;
  tone?: "impact" | "concise" | "leadership";
  count?: number;
}): Promise<{ bullets: string[]; mode: string; provider: string; model: string; freeCreditsRemaining?: number }> {
  const res = await fetch("/api/ai/bullet", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const pw = extractPaywallError(res.status, data);
    if (pw) throw new PaywallError(pw);
    throw new Error(data?.error || "Bullet generation failed");
  }
  return data;
}

export async function apiGenerateSummaries(payload: {
  content: Record<string, any>;
  targetRole?: string;
  highlightSkills?: string[];
}): Promise<{ variants: SummaryVariant[]; mode: string; provider: string; model: string; freeCreditsRemaining?: number }> {
  const res = await fetch("/api/ai/summary", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const pw = extractPaywallError(res.status, data);
    if (pw) throw new PaywallError(pw);
    throw new Error(data?.error || "Summary generation failed");
  }
  return data;
}

export async function apiTailorResume(
  payload: {
    content: Record<string, any>;
    seriesId?: string;
    jobTitle?: string;
    company?: string;
    jobDescription: string;
    level: "conservative" | "balanced" | "turbo";
  },
  callbacks?: AiStreamCallbacks
): Promise<{
  proposals: TailorProposal[];
  criticalGaps?: TailorCriticalGap[];
  beforeMatch: number;
  estimatedAfterMatch: number;
  level: string;
  mode: string;
  provider: string;
  model: string;
}> {
  const res = await fetch("/api/ai/tailor", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: callbacks?.signal,
  });
  return consumeAiSse(res, callbacks);
}

export async function apiGenerateCoverLetter(
  payload: {
    content: Record<string, any>;
    jobTitle?: string;
    company?: string;
    jobDescription?: string;
    tone?: "confident" | "warm" | "executive";
  },
  callbacks?: AiStreamCallbacks
): Promise<{ coverLetter: Record<string, any>; mode: string; provider: string; model: string }> {
  const res = await fetch("/api/ai/cover-letter", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: callbacks?.signal,
  });
  return consumeAiSse(res, callbacks);
}

export async function apiTranslateResume(payload: {
  content: Record<string, any>;
  targetLanguage: string;
}): Promise<{ translated: Record<string, any> | null; mode: string; note?: string }> {
  const res = await fetch("/api/ai/translate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const pw = extractPaywallError(res.status, data);
    if (pw) throw new PaywallError(pw);
    throw new Error(data?.error || "Translation failed");
  }
  return data;
}

export async function apiAiChat(
  payload: {
    message: string;
    history: Array<{ role: "user" | "assistant"; content: string }>;
    content: Record<string, any>;
    seriesId?: string;
  },
  callbacks?: AiStreamCallbacks
): Promise<{ reply: string; patches: AiChatPatch[]; mode: string; provider: string; model: string }> {
  const res = await fetch("/api/ai/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: callbacks?.signal,
  });
  return consumeAiSse(res, callbacks);
}

export async function apiSemanticMatch(payload: {
  content: Record<string, any>;
  jobTitle?: string;
  company?: string;
  jobDescription: string;
}): Promise<{
  matchScore: number;
  directMatches: DirectSkillMatch[];
  transferableSkills: TransferableSkillItem[];
  criticalGaps: SemanticCriticalGap[];
  mode: string;
  provider: string;
  model: string;
  freeCreditsRemaining?: number;
}> {
  const res = await fetch("/api/ai/semantic-match", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const pw = extractPaywallError(res.status, data);
    if (pw) throw new PaywallError(pw);
    throw new Error(data?.error || "Semantic match failed");
  }
  return data;
}

export async function apiParseJobText(payload: {
  text: string;
  sourceUrl?: string;
  jobTitle?: string;
  company?: string;
}): Promise<{ job: ParsedJobPosting; sourceUrl: string | null; rawTextLength: number; mode: string }> {
  const res = await fetch("/api/jobs/parse-text", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || "Job parsing failed");
  return data;
}

export async function apiClipJob(payload: {
  url?: string;
  text?: string;
  title?: string;
  company?: string;
  source?: "web" | "paste" | "extension";
}): Promise<{
  job: ParsedJobPosting;
  sourceUrl: string | null;
  source: string;
  fetchedFromUrl: boolean;
  rawTextLength: number;
  mode: string;
}> {
  const res = await fetch("/api/jobs/clip", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 422 || data?.fallbackToText) {
      throw new JobClipFallbackError(
        data?.error || "This job board blocks automated clipping. Paste the job description below instead.",
        {
          code: String(data?.code || "CLOSED_BOARD"),
          fallbackToText: true,
          status: res.status,
        }
      );
    }
    throw new Error(data?.error || "Job clipping failed");
  }
  return data;
}