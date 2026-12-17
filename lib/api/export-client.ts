import type { ExportDocKind } from "@/lib/server/docx-injector";
import { extractPaywallError, PaywallError } from "@/lib/api/entitlements-client";

export interface ClientExportLayoutOptions {
  visibility?: Record<string, boolean>;
  sectionOrder?: any[];
  customLabels?: Record<string, string>;
}

function sanitizeFileBase(raw: string, fallback = "Farnavi"): string {
  return (
    String(raw || "")
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9_\-\s]/g, "")
      .trim()
      .replace(/\s+/g, "_") || fallback
  );
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 15000);
}

function sleepAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function apiDownloadInjectedDocx(
  payload: {
    seriesId: string;
    kind: ExportDocKind;
    pageSize: "A4" | "Letter";
    pageCount: 1 | 2 | 3;
    fileName: string;
    mode?: "visual" | "ats";
    accent?: string;
    font?: string;
    content: Record<string, any>;
  } & ClientExportLayoutOptions
) {
  const res = await fetch("/api/export/docx", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const pw = extractPaywallError(res.status, err);
    if (pw) throw new PaywallError(pw);
    throw new Error(err?.detail || err?.error || `DOCX export failed (${res.status})`);
  }
  const blob = await res.blob();
  const safe = sanitizeFileBase(payload.fileName);
  const atsTag = payload.mode === "ats" ? "_ATS" : "";
  triggerBlobDownload(blob, `${safe}_${payload.kind}_${payload.pageSize}${atsTag}.docx`);
}

export async function apiDownloadZipBundle(
  payload: {
    seriesId: string;
    pageSize: "A4" | "Letter";
    pageCount: 1 | 2 | 3;
    fileName: string;
    content: Record<string, any>;
  } & ClientExportLayoutOptions
) {
  const res = await fetch("/api/export/bundle", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    const pw = extractPaywallError(res.status, err);
    if (pw) throw new PaywallError(pw);
    throw new Error(err?.detail || err?.error || `ZIP export failed (${res.status})`);
  }
  const blob = await res.blob();
  const safe = sanitizeFileBase(payload.fileName);
  triggerBlobDownload(blob, `${safe}_Complete_Package.zip`);
}

export async function apiDownloadTxt(
  payload: {
    fileName: string;
    content: Record<string, any>;
  } & ClientExportLayoutOptions
) {
  const res = await fetch("/api/export/txt", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(`TXT export failed (${res.status})`);
  const blob = await res.blob();
  const safe = sanitizeFileBase(payload.fileName);
  triggerBlobDownload(blob, `${safe}_ATS.txt`);
}

export interface ShareLinkRecord {
  id: string;
  token: string;
  documentId: string;
  active: boolean;
  showContact: boolean;
  viewCount: number;
  createdAt: string;
}

export async function apiGetShareLink(docId: string): Promise<ShareLinkRecord | null> {
  const res = await fetch(`/api/documents/${encodeURIComponent(docId)}/share`, { cache: "no-store" });
  if (!res.ok) return null;
  const data = await res.json();
  return data.share || null;
}

export async function apiUpsertShareLink(
  docId: string,
  opts: { active?: boolean; showContact?: boolean } = {}
): Promise<ShareLinkRecord> {
  const res = await fetch(`/api/documents/${encodeURIComponent(docId)}/share`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(opts),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const pw = extractPaywallError(res.status, data);
    if (pw) throw new PaywallError(pw);
    throw new Error(data?.error || "Could not update share link");
  }
  return data.share;
}

export interface ExportVectorPdfPayload {
  documentId?: string;
  seriesId: string;
  mode?: "resume" | "cover" | "references" | "combined";
  pageSize: "A4" | "Letter";
  pageCount?: 1 | 2 | 3;
  fileName?: string;
  accent?: string;
  font?: string;
  language?: string;
  content: Record<string, any>;
  settings?: Record<string, any>;
  visibility?: Record<string, boolean>;
  sectionOrder?: any[];
  customLabels?: Record<string, string>;
  headerFooter?: Record<string, any>;
}

export interface ExportPdfOptions {
  signal?: AbortSignal;
  maxRetries?: number;
  onStatus?: (message: string, attempt: number) => void;
}

/**
 * Downloads print-ready Vector PDF. Automatically retries up to 3 times with
 * exponential backoff on 503 PDF_QUEUE_FULL (honoring Retry-After header) so
 * users see calm progress messaging instead of a raw error.
 */
export async function apiDownloadVectorPdf(
  payload: ExportVectorPdfPayload,
  opts?: ExportPdfOptions
): Promise<void> {
  const maxRetries = opts?.maxRetries ?? 3;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const res = await fetch("/api/export/pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: opts?.signal,
    });

    if (res.ok) {
      const blob = await res.blob();
      const safeBase = sanitizeFileBase(payload.fileName || "Farnavi_Resume", "Farnavi_Resume");
      triggerBlobDownload(blob, `${safeBase}_${payload.mode || "resume"}_${payload.pageSize}.pdf`);
      return;
    }

    const err = await res.json().catch(() => ({}));
    const pw = extractPaywallError(res.status, err);
    if (pw) throw new PaywallError(pw);

    if (res.status === 503 && (err?.code === "PDF_QUEUE_FULL" || attempt < maxRetries)) {
      if (attempt < maxRetries) {
        const retryHeader = Number(res.headers.get("retry-after") || 3);
        const baseSec = Number.isFinite(retryHeader) && retryHeader > 0 ? retryHeader : 3;
        const backoffMs = Math.min(10_000, Math.round(baseSec * 1000 * Math.pow(1.5, attempt)));
        opts?.onStatus?.(
          attempt === 0
            ? "Preparing your print-ready PDF..."
            : `Finishing high-resolution PDF render (retry ${attempt + 1}/${maxRetries})...`,
          attempt + 1
        );
        await sleepAbortable(backoffMs, opts?.signal);
        continue;
      }
      throw new Error("Our PDF studio is finishing a burst of renders. Please tap Download once more.");
    }

    throw new Error(err?.error || `PDF export failed (${res.status})`);
  }
}