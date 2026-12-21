"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { CAPTURE_TAILOR_HANDOFF_KEY, parseCaptureTailorHandoff } from "@/lib/jobs/capture-cleaner";
import { apiListDocuments } from "@/lib/api/workspace-client";
import { useStore, baseContent,
  templateContentForSeries, type Doc, type DocType } from "@/lib/store";
import {
  useEntitlements,
  PaywallError,
  type PaywallErrorInfo,
} from "@/lib/api/entitlements-client";
import {
  apiListDocumentsSummary,
  apiPermanentDeleteDocument,
  apiRestoreDocumentById,
  apiUpsertDocument,
  type DocumentSummaryItem,
} from "@/lib/api/documents-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DocCard } from "@/components/doc-card";
import { CreateResumeModal } from "@/components/studio/create-resume-modal";
import { PageCanvas, PageHeader, EmptyState, DangerConfirm } from "@/components/shared";
import { TEMPLATE_CATALOG } from "@/lib/template-catalog";

function getTemplateName(id?: string | number | null): string {
  const key = String(id || "11");
  return TEMPLATE_CATALOG.find((t) => t.id === key)?.name || "Classic Template";
}
import { FarnaviPaywallModal } from "@/components/ds/primitives";
import {
  Plus,
  Files,
  LayoutGrid,
  List,
  Trash2,
  RotateCcw,
  Loader2,
  Sparkles,
  Search,
} from "lucide-react";
import { cn } from "@/lib/utils";

const PAGE_SIZE = 24;

const TABS: { id: DocType | "all" | "trash"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "resume", label: "Resumes" },
  { id: "cover", label: "Cover Letters" },
  { id: "tailored", label: "Tailored" },
  { id: "website", label: "Websites" },
  { id: "trash", label: "Trash (30d)" },
];

function summaryToFallbackDoc(s: DocumentSummaryItem): Doc {
  return {
    id: s.id,
    type: (s.type as DocType) || "resume",
    title: s.title || "Untitled",
    template: s.seriesId || "11",
    series: s.seriesId || "11",
    accent: s.accent || "#202124",
    font: s.font || "Merriweather",
    score: Number.isFinite(Number(s.score)) ? Number(s.score) : 0,
    pinned: Boolean(s.pinned),
    label: s.label || undefined,
    slug: s.slug || undefined,
    language: s.language || "English",
    activeTab: (s.activeTab as "resume" | "cover" | "references") || "resume",
    createdAt: s.createdAt,
    updatedAt: s.updatedAt,
    content: baseContent(),
  };
}

function daysUntilPurge(deletedAt?: string | null): number {
  if (!deletedAt) return 30;
  const ts = Date.parse(deletedAt);
  if (Number.isNaN(ts)) return 30;
  const elapsedDays = Math.floor((Date.now() - ts) / 86_400_000);
  return Math.max(1, 30 - elapsedDays);
}

function DocumentsInner() {
  const router = useRouter();
  const sp = useSearchParams();
  const { docs, authenticated } = useStore();
  const { entitlements, refresh: refreshEntitlements } = useEntitlements(authenticated);

  const [tab, setTab] = useState<string>(sp.get("tab") || "all");
  const [q, setQ] = useState("");
  const [view, setView] = useState<"grid" | "list">("grid");
  const [sort, setSort] = useState("updated");
  const [createOpen, setCreateOpen] = useState(false);

  // Active documents summary cursor pagination
  const [summaryItems, setSummaryItems] = useState<DocumentSummaryItem[]>([]);
  const [summaryCursor, setSummaryCursor] = useState<string | null>(null);
  const [summaryHasMore, setSummaryHasMore] = useState(false);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [loadingMoreSummary, setLoadingMoreSummary] = useState(false);

  // 30-day Trash summary cursor pagination
  const [trashItems, setTrashItems] = useState<DocumentSummaryItem[]>([]);
  const [trashCursor, setTrashCursor] = useState<string | null>(null);
  const [trashHasMore, setTrashHasMore] = useState(false);
  const [loadingTrash, setLoadingTrash] = useState(false);
  const [busyTrashId, setBusyTrashId] = useState<string | null>(null);
  const [permanentDeleteId, setPermanentDeleteId] = useState<string | null>(null);

  // Unified Paywall modal state
  const [paywallInfo, setPaywallInfo] = useState<PaywallErrorInfo | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);
  const [importingXray, setImportingXray] = useState(false);
  const xrayHandoffStartedRef = useRef(false);

  // One-shot Studio handoff from /ats-xray (?from=xray)
  useEffect(() => {
    if (!authenticated) return;
    if (sp.get("from") !== "xray") return;
    if (xrayHandoffStartedRef.current) return;

    let rawStored: string | null = null;
    try {
      rawStored = sessionStorage.getItem("farnavi.xray.pendingHandoff");
      // Clear immediately before any await so reloads/back never duplicate-import
      sessionStorage.removeItem("farnavi.xray.pendingHandoff");
    } catch {
      rawStored = null;
    }
    if (!rawStored) return;

    let payload: { rawText?: string; fileName?: string; jobDescription?: string } | null = null;
    try {
      payload = JSON.parse(rawStored);
    } catch {
      return;
    }
    const rawText = typeof payload?.rawText === "string" ? payload.rawText.trim() : "";
    if (rawText.length < 20) return;

    xrayHandoffStartedRef.current = true;
    setImportingXray(true);

    (async () => {
      try {
        let parsedContent = baseContent();
        const parseRes = await fetch("/api/import/parse", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: rawText.slice(0, 30_000), sourceType: "paste" }),
        });
        if (parseRes.ok) {
          const parseData = await parseRes.json().catch(() => null);
          if (parseData?.parsed && typeof parseData.parsed === "object") {
            parsedContent = { ...baseContent(), ...parseData.parsed };
          }
        }
        const baseFileTitle = (payload?.fileName || "ATS X-Ray Resume")
          .replace(/\.(pdf|docx|txt)$/i, "")
          .trim();
        const docTitle = parsedContent.name
          ? `${parsedContent.name} — ATS X-Ray Import`
          : baseFileTitle || "ATS X-Ray Resume";

        const created = await apiUpsertDocument({
          type: "resume",
          title: docTitle.slice(0, 120),
          seriesId: "11",
          content: parsedContent,
        });
        if (created?.id) {
          toast.success("Imported your ATS X-Ray resume into Studio");
          window.location.replace(`/editor/${created.id}`);
          return;
        }
        throw new Error("Could not create Studio document from ATS X-Ray.");
      } catch (err: any) {
        setImportingXray(false);
        if (err instanceof PaywallError) {
          setPaywallInfo(err.info);
          setPaywallOpen(true);
          toast.error(err.info.reason || "Free plan resume limit reached.");
        } else {
          toast.error(err?.message || "Could not auto-import your ATS X-Ray resume.");
        }
      }
    })();
  }, [authenticated, sp]);

  const [importingTry, setImportingTry] = useState(false);
  const tryHandoffStartedRef = useRef(false);
  const captureHandoffStartedRef = useRef(false);

  // One-shot Studio handoff from /try sandbox (?from=try)
  useEffect(() => {
    if (!authenticated) return;
    if (sp.get("from") !== "try") return;
    if (tryHandoffStartedRef.current) return;

    let rawStored: string | null = null;
    try {
      rawStored = sessionStorage.getItem("farnavi.try.pendingDraft");
      // Clear immediately before any await so reloads/StrictMode never duplicate-create
      sessionStorage.removeItem("farnavi.try.pendingDraft");
    } catch {
      rawStored = null;
    }
    if (!rawStored || rawStored.length > 60_000) return;

    let payload: { seriesId?: unknown; content?: Record<string, unknown> } | null = null;
    try {
      const parsed = JSON.parse(rawStored);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        payload = parsed as { seriesId?: unknown; content?: Record<string, unknown> };
      }
    } catch {
      return;
    }
    if (!payload) return;

    const safeSeriesId =
      payload.seriesId === "11" || payload.seriesId === "12" || payload.seriesId === "14"
        ? payload.seriesId
        : "11";
    const incoming =
      payload.content && typeof payload.content === "object" && !Array.isArray(payload.content)
        ? payload.content
        : {};
    const str = (v: unknown, max: number, fallback = "") =>
      typeof v === "string" ? v.slice(0, max) : fallback;

    const base = templateContentForSeries(safeSeriesId);
    const incomingName = str(incoming.name, 140, base.name);
    const nameParts = incomingName.trim().split(/\s+/).filter(Boolean);
    const mergedContent = {
      ...base,
      name: incomingName,
      firstName: str(incoming.firstName, 80, nameParts[0] || ""),
      lastName: str(incoming.lastName, 80, nameParts.slice(1).join(" ")),
      role: str(incoming.role, 140, base.role),
      email: str(incoming.email, 140, base.email),
      phone: str(incoming.phone, 60, base.phone),
      location: str(incoming.location, 140, base.location || ""),
      summary: str(incoming.summary, 2500, base.summary),
      experience: Array.isArray(incoming.experience)
        ? incoming.experience
            .filter((e): e is Record<string, unknown> => Boolean(e && typeof e === "object"))
            .slice(0, 10)
            .map((e, i) => ({
              id: str(e.id, 60, `try-exp-${i + 1}`),
              role: str(e.role, 140),
              company: str(e.company, 140),
              location: str(e.location, 140),
              period: str(e.period, 80),
              description: str(e.description, 2500),
            }))
        : base.experience,
      skills: Array.isArray(incoming.skills)
        ? incoming.skills
            .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
            .slice(0, 40)
            .map((s) => s.trim().slice(0, 80))
        : base.skills,
    };

    tryHandoffStartedRef.current = true;
    setImportingTry(true);

    (async () => {
      try {
        const docTitle = mergedContent.name.trim()
          ? `${mergedContent.name.trim()} — Resume`
          : "My Farnavi Resume";
        const created = await apiUpsertDocument({
          type: "resume",
          title: docTitle.slice(0, 120),
          seriesId: safeSeriesId,
          content: mergedContent,
        });
        if (created?.id) {
          toast.success("Saved your sandbox resume into Studio");
          window.location.replace(`/editor/${created.id}`);
          return;
        }
        throw new Error("Could not save your sandbox draft.");
      } catch (err: any) {
        setImportingTry(false);
        if (err instanceof PaywallError) {
          setPaywallInfo(err.info);
          setPaywallOpen(true);
          toast.error(err.info.reason || "Free plan resume limit reached.");
        } else {
          toast.error(err?.message || "Could not auto-save your sandbox resume.");
        }
      }
    })();
  }, [authenticated, sp]);

  // One-shot Studio handoff from /capture or /tracker when user had no resume yet (?from=capture)
  useEffect(() => {
    if (!authenticated) return;
    if (sp.get("from") !== "capture") return;
    if (captureHandoffStartedRef.current) return;

    let rawStored: string | null = null;
    try {
      rawStored = sessionStorage.getItem(CAPTURE_TAILOR_HANDOFF_KEY);
    } catch {
      rawStored = null;
    }
    const handoff = parseCaptureTailorHandoff(rawStored);
    if (!handoff) {
      try {
        sessionStorage.removeItem(CAPTURE_TAILOR_HANDOFF_KEY);
      } catch {}
      return;
    }

    captureHandoffStartedRef.current = true;
    (async () => {
      try {
        const listRes: any = await apiListDocuments({ limit: 15, fields: "summary" });
        const items: any[] = Array.isArray(listRes)
          ? listRes
          : Array.isArray(listRes?.items)
            ? listRes.items
            : [];
        const existing = items.find(
          (d) => d && typeof d.id === "string" && (!d.type || d.type === "resume" || d.type === "tailored")
        );
        if (existing?.id) {
          window.location.replace(`/editor/${encodeURIComponent(existing.id)}?tab=tailor&from=capture`);
          return;
        }
        const docTitle = handoff.title
          ? `${handoff.title} — Resume`.slice(0, 120)
          : "My Farnavi Resume";
        const created = await apiUpsertDocument({
          type: "resume",
          title: docTitle,
          seriesId: "11",
          content: templateContentForSeries("11"),
        });
        if (created?.id) {
          window.location.replace(`/editor/${encodeURIComponent(created.id)}?tab=tailor&from=capture`);
          return;
        }
        throw new Error("Could not create a resume for tailoring.");
      } catch (err: any) {
        if (err instanceof PaywallError) {
          setPaywallInfo(err.info);
          setPaywallOpen(true);
          toast.error(err.info.reason || "Free plan resume limit reached.");
        } else {
          toast.error(err?.message || "Could not open your captured job in Studio.");
        }
      }
    })();
  }, [authenticated, sp]);

  const handleStartWithSample = async () => {
    try {
      const created = await apiUpsertDocument({
        type: "resume",
        title: "Ivy League — Sample Resume",
        seriesId: "11",
        content: templateContentForSeries("11"),
      });
      if (created?.id) {
        window.location.assign(`/editor/${created.id}`);
        return;
      }
    } catch (err: any) {
      if (err instanceof PaywallError) {
        setPaywallInfo(err.info);
        setPaywallOpen(true);
        toast.error(err.info.reason || "Free plan resume limit reached.");
        return;
      }
      toast.error(err?.message || "Could not create sample resume.");
    }
  };

  useEffect(() => {
    const t = sp.get("tab");
    if (t) setTab(t);
  }, [sp]);

  const loadActiveFirstPage = useCallback(
    async (signal?: AbortSignal) => {
      if (!authenticated) {
        setSummaryItems([]);
        setSummaryCursor(null);
        setSummaryHasMore(false);
        return;
      }
      setLoadingSummary(true);
      try {
        const page = await apiListDocumentsSummary({ limit: PAGE_SIZE, signal });
        if (!signal?.aborted) {
          setSummaryItems(page.documents);
          setSummaryCursor(page.nextCursor);
          setSummaryHasMore(page.hasMore);
        }
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          console.warn("[documents] summary load warning:", err);
        }
      } finally {
        if (!signal?.aborted) setLoadingSummary(false);
      }
    },
    [authenticated]
  );

  const loadTrashFirstPage = useCallback(
    async (signal?: AbortSignal) => {
      if (!authenticated) {
        setTrashItems([]);
        setTrashCursor(null);
        setTrashHasMore(false);
        return;
      }
      setLoadingTrash(true);
      try {
        const page = await apiListDocumentsSummary({ limit: PAGE_SIZE, trash: true, signal });
        if (!signal?.aborted) {
          setTrashItems(page.documents);
          setTrashCursor(page.nextCursor);
          setTrashHasMore(page.hasMore);
        }
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          console.warn("[documents] trash load warning:", err);
        }
      } finally {
        if (!signal?.aborted) setLoadingTrash(false);
      }
    },
    [authenticated]
  );

  // Sync first page with authenticated state & store doc count changes (delete/duplicate/create)
  const storeDocIdsKey = useMemo(() => docs.map((d) => d.id).join(","), [docs]);

  useEffect(() => {
    if (!authenticated) return;
    const ctrl = new AbortController();
    loadActiveFirstPage(ctrl.signal);
    if (tab === "trash") {
      loadTrashFirstPage(ctrl.signal);
    }
    return () => ctrl.abort();
  }, [authenticated, storeDocIdsKey, tab, loadActiveFirstPage, loadTrashFirstPage]);

  const handleLoadMoreActive = async () => {
    if (!summaryCursor || loadingMoreSummary) return;
    setLoadingMoreSummary(true);
    try {
      const next = await apiListDocumentsSummary({ limit: PAGE_SIZE, cursor: summaryCursor });
      setSummaryItems((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        const appended = next.documents.filter((x) => !seen.has(x.id));
        return [...prev, ...appended];
      });
      setSummaryCursor(next.nextCursor);
      setSummaryHasMore(next.hasMore);
    } catch (err: any) {
      toast.error(err?.message || "Could not load more documents");
    } finally {
      setLoadingMoreSummary(false);
    }
  };

  const handleLoadMoreTrash = async () => {
    if (!trashCursor || loadingTrash) return;
    setLoadingTrash(true);
    try {
      const next = await apiListDocumentsSummary({ limit: PAGE_SIZE, cursor: trashCursor, trash: true });
      setTrashItems((prev) => {
        const seen = new Set(prev.map((x) => x.id));
        const appended = next.documents.filter((x) => !seen.has(x.id));
        return [...prev, ...appended];
      });
      setTrashCursor(next.nextCursor);
      setTrashHasMore(next.hasMore);
    } catch (err: any) {
      toast.error(err?.message || "Could not load more trashed documents");
    } finally {
      setLoadingTrash(false);
    }
  };

  const handleRestoreTrashed = async (item: DocumentSummaryItem) => {
    setBusyTrashId(item.id);
    try {
      await apiRestoreDocumentById(item.id);
      setTrashItems((prev) => prev.filter((t) => t.id !== item.id));
      toast.success(`Restored "${item.title}"`);
      refreshEntitlements();
      window.location.reload();
    } catch (err: any) {
      if (err instanceof PaywallError) {
        setPaywallInfo(err.info);
        setPaywallOpen(true);
      } else {
        toast.error(err?.message || "Could not restore document");
      }
    } finally {
      setBusyTrashId(null);
    }
  };

  const handlePermanentDelete = async (id: string) => {
    setBusyTrashId(id);
    try {
      await apiPermanentDeleteDocument(id);
      setTrashItems((prev) => prev.filter((t) => t.id !== id));
      toast.success("Document permanently deleted");
    } catch (err: any) {
      toast.error(err?.message || "Could not permanently delete document");
    } finally {
      setBusyTrashId(null);
    }
  };

  // Merge live store docs (instant reactivity for DocCard rename/pin/duplicate/delete)
  // with cursor-paginated summary items (for workspaces beyond initial load).
  const mergedActiveDocs = useMemo<Doc[]>(() => {
    if (!authenticated || summaryItems.length === 0) return docs;
    const storeById = new Map(docs.map((d) => [d.id, d]));
    const seen = new Set<string>();
    const out: Doc[] = [];

    for (const d of docs) {
      if (!summaryItems.some((s) => s.id === d.id)) {
        out.push(d);
        seen.add(d.id);
      }
    }
    for (const s of summaryItems) {
      if (seen.has(s.id)) continue;
      seen.add(s.id);
      const live = storeById.get(s.id);
      out.push(live ?? summaryToFallbackDoc(s));
    }
    return out;
  }, [authenticated, docs, summaryItems]);

  const list = useMemo(
    () =>
      mergedActiveDocs
        .filter(
          (d) =>
            (tab === "all" || d.type === tab) &&
            d.title.toLowerCase().includes(q.toLowerCase())
        )
        .sort(
          (a, b) =>
            Number(b.pinned) - Number(a.pinned) ||
            (sort === "updated"
              ? b.updatedAt.localeCompare(a.updatedAt)
              : a.title.localeCompare(b.title))
        ),
    [mergedActiveDocs, tab, q, sort]
  );

  const filteredTrash = useMemo(
    () =>
      trashItems.filter((d) =>
        d.title.toLowerCase().includes(q.toLowerCase())
      ),
    [trashItems, q]
  );

  const activeResumeCount = useMemo(
    () => mergedActiveDocs.filter((d) => d.type === "resume" || d.type === "tailored").length,
    [mergedActiveDocs]
  );
  const activeCoverCount = useMemo(
    () => mergedActiveDocs.filter((d) => d.type === "cover").length,
    [mergedActiveDocs]
  );

  const isPro = entitlements?.tier === "pro";

  const resumeQuotaFull = Boolean(
    !isPro && entitlements && activeResumeCount >= entitlements.limits.maxResumes
  );
  const coverQuotaFull = Boolean(
    !isPro && entitlements && activeCoverCount >= entitlements.limits.maxCoverLetters
  );
  const aiRewritesFull = Boolean(
    !isPro && entitlements && entitlements.freeCredits.aiRewrites.remaining <= 0
  );
  const semanticAuditsFull = Boolean(
    !isPro && entitlements && entitlements.freeCredits.semanticAudits.remaining <= 0
  );
  const visionImportsFull = Boolean(
    !isPro && entitlements && entitlements.freeCredits.visionImports.remaining <= 0
  );
  const anyQuotaFull =
    resumeQuotaFull ||
    coverQuotaFull ||
    aiRewritesFull ||
    semanticAuditsFull ||
    visionImportsFull;

  return (
    <PageCanvas>
      {importingXray && (
        <div
          role="status"
          data-testid="xray-handoff-banner"
          className="mb-4 flex items-center gap-2.5 rounded-[16px] border border-[var(--app-line)] bg-[var(--app-surface)] px-4 py-3 text-[13px] font-medium text-[var(--app-ink)]"
        >
          <Loader2 className="h-4 w-4 animate-spin text-[var(--app-forest)]" />
          <span>Importing your ATS X-Ray resume into Studio…</span>
        </div>
      )}
      {importingTry && (
        <div
          role="status"
          data-testid="try-handoff-banner"
          className="mb-4 flex items-center gap-2.5 rounded-[16px] border border-[var(--app-line)] bg-[var(--app-surface)] px-4 py-3 text-[13px] font-medium text-[var(--app-ink)]"
        >
          <Loader2 className="h-4 w-4 animate-spin text-[var(--app-forest)]" />
          <span>Saving your sandbox resume into Studio…</span>
        </div>
      )}
      <PageHeader
        title="Documents"
        count={mergedActiveDocs.length}
        sub="Resumes, cover letters and 30-day trash."
        actions={
          <>
            {anyQuotaFull && (
              <Button
                variant="outline"
                onClick={() => router.push("/pricing")}
                title="Manage your Farnavi plan"
                className="h-9"
              >
                View plans
              </Button>
            )}
            <Button onClick={() => setCreateOpen(true)} className="h-9">
              <Plus strokeWidth={1.5} className="h-4 w-4" />
              Create new
            </Button>
          </>
        }
      />

      <div className="space-y-5">
        {/* Live Single-Source Entitlements Bar (slim 44px row, #F7F8F6, radius 12px, ring #EFEFEE) */}
        {authenticated && entitlements && (
          <div
            data-testid="documents-entitlements-bar"
            className="flex min-h-[44px] flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-[12px] bg-[#F7F8F6] px-3.5 py-2 text-[12.5px] ring-1 ring-[#EFEFEE]"
          >
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <span
                className={cn(
                  "inline-flex shrink-0 items-center rounded-[7px] bg-white px-2.5 py-0.5 text-[12px] font-semibold ring-1 ring-[#EFEFEE]",
                  isPro ? "text-[#22704C]" : "text-[#0E100F]"
                )}
              >
                {isPro ? `Pro (${entitlements.sku})` : "Free plan"}
              </span>
              <span className="text-[#878C89]" aria-hidden="true">
                ·
              </span>
              <span className="truncate text-[#4A4F4C]">
                {isPro
                  ? "Unlimited documents across all 8 templates"
                  : activeResumeCount > entitlements.limits.maxResumes ||
                      activeCoverCount > entitlements.limits.maxCoverLetters
                    ? "Clean PDF on Free templates (Ivy League, Single Column & Minimal) · Existing documents remain editable"
                    : "Clean PDF on Free templates (Ivy League, Single Column & Minimal)"}
              </span>
            </div>

            {!isPro && (
              <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[12px] tabular-nums text-[#878C89]">
                <span>
                  Resumes{" "}
                  <strong
                    className={cn(
                      "font-semibold",
                      resumeQuotaFull ? "text-[#A34E62]" : "text-[#0E100F]"
                    )}
                  >
                    {activeResumeCount}/{entitlements.limits.maxResumes}
                  </strong>
                </span>
                <span>
                  Covers{" "}
                  <strong
                    className={cn(
                      "font-semibold",
                      coverQuotaFull ? "text-[#A34E62]" : "text-[#0E100F]"
                    )}
                  >
                    {activeCoverCount}/{entitlements.limits.maxCoverLetters}
                  </strong>
                </span>
                <span>
                  AI rewrites{" "}
                  <strong
                    className={cn(
                      "font-semibold",
                      aiRewritesFull ? "text-[#A34E62]" : "text-[#0E100F]"
                    )}
                  >
                    {entitlements.freeCredits.aiRewrites.remaining}/
                    {entitlements.freeCredits.aiRewrites.limit}
                  </strong>
                </span>
                <span>
                  JD scan{" "}
                  <strong
                    className={cn(
                      "font-semibold",
                      semanticAuditsFull ? "text-[#A34E62]" : "text-[#0E100F]"
                    )}
                  >
                    {entitlements.freeCredits.semanticAudits.remaining}/
                    {entitlements.freeCredits.semanticAudits.limit}
                  </strong>
                </span>
                <span>
                  Vision{" "}
                  <strong
                    className={cn(
                      "font-semibold",
                      visionImportsFull ? "text-[#A34E62]" : "text-[#0E100F]"
                    )}
                  >
                    {entitlements.freeCredits.visionImports.remaining}/
                    {entitlements.freeCredits.visionImports.limit}
                  </strong>
                </span>
              </div>
            )}
          </div>
        )}

        {/* Controls Row: Underline Text Tabs + Grey 220px Search + Sort + Grid/List Segmented */}
        <div className="flex flex-col gap-3 border-b border-[#EFEFEE] pb-0 lg:flex-row lg:items-end lg:justify-between">
          <Tabs value={tab} onValueChange={setTab} className="min-w-0 flex-1">
            <TabsList className="v5-tabs-underline flex w-full justify-start overflow-x-auto scrollbar-thin">
              {TABS.map((t) => {
                const n =
                  t.id === "all"
                    ? mergedActiveDocs.length
                    : t.id === "trash"
                      ? trashItems.length
                      : mergedActiveDocs.filter((d) => d.type === t.id).length;
                return (
                  <TabsTrigger
                    key={t.id}
                    value={t.id}
                    className="v5-tab-trigger shrink-0 gap-1.5"
                  >
                    <span>{t.label}</span>
                    {(t.id !== "trash" || trashItems.length > 0) && (
                      <span className="text-[11.5px] font-normal tabular-nums text-[#878C89]">
                        {n}
                      </span>
                    )}
                  </TabsTrigger>
                );
              })}
            </TabsList>
          </Tabs>

          <div className="flex flex-wrap items-center gap-2 pb-2.5 lg:shrink-0">
            <div className="relative min-w-0 flex-1 sm:w-[220px] sm:flex-none">
              <Search
                strokeWidth={1.5}
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#878C89]"
              />
              <Input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={tab === "trash" ? "Search trash…" : "Search documents…"}
                className="v5-input-muted w-full pl-8 text-[13px]"
              />
            </div>

            {tab !== "trash" && (
              <>
                <Select value={sort} onValueChange={setSort}>
                  <SelectTrigger className="h-9 w-[136px] rounded-[10px] border-[#E7E7E6] bg-white text-[13px] text-[#0E100F]">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="updated">Last edited</SelectItem>
                    <SelectItem value="name">Name</SelectItem>
                  </SelectContent>
                </Select>

                <div
                  role="group"
                  aria-label="View mode"
                  className="hidden h-9 items-center rounded-[10px] bg-[#F4F4F5] p-0.5 md:inline-flex"
                >
                  <button
                    type="button"
                    onClick={() => setView("grid")}
                    aria-label="Grid view"
                    aria-pressed={view === "grid"}
                    className={cn(
                      "inline-flex h-8 w-8 items-center justify-center rounded-[8px] transition-colors",
                      view === "grid"
                        ? "bg-white text-[#0E100F] shadow-[0_1px_2px_rgba(14,16,15,0.08)]"
                        : "text-[#878C89] hover:text-[#0E100F]"
                    )}
                  >
                    <LayoutGrid strokeWidth={1.5} className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setView("list")}
                    aria-label="List view"
                    aria-pressed={view === "list"}
                    className={cn(
                      "inline-flex h-8 w-8 items-center justify-center rounded-[8px] transition-colors",
                      view === "list"
                        ? "bg-white text-[#0E100F] shadow-[0_1px_2px_rgba(14,16,15,0.08)]"
                        : "text-[#878C89] hover:text-[#0E100F]"
                    )}
                  >
                    <List strokeWidth={1.5} className="h-4 w-4" />
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* TRASH TAB VIEW (30-Day Recovery) */}
        {tab === "trash" ? (
          <div className="space-y-4">
            <div className="rounded-[12px] bg-[#F7F8F6] px-4 py-3 text-[12.5px] text-[#4A4F4C] ring-1 ring-[#EFEFEE]">
              Deleted documents stay safely in Trash for{" "}
              <strong className="font-semibold text-[#0E100F]">30 days</strong> before automatic
              permanent purge. Restore anytime or delete permanently.
            </div>

            {loadingTrash && trashItems.length === 0 ? (
              <div className="space-y-2.5">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-16 w-full rounded-[12px]" />
                ))}
              </div>
            ) : filteredTrash.length === 0 ? (
              <EmptyState
                icon={<Trash2 strokeWidth={1.5} className="h-6 w-6" />}
                title="Trash is empty"
                sub="Deleted resumes and cover letters appear here for 30 days in case you change your mind."
              />
            ) : (
              <>
                <div className="divide-y divide-[#EFEFEE] overflow-hidden rounded-[14px] bg-white ring-1 ring-[#EFEFEE]">
                  {filteredTrash.map((item) => {
                    const daysLeft = daysUntilPurge(item.deletedAt);
                    const isUrgent = daysLeft <= 7;
                    const isBusy = busyTrashId === item.id;
                    return (
                      <div
                        key={item.id}
                        className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-[13.5px] font-semibold text-[#0E100F]">
                              {item.title}
                            </span>
                            <span className="inline-flex items-center rounded-[6px] bg-[#F4F4F5] px-2 py-0.5 text-[11px] font-medium capitalize text-[#4A4F4C]">
                              {item.type}
                            </span>
                            <span
                              className={cn(
                                "inline-flex items-center rounded-[6px] px-2 py-0.5 text-[11px] font-medium tabular-nums",
                                isUrgent
                                  ? "bg-[#F8EFF1] text-[#A34E62]"
                                  : "bg-[#F4F4F5] text-[#4A4F4C]"
                              )}
                            >
                              {daysLeft} {daysLeft === 1 ? "day" : "days"} left
                            </span>
                          </div>
                          <div className="mt-0.5 text-[12px] text-[#878C89]">
                            {getTemplateName(item.seriesId)} · Purges automatically after 30 days
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={isBusy}
                            onClick={() => handleRestoreTrashed(item)}
                            className="h-8"
                          >
                            {isBusy ? (
                              <Loader2 strokeWidth={1.5} className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <RotateCcw strokeWidth={1.5} className="h-3.5 w-3.5" />
                            )}
                            Restore
                          </Button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => setPermanentDeleteId(item.id)}
                            className="inline-flex h-8 items-center gap-1.5 rounded-[10px] px-2.5 text-[12.5px] font-semibold text-[#A34E62] transition-colors hover:bg-[#F8EFF1] disabled:opacity-50"
                          >
                            <Trash2 strokeWidth={1.5} className="h-3.5 w-3.5" />
                            Delete forever
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {trashHasMore && (
                  <div className="flex justify-center pt-2">
                    <Button
                      variant="outline"
                      disabled={loadingTrash}
                      onClick={handleLoadMoreTrash}
                    >
                      {loadingTrash && <Loader2 strokeWidth={1.5} className="h-4 w-4 animate-spin" />}
                      Load more trashed items
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>
        ) : loadingSummary && list.length === 0 ? (
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[300px] rounded-[16px]" />
            ))}
          </div>
        ) : list.length === 0 ? (
          <EmptyState
            icon={<Files strokeWidth={1.5} className="h-6 w-6" />}
            title="Starting from a blank page is the hardest part"
            sub="You don't have to write from scratch. Launch a realistic editable sample in one click, choose from 8 templates with 1:1 MS Word & Vector PDF parity, or import an existing PDF/DOCX."
            action={
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <Button
                  data-testid="documents-empty-sample-btn"
                  onClick={() => void handleStartWithSample()}
                  className="h-9 bg-[#17432F] text-white hover:bg-[#113525]"
                >
                  <Sparkles strokeWidth={1.5} className="h-4 w-4" />
                  Start with Sample Data
                </Button>
                <Button variant="outline" onClick={() => setCreateOpen(true)} className="h-9">
                  <Plus strokeWidth={1.5} className="h-4 w-4" />
                  Create new
                </Button>
              </div>
            }
          />
        ) : view === "grid" ? (
          <>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {list.map((d) => (
                <DocCard key={d.id} doc={d} />
              ))}

              {/* Create new card — LAST in grid, white with 1.5px dashed #D3D6D2 */}
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="group flex h-[300px] w-full cursor-pointer flex-col items-center justify-center rounded-[16px] border-[1.5px] border-dashed border-[#D3D6D2] bg-white p-6 text-center transition-all duration-200 hover:-translate-y-[3px] hover:border-[#22704C] hover:bg-[#FAFBFA]"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-[#F4F4F5] text-[#0E100F] transition-colors group-hover:bg-[#EDF4EF] group-hover:text-[#22704C]">
                  <Plus strokeWidth={1.5} className="h-5 w-5" />
                </div>
                <div className="mt-3 text-[13.5px] font-semibold text-[#0E100F]">
                  Create new
                </div>
                <p className="mt-1 max-w-[190px] text-[12px] leading-relaxed text-[#878C89]">
                  Pick from 8 templates, match a job ad, or import PDF / DOCX
                </p>
              </button>
            </div>

            {summaryHasMore && (
              <div className="flex justify-center pt-4">
                <Button
                  variant="outline"
                  disabled={loadingMoreSummary}
                  onClick={handleLoadMoreActive}
                >
                  {loadingMoreSummary && (
                    <Loader2 strokeWidth={1.5} className="h-4 w-4 animate-spin" />
                  )}
                  Load more documents
                </Button>
              </div>
            )}
          </>
        ) : (
          <>
            <div className="divide-y divide-[#EFEFEE] overflow-hidden rounded-[14px] bg-white ring-1 ring-[#EFEFEE]">
              {list.map((d) => {
                const scoreVal = Number.isFinite(Number(d.score)) ? Math.round(Number(d.score)) : 0;
                return (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => router.push(`/editor/${d.id}`)}
                    className="flex w-full cursor-pointer items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-[#F7F8F6]"
                  >
                    <div
                      className="h-10 w-8 shrink-0 rounded-[4px] border border-[#E7E7E6] bg-white"
                      style={{ borderTopColor: d.accent || "#17432F", borderTopWidth: 3 }}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[13.5px] font-semibold text-[#0E100F]">
                        {d.title.replace(/^Series\s+\d+\s*[—\-·]\s*/i, "")}
                      </div>
                      <div className="text-[12px] text-[#878C89]">
                        {getTemplateName(d.series || d.template)} · Edited{" "}
                        {d.updatedAt && !Number.isNaN(new Date(d.updatedAt).getTime())
                          ? new Date(d.updatedAt).toLocaleDateString()
                          : "Today"}
                      </div>
                    </div>
                    {scoreVal > 0 && (
                      <span className="inline-flex shrink-0 items-center gap-1.5 text-[12px] font-medium tabular-nums text-[#4A4F4C]">
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            scoreVal >= 70 ? "bg-[#22704C]" : "bg-[#A34E62]"
                          )}
                        />
                        {scoreVal}%
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {summaryHasMore && (
              <div className="flex justify-center pt-4">
                <Button
                  variant="outline"
                  disabled={loadingMoreSummary}
                  onClick={handleLoadMoreActive}
                >
                  {loadingMoreSummary && (
                    <Loader2 strokeWidth={1.5} className="h-4 w-4 animate-spin" />
                  )}
                  Load more documents
                </Button>
              </div>
            )}
          </>
        )}

        <CreateResumeModal open={createOpen} onOpenChange={setCreateOpen} />

        <DangerConfirm
          open={Boolean(permanentDeleteId)}
          onOpenChange={(open) => !open && setPermanentDeleteId(null)}
          title="Delete document permanently?"
          desc="This immediately removes the document and its version snapshots. It cannot be undone."
          onConfirm={() => {
            if (permanentDeleteId) handlePermanentDelete(permanentDeleteId);
          }}
        />

        <FarnaviPaywallModal
          open={paywallOpen}
          onOpenChange={setPaywallOpen}
          paywall={paywallInfo}
        />
      </div>
    </PageCanvas>
  );
}

export default function Documents() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-sm text-[#878C89]">
          Loading documents…
        </div>
      }
    >
      <DocumentsInner />
    </Suspense>
  );
}