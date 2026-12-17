import type { ImportParseResult } from "@/lib/server/import-parser";
import { extractPaywallError, PaywallError } from "@/lib/api/entitlements-client";

export type { ImportParseResult };

export async function apiParseResumeFile(
  file: File,
  opts?: { forceVision?: boolean; signal?: AbortSignal }
): Promise<ImportParseResult> {
  const form = new FormData();
  form.append("file", file);
  if (opts?.forceVision) {
    form.append("forceVision", "true");
  }
  const res = await fetch("/api/import/parse", {
    method: "POST",
    body: form,
    signal: opts?.signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const pw = extractPaywallError(res.status, data);
    if (pw) throw new PaywallError(pw);
    throw new Error(data?.error || `Import failed (${res.status})`);
  }
  return data as ImportParseResult;
}

export async function apiParseResumeText(
  text: string,
  sourceType: "paste" | "linkedin" = "paste",
  linkedinUrl?: string,
  opts?: { signal?: AbortSignal }
): Promise<ImportParseResult> {
  const res = await fetch("/api/import/parse", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, sourceType, linkedinUrl }),
    signal: opts?.signal,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const pw = extractPaywallError(res.status, data);
    if (pw) throw new PaywallError(pw);
    throw new Error(data?.error || `Import failed (${res.status})`);
  }
  return data as ImportParseResult;
}