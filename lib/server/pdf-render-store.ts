import crypto from "crypto";

export interface PdfRenderSnapshot {
  id: string;
  title: string;
  seriesId: string;
  accent: string;
  font: string;
  language: string;
  content: Record<string, any>;
  settings: Record<string, any>;
  visibility: Record<string, boolean>;
  sectionOrder: any[];
  customLabels: Record<string, string>;
  headerFooter: Record<string, any>;
  showFreeBranding: boolean;
  expiresAt: number;
}

const g = globalThis as unknown as {
  __farnaviPdfSnapshots?: Map<string, PdfRenderSnapshot>;
};

function getStore(): Map<string, PdfRenderSnapshot> {
  if (!g.__farnaviPdfSnapshots) {
    g.__farnaviPdfSnapshots = new Map<string, PdfRenderSnapshot>();
  }
  return g.__farnaviPdfSnapshots;
}

export function createPdfRenderToken(
  snapshot: Omit<PdfRenderSnapshot, "expiresAt">,
  ttlMs = 60_000
): string {
  const store = getStore();
  const now = Date.now();
  // Opportunistic sweep
  for (const [k, v] of store.entries()) {
    if (v.expiresAt <= now) store.delete(k);
  }
  const token = crypto.randomBytes(24).toString("hex");
  store.set(token, { ...snapshot, expiresAt: now + ttlMs });
  return token;
}

export function consumePdfRenderToken(token: string): PdfRenderSnapshot | null {
  if (!token || !/^[a-f0-9]{48}$/i.test(token)) return null;
  const store = getStore();
  const entry = store.get(token);
  if (!entry) return null;
  store.delete(token); // strictly single-use
  if (entry.expiresAt <= Date.now()) return null;
  return entry;
}

export function deletePdfRenderToken(token: string): void {
  getStore().delete(token);
}
