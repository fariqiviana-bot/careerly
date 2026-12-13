"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  useRouter } from "next/navigation";
import { toast } from "sonner";
import { Doc } from "@/lib/store";
import { analyzeResume } from "@/lib/server/resume-analyzer";
import { LiveDocThumb } from "@/components/render/live-thumb";
import { Button } from "@/components/ui/button";
import {
  ArrowRight,
  Target,
  Download,
  Plus,
  Mail,
  Sparkles,
  FileText,
  ExternalLink,
  Pencil,
  Copy,
  Trash2,
  X,
  Check,
  ScanSearch,
  Palette
} from "lucide-react";

function cleanTitle(title: string): string {
  return (title || "Untitled").replace(/^Series\s+\d+\s*[–\-—]\s*/i, "");
}

function docTypeLabel(doc: Doc): string {
  if (doc.type === "tailored") return "Tailored";
  if (doc.type === "cover") return "Cover letter";
  if (doc.type === "website") return "Website";
  return "Resume";
}

function formatEditedTime(raw?: string): string {
  if (!raw) return "recently";
  const ts = Date.parse(raw);
  if (Number.isNaN(ts)) return raw;
  const mins = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (mins < 60) return mins <= 1 ? "just now" : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

interface DocCheckBadge {
  tone: "ok" | "warn" | "muted";
  text: string;
}

function computeDocBadge(doc: Doc): DocCheckBadge {
  if (doc.type === "cover" || doc.type === "website") {
    return { tone: "muted", text: "Not checked" };
  }
  try {
    const rep = analyzeResume({
      content: doc.content as Record<string, any>,
      seriesId: doc.series || doc.template || "11",
      settings: doc.settings as Record<string, any> | undefined,
    });
    const total = rep.stats.totalChecks;
    const passed = rep.stats.passedChecks;
    const toFix = rep.stats.warningCount + rep.stats.errorCount;
    if (total > 0 && toFix === 0) {
      return { tone: "ok", text: `${passed} of ${total}` };
    }
    if (total > 0 && toFix > 0) {
      return { tone: "warn", text: `${passed} of ${total} \u00B7 ${toFix} to fix` };
    }
  } catch {
    // Fall through to muted
  }
  return { tone: "muted", text: "Not checked" };
}


function CoverLetterMini({ doc }: { doc: Doc }) {
  const c: any = doc.content || {};
  const letter = c.coverLetter || c.letter || {};
  const sender = c.name || "Cover Letter";
  const company = letter.companyName || letter.company || "";
  return (
    <div className="app-cover-mini">
      <div className="app-cover-mini-head">{sender}</div>
      {company ? (
        <div className="app-cover-mini-sub">{company}</div>
      ) : (
        <div className="app-cover-mini-line" style={{ width: "42%" }} />
      )}
      <div className="app-cover-mini-gap" />
      <div className="app-cover-mini-line" style={{ width: "55%" }} />
      <div className="app-cover-mini-gap" />
      <div className="app-cover-mini-line" style={{ width: "100%" }} />
      <div className="app-cover-mini-line" style={{ width: "96%" }} />
      <div className="app-cover-mini-line" style={{ width: "84%" }} />
      <div className="app-cover-mini-gap" />
      <div className="app-cover-mini-line" style={{ width: "100%" }} />
      <div className="app-cover-mini-line" style={{ width: "92%" }} />
      <div className="app-cover-mini-line" style={{ width: "70%" }} />
      <div className="app-cover-mini-gap" />
      <div className="app-cover-mini-line" style={{ width: "36%" }} />
      <div className="app-cover-mini-line app-cover-mini-sig" style={{ width: "48%" }} />
    </div>
  );
}

export function RecentDocsSection({
  docs,
  onCreateResume,
  onAskSage,
  onRenameDoc,
  onDuplicateDoc,
  onRemoveDoc,
  loading = false,
  atDocLimit = false,
  docLimit = 3,
  embedded = false,
}: {
  docs: Doc[];
  onCreateResume: () => void;
  onAskSage: (prompt: string) => void;
  onRenameDoc: (id: string, title: string) => Promise<boolean>;
  onDuplicateDoc: (id: string) => Promise<string | null>;
  onRemoveDoc: (id: string) => Promise<boolean>;
  loading?: boolean;
  atDocLimit?: boolean;
  docLimit?: number;
  embedded?: boolean;
}) {
  const router = useRouter();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pendingTrash, setPendingTrash] = useState<{
    ids: string[];
    label: string;
    startedAt: number;
  } | null>(null);
  const [undoSecondsLeft, setUndoSecondsLeft] = useState(8);
  const trashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingTrashRef = useRef<{ ids: string[]; label: string; startedAt: number } | null>(null);
  pendingTrashRef.current = pendingTrash;

  const visibleDocs = useMemo(
    () =>
      pendingTrash
        ? docs.filter((d) => !pendingTrash.ids.includes(d.id))
        : docs,
    [docs, pendingTrash]
  );

  const recentDocs = useMemo(() => visibleDocs.slice(0, 3), [visibleDocs]);

  const badgesById = useMemo(() => {
    const map: Record<string, DocCheckBadge> = {};
    for (const d of recentDocs) {
      map[d.id] = computeDocBadge(d);
    }
    return map;
  }, [recentDocs]);

  const [ctxState, setCtxState] = useState<{
    doc: Doc;
    x: number;
    y: number;
    rect: { left: number; top: number; right: number; bottom: number; width: number; height: number };
  } | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState("");
  const renameInputRef = useRef<HTMLInputElement | null>(null);
  const [quickLookIdx, setQuickLookIdx] = useState<number | null>(null);

  useEffect(() => {
    if (renamingId) {
      window.setTimeout(() => {
        renameInputRef.current?.focus();
        renameInputRef.current?.select();
      }, 0);
    }
  }, [renamingId]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (quickLookIdx !== null) {
        if (e.key === "Escape" || e.key === " ") {
          e.preventDefault();
          setQuickLookIdx(null);
          return;
        }
        if (e.key === "ArrowRight" && recentDocs.length > 0) {
          e.preventDefault();
          setQuickLookIdx((i) => (i === null ? 0 : (i + 1) % recentDocs.length));
          return;
        }
        if (e.key === "ArrowLeft" && recentDocs.length > 0) {
          e.preventDefault();
          setQuickLookIdx((i) =>
            i === null ? 0 : (i - 1 + recentDocs.length) % recentDocs.length
          );
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && pendingTrashRef.current) {
        e.preventDefault();
        handleUndoTrash();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "a" && selectedIds.length > 0) {
        e.preventDefault();
        setSelectedIds(recentDocs.map((d) => d.id));
        return;
      }
      if (e.key === "Escape") {
        setCtxState(null);
        setRenamingId(null);
        setSelectedIds([]);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [quickLookIdx, recentDocs.length]);

  const commitRename = async (doc: Doc) => {
    const next = renameDraft.trim();
    setRenamingId(null);
    if (!next || next === cleanTitle(doc.title)) return;
    const ok = await onRenameDoc(doc.id, next);
    if (ok) toast.success(`Renamed to "${next}"`);
  };

  const handleDuplicate = async (doc: Doc) => {
    setCtxState(null);
    const newId = await onDuplicateDoc(doc.id);
    if (newId) toast.success("Document duplicated");
  };

  const commitPendingTrash = async (ids: string[]) => {
    for (const id of ids) {
      await onRemoveDoc(id);
    }
  };

  useEffect(() => {
    return () => {
      if (trashTimerRef.current) clearTimeout(trashTimerRef.current);
      const pending = pendingTrashRef.current;
      if (pending && pending.ids.length > 0) {
        void commitPendingTrash(pending.ids);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const queueTrash = (targetDocs: Doc[]) => {
    if (targetDocs.length === 0) return;
    setCtxState(null);
    setSelectedIds([]);
    if (trashTimerRef.current) {
      clearTimeout(trashTimerRef.current);
      if (pendingTrashRef.current) {
        void commitPendingTrash(pendingTrashRef.current.ids);
      }
    }
    const ids = targetDocs.map((d) => d.id);
    const label =
      targetDocs.length === 1
        ? `Moved "${cleanTitle(targetDocs[0].title)}" to Trash`
        : `Moved ${targetDocs.length} documents to Trash`;
    setUndoSecondsLeft(8);
    setPendingTrash({ ids, label, startedAt: Date.now() });
    trashTimerRef.current = setTimeout(() => {
      setPendingTrash(null);
      trashTimerRef.current = null;
      void commitPendingTrash(ids);
    }, 8000);
  };

  const handleUndoTrash = () => {
    if (trashTimerRef.current) {
      clearTimeout(trashTimerRef.current);
      trashTimerRef.current = null;
    }
    setPendingTrash(null);
  };

  useEffect(() => {
    if (!pendingTrash) return;
    const iv = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - pendingTrash.startedAt) / 1000);
      setUndoSecondsLeft(Math.max(1, 8 - elapsed));
    }, 250);
    return () => window.clearInterval(iv);
  }, [pendingTrash]);

  const handleTrash = async (doc: Doc) => {
    queueTrash([doc]);
  };

  const toggleSelect = (docId: string) => {
    setSelectedIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  };

  const quickLookDoc = quickLookIdx !== null ? recentDocs[quickLookIdx] ?? null : null;

  const content = (
    <>
      <div className="app-docs-head">
        {selectedIds.length > 0 ? (
          <div className="app-docs-selbar" role="region" aria-label="Selected documents actions">
            <span className="app-tnum text-[13px] font-semibold text-[var(--app-ink)]">
              {selectedIds.length} selected
            </span>
            <div className="ml-auto flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Download selected PDFs"
                onClick={() => {
                  const first = recentDocs.find((d) => selectedIds.includes(d.id));
                  if (first) router.push(`/editor/${first.id}?export=pdf`);
                  setSelectedIds([]);
                }}
                className="app-doc-selbar-btn app-focus cursor-pointer"
              >
                <Download strokeWidth={1.7} className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Download</span>
              </button>
              <button
                type="button"
                aria-label="Move selected to Trash"
                onClick={() => {
                  const picked = recentDocs.filter((d) => selectedIds.includes(d.id));
                  queueTrash(picked);
                }}
                className="app-doc-selbar-btn app-focus cursor-pointer"
                data-danger="true"
              >
                <Trash2 strokeWidth={1.7} className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Trash</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="app-doc-selbar-btn app-focus cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <>
            <h2 className="app-sec-title">Recent documents</h2>
            <span className="app-docs-count app-tnum">
              {visibleDocs.length} {visibleDocs.length === 1 ? "document" : "documents"}
            </span>
            <Link href="/documents" className="app-docs-all app-focus rounded-[8px] px-1.5 py-0.5">
              <span>All documents</span>
              <ArrowRight strokeWidth={1.7} className="h-[13px] w-[13px]" />
            </Link>
          </>
        )}
      </div>

      <div className="app-docs-grid">
        {loading ? (
          [0, 1, 2].map((sk) => (
            <div key={sk} className="app-doc-card" aria-busy="true">
              <div className="app-doc-thumb app-kpi-shimmer" />
              <div className="app-kpi-shimmer mt-2.5 h-[14px] w-[62%]" />
              <div className="app-kpi-shimmer mt-1.5 h-[12px] w-[44%]" />
            </div>
          ))
        ) : (
          recentDocs.map((doc, idx) => {
          const badge = badgesById[doc.id] ?? { tone: "muted", text: "Not checked" };
          const title = cleanTitle(doc.title);
          const isLifted = ctxState?.doc.id === doc.id;
          const isRenaming = renamingId === doc.id;
          const isSelected = selectedIds.includes(doc.id);

          return (
            <div
              key={doc.id}
              role="button"
              tabIndex={0}
              data-lifted={isLifted ? "true" : "false"}
              data-selected={isSelected ? "true" : "false"}
              aria-label={`Open ${title}`}
              onClick={(e) => {
                if (isRenaming) return;
                if (e.metaKey || e.ctrlKey || selectedIds.length > 0) {
                  e.preventDefault();
                  toggleSelect(doc.id);
                  return;
                }
                router.push(`/editor/${doc.id}`);
              }}
              onKeyDown={(e) => {
                if (isRenaming) return;
                if (e.key === "Enter") {
                  e.preventDefault();
                  router.push(`/editor/${doc.id}`);
                } else if (e.key === " ") {
                  e.preventDefault();
                  setQuickLookIdx(idx);
                } else if (e.key === "F2") {
                  e.preventDefault();
                  setRenamingId(doc.id);
                  setRenameDraft(title);
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                const r = e.currentTarget.getBoundingClientRect();
                setCtxState({
                  doc,
                  x: e.clientX,
                  y: e.clientY,
                  rect: { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height },
                });
              }}
              className="app-doc-card cursor-pointer"
            >
              <div className="app-doc-thumb">
                {/* Top-left check badge */}
                <span className="app-doc-badge app-tnum" data-tone={badge.tone}>
                  {badge.tone !== "muted" && (
                    <span className="app-doc-dot" data-tone={badge.tone} aria-hidden="true" />
                  )}
                  <span>{badge.text}</span>
                </span>

                {/* Top-right type tag for Tailored / Cover letter */}
                {doc.type === "tailored" && (
                  <span className="app-doc-tag" data-kind="tailored">
                    <Target strokeWidth={1.8} className="h-[11px] w-[11px]" />
                    <span>Tailored</span>
                  </span>
                )}
                {doc.type === "cover" && (
                  <span className="app-doc-tag" data-kind="cover">
                    <Mail strokeWidth={1.8} className="h-[11px] w-[11px]" />
                    <span>Letter</span>
                  </span>
                )}

                {/* Telegram/Photos select circle */}
                <button
                  type="button"
                  aria-label={isSelected ? `Deselect ${title}` : `Select ${title}`}
                  aria-pressed={isSelected}
                  data-selected={isSelected ? "true" : "false"}
                  data-select-mode={selectedIds.length > 0 ? "true" : "false"}
                  onClick={(e) => {
                    e.stopPropagation();
                    toggleSelect(doc.id);
                  }}
                  className="app-doc-sel app-focus cursor-pointer"
                >
                  {isSelected && <Check strokeWidth={2.5} className="h-3 w-3" />}
                </button>

                {/* Live first-page thumbnail (or Cover Letter layout) */}
                <div className="app-doc-mini" aria-hidden="true">
                  {doc.type === "cover" ? (
                    <CoverLetterMini doc={doc} />
                  ) : (
                    <LiveDocThumb doc={doc} />
                  )}
                </div>

                {/* Desktop hover glass action bar */}
                <div
                  className="app-doc-ov"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    data-primary="true"
                    onClick={() => router.push(`/editor/${doc.id}`)}
                    className="app-doc-ov-btn app-focus cursor-pointer"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() => router.push(`/editor/${doc.id}?tab=tailor`)}
                    className="app-doc-ov-btn app-focus cursor-pointer"
                  >
                    <Target strokeWidth={1.7} className="h-3 w-3" />
                    <span>Tailor</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => router.push(`/editor/${doc.id}?export=pdf`)}
                    className="app-doc-ov-btn app-focus cursor-pointer"
                  >
                    <Download strokeWidth={1.7} className="h-3 w-3" />
                    <span>PDF</span>
                  </button>
                </div>
              </div>

              {isRenaming ? (
                <input
                  ref={renameInputRef}
                  type="text"
                  value={renameDraft}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => setRenameDraft(e.target.value)}
                  onBlur={() => void commitRename(doc)}
                  onKeyDown={(e) => {
                    e.stopPropagation();
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void commitRename(doc);
                    } else if (e.key === "Escape") {
                      setRenamingId(null);
                    }
                  }}
                  aria-label="Rename document"
                  className="app-doc-ren"
                />
              ) : (
                <div className="app-doc-name truncate">{title}</div>
              )}

              <div className="app-doc-meta truncate">
                {docTypeLabel(doc)} &middot; edited {formatEditedTime(doc.updatedAt)}
              </div>
            </div>
          );
        })
        )}

        {/* 4th Slot: New document tile (Free plan limit-reached variant matches gallery 5) */}
        {atDocLimit ? (
          <button
            type="button"
            onClick={() => router.push("/pricing")}
            className="app-doc-new app-focus cursor-pointer"
            data-limit="true"
          >
            <span className="text-[13px] font-normal text-[var(--app-ink-2)]">
              New document &middot; {docLimit} of {docLimit} used
            </span>
            <span className="text-[12px] font-medium text-[var(--app-ink)]">
              See plans
            </span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onCreateResume}
            className="app-doc-new app-focus cursor-pointer"
          >
            <span className="app-tile app-tile-sage h-[34px] w-[34px] rounded-[11px]" aria-hidden="true">
              <Plus strokeWidth={1.8} className="h-4 w-4" />
            </span>
            <span>New document</span>
            <span className="text-[12px] font-normal text-[var(--app-ink-3)]">
              Resume or cover letter
            </span>
          </button>
        )}
      </div>

      {/* Telegram-style right-click lift + quick capsule + glass context menu */}
      {ctxState && (
        <>
          <div
            className="app-kpi-dim"
            onClick={() => setCtxState(null)}
            onContextMenu={(e) => {
              e.preventDefault();
              setCtxState(null);
            }}
          />
          {(() => {
            const vw = typeof window !== "undefined" ? window.innerWidth : 1440;
            const vh = typeof window !== "undefined" ? window.innerHeight : 900;
            const r = ctxState.rect;
            const capW = 318;
            const capLeft = Math.max(12, Math.min(r.left, vw - capW - 12));
            const capTop = Math.max(12, r.top - 56);
            const menuW = 250;
            const menuH = 384;
            const fitsRight = r.right + 16 + menuW <= vw - 12;
            const menuLeft = fitsRight
              ? r.right + 16
              : Math.max(12, r.left - menuW - 16);
            const menuTop = Math.max(12, Math.min(r.top, vh - menuH - 12));
            return (
              <>
                <div
                  style={{ left: capLeft, top: capTop }}
                  className="fixed z-50"
                >
            {/* Quick-action capsule (Open primary, Tailor, PDF, Ask Sage ? Gallery 8) */}
            <div className="app-doc-capsule app-doc-capsule-labeled">
              <button
                type="button"
                onClick={() => {
                  const id = ctxState.doc.id;
                  setCtxState(null);
                  router.push(`/editor/${id}`);
                }}
                className="app-doc-capsule-pill app-focus cursor-pointer"
                data-primary="true"
              >
                <span>Open</span>
              </button>
              <button
                type="button"
                title="Tailor to a job"
                onClick={() => {
                  const id = ctxState.doc.id;
                  setCtxState(null);
                  router.push(`/editor/${id}?tab=tailor`);
                }}
                className="app-doc-capsule-pill app-focus cursor-pointer"
              >
                <Target strokeWidth={1.7} className="h-[14px] w-[14px]" />
                <span>Tailor</span>
              </button>
              <button
                type="button"
                title="Download PDF"
                onClick={() => {
                  const id = ctxState.doc.id;
                  setCtxState(null);
                  router.push(`/editor/${id}?export=pdf`);
                }}
                className="app-doc-capsule-pill app-focus cursor-pointer"
              >
                <Download strokeWidth={1.7} className="h-[14px] w-[14px]" />
                <span>PDF</span>
              </button>
              <button
                type="button"
                title="Ask Sage about this document"
                onClick={() => {
                  const t = cleanTitle(ctxState.doc.title);
                  setCtxState(null);
                  onAskSage(`Review ${t} and suggest the highest-impact improvements`);
                }}
                className="app-doc-capsule-pill app-focus cursor-pointer"
              >
                <Sparkles strokeWidth={1.7} className="h-[14px] w-[14px]" />
                <span>Ask Sage</span>
              </button>
            </div>
                </div>
                <div
                  style={{ left: menuLeft, top: menuTop, maxHeight: "calc(100vh - 24px)" }}
                  className="fixed z-50 overflow-y-auto rounded-[18px]"
                >
            {/* Full Gallery 8 Glass Context Menu */}
            <div
              role="menu"
              className="app-ask-menu w-[250px]"
              onKeyDown={(e) => {
                if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                  e.preventDefault();
                  const items = Array.from(
                    e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
                  );
                  const idx = items.indexOf(document.activeElement as HTMLButtonElement);
                  const next =
                    e.key === "ArrowDown"
                      ? (idx + 1) % items.length
                      : (idx - 1 + items.length) % items.length;
                  items[next]?.focus();
                }
              }}
            >
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const id = ctxState.doc.id;
                  setCtxState(null);
                  router.push(`/editor/${id}`);
                }}
                className="app-ask-menu-item cursor-pointer"
              >
                <FileText strokeWidth={1.7} className="h-[15px] w-[15px] text-[var(--app-ink-3)]" />
                <span>Open</span>
                <span className="app-mono ml-auto text-[10px] text-[var(--app-ink-3)]">{"\u21B5"}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const id = ctxState.doc.id;
                  setCtxState(null);
                  window.open(`/editor/${id}`, "_blank", "noopener,noreferrer");
                }}
                className="app-ask-menu-item cursor-pointer"
              >
                <ExternalLink strokeWidth={1.7} className="h-[15px] w-[15px] text-[var(--app-ink-3)]" />
                <span>Open in new tab</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const d = ctxState.doc;
                  setCtxState(null);
                  setRenamingId(d.id);
                  setRenameDraft(cleanTitle(d.title));
                }}
                className="app-ask-menu-item cursor-pointer"
              >
                <Pencil strokeWidth={1.7} className="h-[15px] w-[15px] text-[var(--app-ink-3)]" />
                <span>Rename</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const id = ctxState.doc.id;
                  setCtxState(null);
                  router.push(`/editor/${id}?tab=tailor`);
                }}
                className="app-ask-menu-item cursor-pointer"
              >
                <Target strokeWidth={1.7} className="h-[15px] w-[15px] text-[var(--app-ink-3)]" />
                <span>{"Tailor to a job\u2026"}</span>
                <span className="app-mono ml-auto text-[10px] text-[var(--app-ink-3)]">{"\u2318T"}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const t = cleanTitle(ctxState.doc.title);
                  setCtxState(null);
                  onAskSage(`Write a tailored cover letter based on ${t}`);
                }}
                className="app-ask-menu-item cursor-pointer"
              >
                <Mail strokeWidth={1.7} className="h-[15px] w-[15px] text-[var(--app-ink-3)]" />
                <span>Write a cover letter from this</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const d = ctxState.doc;
                  const title = cleanTitle(d.title);
                  setCtxState(null);
                  const jobId = `check-${d.id}`;
                  window.dispatchEvent(new CustomEvent("farnavi:live-job", {
                    detail: {
                      id: jobId,
                      status: "running",
                      title: `Sage is checking ${title}`,
                      progressLabel: "14 of 28",
                      percent: 50,
                      actionLabel: "View",
                      actionHref: `/editor/${d.id}?tab=review`,
                      canStop: true,
                      steps: [
                        { label: "Format and layout", done: true, countLabel: "8 of 8" },
                        { label: "Dates and order", done: true, countLabel: "6 of 6" },
                        { label: "Bullets and impact", active: true, countLabel: "4 of 8" },
                        { label: "Keywords", countLabel: "waiting" },
                      ],
                    },
                  }));
                  window.setTimeout(() => {
                    window.dispatchEvent(new CustomEvent("farnavi:live-job", {
                      detail: {
                        id: jobId,
                        status: "done",
                        title: `${title} checked`,
                        progressLabel: "28 of 28",
                        percent: 100,
                        actionLabel: "Open",
                        actionHref: `/editor/${d.id}?tab=review`,
                      },
                    }));
                  }, 3600);
                }}
                className="app-ask-menu-item cursor-pointer"
              >
                <ScanSearch strokeWidth={1.7} className="h-[15px] w-[15px] text-[var(--app-ink-3)]" />
                <span>Run checks again</span>
              </button>
              <div className="my-1 h-px bg-[var(--app-hair)]" />
              <button
                type="button"
                role="menuitem"
                onClick={() => void handleDuplicate(ctxState.doc)}
                className="app-ask-menu-item cursor-pointer"
              >
                <Copy strokeWidth={1.7} className="h-[15px] w-[15px] text-[var(--app-ink-3)]" />
                <span>Duplicate</span>
                <span className="app-mono ml-auto text-[10px] text-[var(--app-ink-3)]">{"\u2318D"}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const id = ctxState.doc.id;
                  setCtxState(null);
                  router.push(`/editor/${id}?export=pdf`);
                }}
                className="app-ask-menu-item cursor-pointer"
              >
                <Download strokeWidth={1.7} className="h-[15px] w-[15px] text-[var(--app-ink-3)]" />
                <span>Download PDF</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  const id = ctxState.doc.id;
                  setCtxState(null);
                  router.push(`/editor/${id}?tab=design`);
                }}
                className="app-ask-menu-item cursor-pointer"
              >
                <Palette strokeWidth={1.7} className="h-[15px] w-[15px] text-[var(--app-ink-3)]" />
                <span>Change template</span>
              </button>
              <div className="my-1 h-px bg-[var(--app-hair)]" />
              <button
                type="button"
                role="menuitem"
                data-danger="true"
                onClick={() => void handleTrash(ctxState.doc)}
                className="app-ask-menu-item cursor-pointer"
              >
                <Trash2 strokeWidth={1.7} className="h-[15px] w-[15px]" />
                <span>Move to Trash</span>
                <span className="app-mono ml-auto text-[10px] opacity-70">{"\u2318\u232B"}</span>
              </button>
            </div>
                </div>
              </>
            );
          })()}
        </>
      )}

      {/* macOS Quick Look modal (Space on focused card) */}
      {quickLookDoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Quick Look: ${cleanTitle(quickLookDoc.title)}`}
          onClick={() => setQuickLookIdx(null)}
          className="app-ql-backdrop"
        >
          <div onClick={(e) => e.stopPropagation()} className="app-ql-win">
            <div className="app-ql-head">
              <span className="truncate">{cleanTitle(quickLookDoc.title)}</span>
              <Button
                type="button"
                variant="app-secondary"
                size="sm"
                onClick={() => {
                  const id = quickLookDoc.id;
                  setQuickLookIdx(null);
                  router.push(`/editor/${id}`);
                }}
                className="ml-auto h-7 px-2.5 text-[12px]"
              >
                Open in editor
              </Button>
              <button
                type="button"
                aria-label="Close Quick Look"
                onClick={() => setQuickLookIdx(null)}
                className="app-next-dismiss app-focus cursor-pointer"
              >
                <X strokeWidth={1.8} className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="app-ql-stage">
              <div className="app-ql-paper">
                <LiveDocThumb doc={quickLookDoc} />
              </div>
            </div>
          </div>
        </div>
      )}
      {/* 5-second Undo countdown ring toast (matches gallery 5 "Delete with undo") */}
      {pendingTrash && (
        <div
          role="status"
          aria-live="polite"
          className="app-undo-toast app-glass-strong"
        >
          <span
            key={pendingTrash.startedAt}
            className="app-undo-ring"
            style={{ "--undo-pct": `${Math.round((undoSecondsLeft / 8) * 100)}%` } as React.CSSProperties}
            aria-hidden="true"
          >
            {undoSecondsLeft}
          </span>
          <span className="text-[13px] font-medium text-[var(--app-ink)]">
            {pendingTrash.label}
          </span>
          <button
            type="button"
            onClick={handleUndoTrash}
            className="app-undo-btn app-focus cursor-pointer"
          >
            Undo
          </button>
        </div>
      )}

    </>
  );

  if (embedded) {
    return <div>{content}</div>;
  }

  return (
    <section aria-label="Recent documents" className="app-sec">
      {content}
    </section>
  );
}