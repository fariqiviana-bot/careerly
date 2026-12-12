"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { type Doc } from "@/lib/store";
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

export function RecentDocsSection({
  docs,
  onCreateResume,
  onAskSage,
  onRenameDoc,
  onDuplicateDoc,
  onRemoveDoc,
  embedded = false,
}: {
  docs: Doc[];
  onCreateResume: () => void;
  onAskSage: (prompt: string) => void;
  onRenameDoc: (id: string, title: string) => Promise<boolean>;
  onDuplicateDoc: (id: string) => Promise<string | null>;
  onRemoveDoc: (id: string) => Promise<boolean>;
  embedded?: boolean;
}) {
  const router = useRouter();
  const recentDocs = useMemo(() => docs.slice(0, 3), [docs]);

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
      if (e.key === "Escape") {
        setCtxState(null);
        setRenamingId(null);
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

  const handleTrash = async (doc: Doc) => {
    setCtxState(null);
    const ok = await onRemoveDoc(doc.id);
    if (ok) toast.success(`Moved "${cleanTitle(doc.title)}" to Trash`);
  };

  const quickLookDoc = quickLookIdx !== null ? recentDocs[quickLookIdx] ?? null : null;

  const content = (
    <>
      <div className="app-docs-head">
        <h2 className="app-sec-title">Recent documents</h2>
        <span className="app-docs-count app-tnum">
          {docs.length} {docs.length === 1 ? "document" : "documents"}
        </span>
        <Link href="/documents" className="app-docs-all app-focus rounded-[8px] px-1.5 py-0.5">
          <span>All documents</span>
          <ArrowRight strokeWidth={1.7} className="h-[13px] w-[13px]" />
        </Link>
      </div>

      <div className="app-docs-grid">
        {recentDocs.map((doc, idx) => {
          const badge = badgesById[doc.id] ?? { tone: "muted", text: "Not checked" };
          const title = cleanTitle(doc.title);
          const isLifted = ctxState?.doc.id === doc.id;
          const isRenaming = renamingId === doc.id;

          return (
            <div
              key={doc.id}
              role="button"
              tabIndex={0}
              data-lifted={isLifted ? "true" : "false"}
              aria-label={`Open ${title}`}
              onClick={() => {
                if (isRenaming) return;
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
                setCtxState({ doc, x: e.clientX, y: e.clientY });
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

                {/* Live first-page thumbnail */}
                <div className="app-doc-mini" aria-hidden="true">
                  <LiveDocThumb doc={doc} />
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
        })}

        {/* 4th Slot: New document tile */}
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
          <div
            style={{
              left: Math.min(
                ctxState.x,
                typeof window !== "undefined" ? window.innerWidth - 260 : ctxState.x
              ),
              top: Math.min(
                ctxState.y,
                typeof window !== "undefined" ? window.innerHeight - 310 : ctxState.y
              ),
            }}
            className="fixed z-50 flex flex-col gap-2"
          >
            {/* Quick-action capsule (Tailor, PDF, Ask Sage) */}
            <div className="app-doc-capsule">
              <button
                type="button"
                title="Tailor to a job"
                onClick={() => {
                  const id = ctxState.doc.id;
                  setCtxState(null);
                  router.push(`/editor/${id}?tab=tailor`);
                }}
                className="app-doc-capsule-btn app-focus cursor-pointer"
              >
                <Target strokeWidth={1.7} className="h-[15px] w-[15px]" />
              </button>
              <button
                type="button"
                title="Download PDF"
                onClick={() => {
                  const id = ctxState.doc.id;
                  setCtxState(null);
                  router.push(`/editor/${id}?export=pdf`);
                }}
                className="app-doc-capsule-btn app-focus cursor-pointer"
              >
                <Download strokeWidth={1.7} className="h-[15px] w-[15px]" />
              </button>
              <button
                type="button"
                title="Ask Sage about this document"
                onClick={() => {
                  const t = cleanTitle(ctxState.doc.title);
                  setCtxState(null);
                  onAskSage(`Review ${t} and suggest the highest-impact improvements`);
                }}
                className="app-doc-capsule-btn app-focus cursor-pointer"
              >
                <Sparkles strokeWidth={1.7} className="h-[15px] w-[15px]" />
              </button>
            </div>

            {/* Glass menu */}
            <div role="menu" className="app-ask-menu w-[240px]">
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
                onClick={() => void handleDuplicate(ctxState.doc)}
                className="app-ask-menu-item cursor-pointer"
              >
                <Copy strokeWidth={1.7} className="h-[15px] w-[15px] text-[var(--app-ink-3)]" />
                <span>Duplicate</span>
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
              </button>
            </div>
          </div>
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