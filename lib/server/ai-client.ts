export type AiModelRole = "writing" | "analysis" | "vision";

export interface AiRuntimeStatus {
  configured: boolean;
  provider: string;
  model: string;
  models: Record<AiModelRole, string>;
  baseUrl: string;
  modeLabel: string;
}

export function resolveAiModelForRole(role: AiModelRole = "writing"): string {
  const fallback = (process.env.AI_MODEL || "deepseek-chat").trim() || "deepseek-chat";
  const envByRole: Record<AiModelRole, string | undefined> = {
    writing: process.env.AI_MODEL_WRITING,
    analysis: process.env.AI_MODEL_ANALYSIS,
    vision: process.env.AI_MODEL_VISION,
  };
  const specific = (envByRole[role] || "").trim();
  return specific || fallback;
}

export function getAiStatus(): AiRuntimeStatus {
  const apiKey = (process.env.AI_API_KEY || "").trim();
  const provider = (process.env.AI_PROVIDER || "deepseek").trim();
  const baseUrl = (process.env.AI_BASE_URL || "https://api.deepseek.com/v1").replace(/\/+$/, "");
  const models: Record<AiModelRole, string> = {
    writing: resolveAiModelForRole("writing"),
    analysis: resolveAiModelForRole("analysis"),
    vision: resolveAiModelForRole("vision"),
  };
  const model = models.writing;
  const configured = apiKey.length >= 8;

  return {
    configured,
    provider,
    model,
    models,
    baseUrl,
    modeLabel: configured ? `${provider.toUpperCase()} (${model})` : "Smart Local Engine",
  };
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

function resolveAiTimeoutMs(): number {
  const raw = Number(process.env.AI_TIMEOUT_MS || 25_000);
  if (!Number.isFinite(raw)) return 25_000;
  return Math.min(45_000, Math.max(500, Math.floor(raw)));
}

function createLinkedAbortController(parentSignal?: AbortSignal, timeoutMs?: number) {
  const controller = new AbortController();
  let timedOut = false;
  let abortedByParent = false;

  const onParentAbort = () => {
    abortedByParent = true;
    controller.abort(parentSignal?.reason);
  };

  if (parentSignal) {
    if (parentSignal.aborted) {
      abortedByParent = true;
      controller.abort(parentSignal.reason);
    } else {
      parentSignal.addEventListener("abort", onParentAbort, { once: true });
    }
  }

  const timer =
    typeof timeoutMs === "number" && timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  return {
    signal: controller.signal,
    get timedOut() {
      return timedOut;
    },
    get abortedByParent() {
      return abortedByParent || Boolean(parentSignal?.aborted);
    },
    cleanup() {
      if (timer) clearTimeout(timer);
      if (parentSignal) parentSignal.removeEventListener("abort", onParentAbort);
    },
  };
}

export function stripMarkdownJsonFences(raw: string): string {
  return raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

export async function callAiJson<T = Record<string, any>>(params: {
  messages: ChatMessage[];
  role?: AiModelRole;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
}): Promise<
  | { ok: true; data: T; provider: string; model: string }
  | { ok: false; reason: string; aborted?: boolean; upstreamError?: boolean }
> {
  const status = getAiStatus();
  const apiKey = (process.env.AI_API_KEY || "").trim();
  const model = resolveAiModelForRole(params.role ?? "writing");

  if (!status.configured || !apiKey) {
    return { ok: false, reason: "AI provider not configured" };
  }
  if (params.signal?.aborted) {
    return { ok: false, reason: "AI request aborted", aborted: true };
  }

  const linked = createLinkedAbortController(params.signal, resolveAiTimeoutMs());
  try {
    const res = await fetch(`${status.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: params.temperature ?? 0.35,
        max_tokens: Math.min(2400, params.maxTokens ?? 1600),
        response_format: { type: "json_object" },
        messages: params.messages,
      }),
      signal: linked.signal,
    });

    if (!res.ok) {
      // Never propagate raw upstream error text to clients
      console.warn(`[ai-client] Upstream HTTP ${res.status} from ${status.provider}`);
      return { ok: false, reason: `Upstream HTTP ${res.status}`, upstreamError: true };
    }

    const json = await res.json();
    const rawContent: string = json?.choices?.[0]?.message?.content || "";
    if (!rawContent) {
      return { ok: false, reason: "Empty model response", upstreamError: true };
    }

    const parsed = JSON.parse(stripMarkdownJsonFences(rawContent)) as T;
    return { ok: true, data: parsed, provider: status.provider, model };
  } catch (err: any) {
    if (linked.abortedByParent) {
      return { ok: false, reason: "AI request aborted", aborted: true };
    }
    const isAbort = err?.name === "AbortError" || linked.timedOut;
    console.warn(`[ai-client] ${isAbort ? "Request timed out" : "Request failed"}`);
    return {
      ok: false,
      reason: isAbort ? "AI timeout" : "AI request failed",
      upstreamError: true,
    };
  } finally {
    linked.cleanup();
  }
}

export async function callAiJsonStream<T = Record<string, any>>(params: {
  messages: ChatMessage[];
  role?: AiModelRole;
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  onToken?: (chunk: string) => void;
}): Promise<
  | { ok: true; data: T; rawText: string; provider: string; model: string; emittedAnyToken: boolean }
  | { ok: false; reason: string; aborted?: boolean; upstreamError?: boolean; emittedAnyToken: boolean }
> {
  const status = getAiStatus();
  const apiKey = (process.env.AI_API_KEY || "").trim();
  const model = resolveAiModelForRole(params.role ?? "writing");

  if (!status.configured || !apiKey) {
    return { ok: false, reason: "AI provider not configured", emittedAnyToken: false };
  }
  if (params.signal?.aborted) {
    return { ok: false, reason: "AI request aborted", aborted: true, emittedAnyToken: false };
  }

  const linked = createLinkedAbortController(params.signal, resolveAiTimeoutMs());
  let emittedAnyToken = false;
  let fullText = "";

  try {
    const res = await fetch(`${status.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        stream: true,
        temperature: params.temperature ?? 0.35,
        max_tokens: Math.min(2400, params.maxTokens ?? 1600),
        response_format: { type: "json_object" },
        messages: params.messages,
      }),
      signal: linked.signal,
    });

    if (!res.ok) {
      console.warn(`[ai-client] Upstream stream HTTP ${res.status} from ${status.provider}`);
      return { ok: false, reason: `Upstream HTTP ${res.status}`, upstreamError: true, emittedAnyToken: false };
    }

    const contentType = (res.headers.get("content-type") || "").toLowerCase();
    // Some OpenAI-compatible gateways return plain JSON even when stream=true
    if (contentType.includes("application/json")) {
      const json = await res.json();
      const rawContent: string = json?.choices?.[0]?.message?.content || "";
      if (!rawContent) {
        return { ok: false, reason: "Empty model response", upstreamError: true, emittedAnyToken: false };
      }
      emittedAnyToken = true;
      params.onToken?.(rawContent);
      const parsed = JSON.parse(stripMarkdownJsonFences(rawContent)) as T;
      return { ok: true, data: parsed, rawText: rawContent, provider: status.provider, model, emittedAnyToken };
    }

    if (!res.body) {
      return { ok: false, reason: "Empty stream body", upstreamError: true, emittedAnyToken: false };
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith("data:")) continue;
        const payload = trimmed.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const parsedChunk = JSON.parse(payload);
          const delta: string = parsedChunk?.choices?.[0]?.delta?.content ?? "";
          if (delta) {
            emittedAnyToken = true;
            fullText += delta;
            params.onToken?.(delta);
          }
        } catch {
          // Ignore partial or non-JSON SSE keepalive lines
        }
      }
    }

    if (!fullText.trim()) {
      return { ok: false, reason: "Empty model stream", upstreamError: true, emittedAnyToken };
    }

    const parsed = JSON.parse(stripMarkdownJsonFences(fullText)) as T;
    return { ok: true, data: parsed, rawText: fullText, provider: status.provider, model, emittedAnyToken };
  } catch (err: any) {
    if (linked.abortedByParent) {
      return { ok: false, reason: "AI request aborted", aborted: true, emittedAnyToken };
    }
    const isAbort = err?.name === "AbortError" || linked.timedOut;
    console.warn(`[ai-client] Stream ${isAbort ? "timed out" : "failed"}`);
    return {
      ok: false,
      reason: isAbort ? "AI timeout" : "AI stream failed",
      upstreamError: true,
      emittedAnyToken,
    };
  } finally {
    linked.cleanup();
  }
}

export { BANNED_AI_CLICHES_RULE } from "@/lib/server/ai-fact-guard";

export const ANTI_HALLUCINATION_RULE =
  "STRICT ANTI-HALLUCINATION RULE: Never invent metrics, percentages, revenue figures, team sizes, dates, degrees, certifications, skills, or employers that are not present in the user's resume. Whenever a metric would strengthen a bullet point but is not provided in the source resume, you MUST insert a clear bracketed placeholder such as [X%] or [N] (e.g. [N users], [$Xk]) so the user can fill in their real verified number. Never fabricate experience to fill job-description gaps; list missing requirements separately as criticalGaps instead.";

export async function callAiVisionPdfJson<T = Record<string, any>>(params: {
  pdfBuffer: Buffer;
  fileName: string;
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
  signal?: AbortSignal;
}): Promise<
  | { ok: true; data: T; provider: string; model: string }
  | { ok: false; reason: string; aborted?: boolean; upstreamError?: boolean }
> {
  const status = getAiStatus();
  const apiKey = (process.env.AI_API_KEY || "").trim();
  const model = resolveAiModelForRole("vision");

  if (!status.configured || !apiKey) {
    return { ok: false, reason: "AI vision provider not configured" };
  }
  if (params.signal?.aborted) {
    return { ok: false, reason: "AI vision request aborted", aborted: true };
  }

  const MAX_VISION_PDF_BYTES = 6 * 1024 * 1024;
  if (params.pdfBuffer.length === 0 || params.pdfBuffer.length > MAX_VISION_PDF_BYTES) {
    return { ok: false, reason: "PDF exceeds Vision 6 MB payload cap" };
  }

  const base64Pdf = params.pdfBuffer.toString("base64");
  const safeName = (params.fileName || "resume.pdf").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
  const linked = createLinkedAbortController(params.signal, Math.max(resolveAiTimeoutMs(), 30_000));

  try {
    const res = await fetch(`${status.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        max_tokens: Math.min(3000, params.maxTokens ?? 2200),
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: params.systemPrompt },
          {
            role: "user",
            content: [
              { type: "text", text: params.userPrompt },
              {
                type: "file",
                file: {
                  filename: safeName,
                  file_data: `data:application/pdf;base64,${base64Pdf}`,
                },
              },
            ],
          },
        ],
      }),
      signal: linked.signal,
    });

    if (!res.ok) {
      console.warn(`[ai-client] Vision upstream HTTP ${res.status} from ${status.provider}`);
      return { ok: false, reason: `Upstream HTTP ${res.status}`, upstreamError: true };
    }

    const json = await res.json();
    const rawContent: string = json?.choices?.[0]?.message?.content || "";
    if (!rawContent) {
      return { ok: false, reason: "Empty vision model response", upstreamError: true };
    }

    const parsed = JSON.parse(stripMarkdownJsonFences(rawContent)) as T;
    return { ok: true, data: parsed, provider: status.provider, model };
  } catch (err: any) {
    if (linked.abortedByParent) {
      return { ok: false, reason: "AI vision request aborted", aborted: true };
    }
    const isAbort = err?.name === "AbortError" || linked.timedOut;
    console.warn(`[ai-client] Vision ${isAbort ? "timed out" : "failed"}`);
    return {
      ok: false,
      reason: isAbort ? "AI vision timeout" : "AI vision request failed",
      upstreamError: true,
    };
  } finally {
    linked.cleanup();
  }
}