import { extractPaywallError, PaywallError } from "@/lib/api/entitlements-client";

export interface BackendVersion {
  id: string;
  documentId: string;
  label: string;
  trigger: string;
  seriesId: string;
  template: string;
  content: Record<string, any>;
  settings: Record<string, any>;
  visibility: Record<string, boolean>;
  sectionOrder: any[];
  savedAt: string;
}

export interface DocumentSummaryItem {
  id: string;
  type: string;
  slug?: string | null;
  title: string;
  seriesId: string;
  activeTab?: string;
  language?: string;
  accent?: string;
  font?: string;
  score: number;
  pinned: boolean;
  label?: string | null;
  schemaVersion?: number;
  targetJobTitle?: string | null;
  targetCompany?: string | null;
  deletedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedDocumentsResponse {
  documents: DocumentSummaryItem[];
  nextCursor: string | null;
  hasMore: boolean;
}

export interface BackendMasterProfile {
  id: string;
  contact: Record<string, any>;
  summary: string;
  experience: any[];
  education: any[];
  skills: any[];
  technicalSkills: any[];
  certifications: any[];
  courses: any[];
  awards: any[];
  volunteering: any[];
  memberships: any[];
  languages: any[];
  projects: any[];
  publications: any[];
  references: any[];
  updatedAt: string;
}

export async function apiListDocumentsSummary(
  opts: {
    limit?: number;
    cursor?: string | null;
    trash?: boolean;
    type?: string;
    signal?: AbortSignal;
  } = {}
): Promise<PaginatedDocumentsResponse> {
  const qs = new URLSearchParams();
  qs.set("fields", "summary");
  qs.set("limit", String(opts.limit ?? 24));
  if (opts.cursor) qs.set("cursor", opts.cursor);
  if (opts.trash) qs.set("trash", "1");
  if (opts.type && opts.type !== "all") qs.set("type", opts.type);

  const res = await fetch(`/api/documents?${qs.toString()}`, {
    cache: "no-store",
    credentials: "same-origin",
    signal: opts.signal,
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => null);
    throw new Error(errData?.error || `GET /api/documents failed (${res.status})`);
  }
  const data = await res.json();
  return {
    documents: Array.isArray(data.documents) ? data.documents : [],
    nextCursor: typeof data.nextCursor === "string" ? data.nextCursor : null,
    hasMore: Boolean(data.hasMore),
  };
}

export async function apiGetDocument(id: string) {
  const res = await fetch(`/api/documents/${encodeURIComponent(id)}?optional=1`, { cache: "no-store" });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GET /api/documents/${id} failed (${res.status})`);
  const data = await res.json();
  return data.document;
}

export async function apiUpsertDocument(payload: Record<string, any>) {
  const res = await fetch("/api/documents", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    const pw = extractPaywallError(res.status, errData);
    if (pw) throw new PaywallError(pw);
    throw new Error(errData?.error || `POST /api/documents failed (${res.status})`);
  }
  const data = await res.json();
  return data.document;
}

export async function apiPatchDocument(
  id: string,
  payload: Record<string, any>,
  opts?: { signal?: AbortSignal; keepalive?: boolean }
) {
  const res = await fetch(`/api/documents/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal: opts?.signal,
    keepalive: opts?.keepalive,
  });
  if (res.status === 409) {
    const conflictData = await res.json().catch(() => ({}));
    const err: any = new Error(conflictData.error || "Document modified in another tab");
    err.status = 409;
    err.code = "CONFLICT";
    err.serverDocument = conflictData.document;
    throw err;
  }
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    const pw = extractPaywallError(res.status, errData);
    if (pw) throw new PaywallError(pw);
    const err: any = new Error(errData.error || `PATCH /api/documents/${id} failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  return data.document;
}

export async function apiDeleteDocument(id: string): Promise<{ ok: boolean; notFound?: boolean }> {
  const res = await fetch(`/api/documents/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (res.status === 404) return { ok: true, notFound: true };
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    const err: any = new Error(errData.error || `DELETE /api/documents/${id} failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return { ok: true };
}

export async function apiPermanentDeleteDocument(id: string): Promise<{ ok: boolean }> {
  const res = await fetch(`/api/documents/${encodeURIComponent(id)}?permanent=1`, {
    method: "DELETE",
  });
  if (res.status === 404) return { ok: true };
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    throw new Error(errData?.error || `Permanent delete failed (${res.status})`);
  }
  return { ok: true };
}

export async function apiRestoreDocumentById(id: string) {
  const res = await fetch(`/api/documents/${encodeURIComponent(id)}/restore`, {
    method: "POST",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const pw = extractPaywallError(res.status, data);
    if (pw) throw new PaywallError(pw);
    throw new Error(data?.error || `Restore failed (${res.status})`);
  }
  return data.document;
}

export async function apiDuplicateDocument(id: string) {
  const res = await fetch(`/api/documents/${encodeURIComponent(id)}/duplicate`, {
    method: "POST",
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    const pw = extractPaywallError(res.status, errData);
    if (pw) throw new PaywallError(pw);
    const err: any = new Error(errData.error || `POST /api/documents/${id}/duplicate failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  const data = await res.json();
  return data.document;
}

export async function apiListVersions(id: string): Promise<BackendVersion[]> {
  const res = await fetch(`/api/documents/${encodeURIComponent(id)}/versions`, {
    cache: "no-store",
  });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data.versions) ? data.versions : [];
}

export async function apiCreateVersion(
  id: string,
  label?: string,
  trigger: "manual" | "auto" | "pre-tailor" | "pre-import" | "pre-restore" = "manual"
): Promise<BackendVersion> {
  const res = await fetch(`/api/documents/${encodeURIComponent(id)}/versions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ label, trigger }),
  });
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    const pw = extractPaywallError(res.status, errData);
    if (pw) throw new PaywallError(pw);
    throw new Error(errData?.error || `POST versions failed (${res.status})`);
  }
  const data = await res.json();
  return data.version;
}

export async function apiRestoreVersion(id: string, versionId: string) {
  const res = await fetch(
    `/api/documents/${encodeURIComponent(id)}/versions/${encodeURIComponent(versionId)}/restore`,
    { method: "POST" }
  );
  if (!res.ok) {
    const errData = await res.json().catch(() => ({}));
    const pw = extractPaywallError(res.status, errData);
    if (pw) throw new PaywallError(pw);
    throw new Error(errData?.error || `Restore version failed (${res.status})`);
  }
  const data = await res.json();
  return data.document;
}

export async function apiGetMasterProfile(): Promise<BackendMasterProfile> {
  const res = await fetch("/api/master-profile", { cache: "no-store" });
  if (!res.ok) throw new Error("Failed to fetch master profile");
  const data = await res.json();
  return data.profile;
}

export async function apiSaveMasterProfile(payload: Record<string, any>): Promise<BackendMasterProfile> {
  const res = await fetch("/api/master-profile", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error("Failed to save master profile");
  const data = await res.json();
  return data.profile;
}

export async function apiSyncContactToAll(contact: Record<string, any>) {
  const res = await fetch("/api/master-profile", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "sync-contact-to-all", contact }),
  });
  if (!res.ok) throw new Error("Failed to sync contact to all resumes");
  return res.json();
}