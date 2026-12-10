"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useStore, baseContent, type Doc, type DocType } from "@/lib/store";
import {
  useEntitlements,
  PaywallError,
  type PaywallErrorInfo,
} from "@/lib/api/entitlements-client";
import {
  apiListDocumentsSummary,
  apiPermanentDeleteDocument,
  apiRestoreDocumentById,
  type DocumentSummaryItem,
} from "@/lib/api/documents-client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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
import { FarnaviPaywallModal } from "@/components/ds/primitives";
import {
  Plus,
  Files,
  LayoutGrid,
  List,
  Crown,
  Trash2,
  RotateCcw,
  Loader2,
  Sparkles,
  FileText,
  ScanEye,
  Target,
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

    // Include any freshly created store docs not yet in summary page 1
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

  return (
    <PageCanvas>
      <PageHeader
        title="My Documents"
        sub="Your resumes, matching cover letters, and 30-day recovery trash across all 8 locked series."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="rounded-full text-xs"
              onClick={() => router.push("/pricing")}
              title="Manage your Farnavi plan"
            >
              <Crown className="mr-1.5 h-3.5 w-3.5 text-accent-foreground" />
              {isPro ? "Pro Plan Active" : "View Plans"}
            </Button>
            <Button className="rounded-full" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" /> Create New
            </Button>
          </div>
        }
      />

      <div className="space-y-6">
      {/* Live Single-Source Entitlements & Free Quota Strip */}
      {authenticated && entitlements && (
        <div
          data-testid="documents-entitlements-bar"
          className="rounded-2xl border border-border bg-card/90 p-4 shadow-xs"
        >
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="secondary"
                className={cn(
                  "rounded-full px-3 py-1 text-xs font-semibold",
                  isPro
                    ? "bg-[#e0e8da] text-[#2e4636]"
                    : "bg-[#f8f4ec] text-[#4a5a4f] border border-[#e3dbcc]"
                )}
              >
                {isPro ? `Pro Active (${entitlements.sku})` : "Free Plan · Clean PDF on Series 11, 12 & 14"}
              </Badge>
              {!isPro && (activeResumeCount > entitlements.limits.maxResumes || activeCoverCount > entitlements.limits.maxCoverLetters) && (
                <Badge variant="outline" className="rounded-full text-[11px] text-muted-foreground">
                  Existing documents grandfathered &amp; editable
                </Badge>
              )}
            </div>

            {!isPro && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-primary" />
                  Resumes:{" "}
                  <b className="text-foreground">
                    {activeResumeCount}/{entitlements.limits.maxResumes}
                  </b>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-primary" />
                  Cover letters:{" "}
                  <b className="text-foreground">
                    {activeCoverCount}/{entitlements.limits.maxCoverLetters}
                  </b>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  AI rewrites:{" "}
                  <b className="text-foreground">
                    {entitlements.freeCredits.aiRewrites.remaining}/{entitlements.freeCredits.aiRewrites.limit}
                  </b>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Target className="h-3.5 w-3.5 text-primary" />
                  JD scan:{" "}
                  <b className="text-foreground">
                    {entitlements.freeCredits.semanticAudits.remaining}/{entitlements.freeCredits.semanticAudits.limit}
                  </b>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ScanEye className="h-3.5 w-3.5 text-primary" />
                  Vision import:{" "}
                  <b className="text-foreground">
                    {entitlements.freeCredits.visionImports.remaining}/{entitlements.freeCredits.visionImports.limit}
                  </b>
                </span>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Filter Tabs + Search + Sort + View Toggle */}
      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
        <Tabs value={tab} onValueChange={setTab} className="min-w-0 flex-1">
          <TabsList className="h-auto w-full justify-start overflow-x-auto rounded-full bg-muted p-1 scrollbar-thin">
            {TABS.map((t) => {
              const n =
                t.id === "all"
                  ? mergedActiveDocs.length
                  : t.id === "trash"
                    ? trashItems.length
                    : mergedActiveDocs.filter((d) => d.type === t.id).length;
              return (
                <TabsTrigger key={t.id} value={t.id} className="rounded-full text-xs md:text-sm">
                  {t.id === "trash" && <Trash2 className="mr-1 h-3.5 w-3.5" />}
                  {t.label}
                  {(t.id !== "trash" || trashItems.length > 0) && (
                    <span className="ml-1.5 text-muted-foreground">{n}</span>
                  )}
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>

        <div className="flex items-center gap-2">
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={tab === "trash" ? "Search trash…" : "Search documents…"}
            className="min-w-0 flex-1 rounded-full sm:w-52 sm:flex-none"
          />
          {tab !== "trash" && (
            <>
              <Select value={sort} onValueChange={setSort}>
                <SelectTrigger className="w-32 sm:w-36 rounded-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="updated">Last edited</SelectItem>
                  <SelectItem value="name">Name</SelectItem>
                </SelectContent>
              </Select>
              <div className="hidden rounded-full border border-border p-0.5 md:flex">
                <Button
                  variant={view === "grid" ? "secondary" : "ghost"}
                  size="icon"
                  className="h-8 w-8 rounded-full"
                  onClick={() => setView("grid")}
                  aria-label="Grid view"
                >
                  <LayoutGrid className="h-4 w-4" />
                </Button>
                <Button
                  variant={view === "list" ? "secondary" : "ghost"}
                  size="icon"
                  className="h-8 w-8 rounded-full"
                  onClick={() => setView("list")}
                  aria-label="List view"
                >
                  <List className="h-4 w-4" />
                </Button>
              </div>
            </>
          )}
        </div>
      </div>

      {/* TRASH TAB VIEW (30-Day Recovery) */}
      {tab === "trash" ? (
        <div className="space-y-4">
          <div className="rounded-2xl border border-border bg-muted/40 px-4 py-3 text-xs text-muted-foreground">
            Deleted documents stay safely in Trash for <strong>30 days</strong> before automatic
            permanent purge. Restore anytime or permanently delete immediately.
          </div>

          {loadingTrash && trashItems.length === 0 ? (
            <div className="space-y-3">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-16 w-full rounded-2xl" />
              ))}
            </div>
          ) : filteredTrash.length === 0 ? (
            <EmptyState
              icon={<Trash2 className="h-6 w-6" />}
              title="Trash is empty"
              sub="Deleted resumes and cover letters appear here for 30 days in case you change your mind."
            />
          ) : (
            <>
              <div className="overflow-hidden rounded-2xl border border-border bg-card">
                {filteredTrash.map((item, idx) => {
                  const daysLeft = daysUntilPurge(item.deletedAt);
                  const isBusy = busyTrashId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={cn(
                        "flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between",
                        idx > 0 && "border-t border-border"
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-medium">{item.title}</span>
                          <Badge variant="outline" className="rounded-full text-[10px] capitalize">
                            {item.type}
                          </Badge>
                        </div>
                        <div className="mt-0.5 text-xs text-muted-foreground">
                          Series {item.seriesId} · Purges automatically in{" "}
                          <strong className="text-foreground">{daysLeft} days</strong>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={isBusy}
                          className="rounded-full"
                          onClick={() => handleRestoreTrashed(item)}
                        >
                          {isBusy ? (
                            <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                          )}
                          Restore
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={isBusy}
                          className="rounded-full text-destructive hover:text-destructive"
                          onClick={() => setPermanentDeleteId(item.id)}
                        >
                          <Trash2 className="mr-1 h-3.5 w-3.5" />
                          Delete forever
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {trashHasMore && (
                <div className="flex justify-center pt-2">
                  <Button
                    variant="outline"
                    className="rounded-full"
                    disabled={loadingTrash}
                    onClick={handleLoadMoreTrash}
                  >
                    {loadingTrash && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Load more trashed items
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      ) : loadingSummary && list.length === 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[320px] rounded-2xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <EmptyState
          icon={<Files className="h-6 w-6" />}
          title="Start your next application cleanly"
          sub="Pick from 8 locked templates with 1:1 MS Word & Vector PDF parity, or run Smart Import on an existing PDF/DOCX."
          action={
            <Button className="rounded-full" onClick={() => setCreateOpen(true)}>
              <Plus className="mr-1.5 h-4 w-4" /> Create New Resume
            </Button>
          }
        />
      ) : view === "grid" ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="group flex min-h-[260px] sm:min-h-[320px] flex-col items-center justify-center rounded-2xl border-2 border-dashed border-sage-line bg-card/50 p-6 text-center transition-all hover:-translate-y-1 hover:border-primary hover:bg-sage-mist/30 cursor-pointer"
            >
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-sage-mist text-primary transition-transform group-hover:scale-110">
                <Plus className="h-6 w-6" />
              </div>
              <div className="mt-3 text-sm font-semibold text-foreground">Create New Resume</div>
              <p className="mt-1 max-w-[190px] text-xs text-muted-foreground">
                Pick from 8 locked templates, match a job ad, or import PDF / DOCX
              </p>
            </button>

            {list.map((d) => (
              <DocCard key={d.id} doc={d} />
            ))}
          </div>

          {summaryHasMore && (
            <div className="flex justify-center pt-4">
              <Button
                variant="outline"
                className="rounded-full"
                disabled={loadingMoreSummary}
                onClick={handleLoadMoreActive}
              >
                {loadingMoreSummary && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Load more documents
              </Button>
            </div>
          )}
        </>
      ) : (
        <>
          <div className="overflow-hidden rounded-2xl border border-border bg-card">
            {list.map((d, i) => (
              <button
                key={d.id}
                onClick={() => router.push(`/editor/${d.id}`)}
                className={cn(
                  "flex w-full items-center gap-4 px-4 py-3 text-left hover:bg-muted cursor-pointer",
                  i > 0 && "border-t border-border"
                )}
              >
                <div
                  className="h-10 w-8 shrink-0 rounded border border-border"
                  style={{ borderTopColor: d.accent, borderTopWidth: 3 }}
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{d.title}</div>
                  <div className="text-xs text-muted-foreground">
                    Series {d.series || d.template} · edited{" "}
                    {d.updatedAt && !Number.isNaN(new Date(d.updatedAt).getTime())
                      ? new Date(d.updatedAt).toLocaleDateString()
                      : "Today"}
                  </div>
                </div>
                {d.score > 0 && (
                  <span className="rounded-full bg-sage-mist px-2.5 py-0.5 text-xs font-medium text-primary">
                    {d.score}%
                  </span>
                )}
              </button>
            ))}
          </div>

          {summaryHasMore && (
            <div className="flex justify-center pt-4">
              <Button
                variant="outline"
                className="rounded-full"
                disabled={loadingMoreSummary}
                onClick={handleLoadMoreActive}
              >
                {loadingMoreSummary && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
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
        <div className="py-20 text-center text-sm text-muted-foreground">
          Loading documents…
        </div>
      }
    >
      <DocumentsInner />
    </Suspense>
  );
}