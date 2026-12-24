"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  FileText,
  Mail,
  Plus,
  ScanSearch,
  Search,
  Sparkles,
  SquareKanban,
  Target,
  type LucideIcon,
} from "lucide-react";
import type { Doc, Job, TrackItem } from "@/lib/store";
import { FREE_MAX_RESUMES } from "@/lib/billing/plan-policy";

export interface PaletteNavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

type FilterTab = "all" | "actions" | "documents" | "jobs" | "sage";

interface PaletteEntry {
  id: string;
  group: "Actions" | "Documents" | "Jobs" | "Pages" | "Ask Sage";
  title: string;
  sub: string;
  keywords: string;
  kbd?: string[];
  href?: string;
  badge?: string;
  kind: "action-gold" | "action-sage" | "action-heather" | "doc" | "job" | "page";
  icon?: LucideIcon;
  onRun: (openInNewTab?: boolean) => void;
}

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  navItems: PaletteNavItem[];
  hiddenHrefs: string[];
  docs: Doc[];
  tracker: TrackItem[];
  jobs: Job[];
  atDocLimit: boolean;
  onNewDocument: () => void;
  onAskSage: (prompt?: string) => void;
}

const FILTER_ORDER: FilterTab[] = ["all", "actions", "documents", "jobs", "sage"];

const FILTER_LABELS: { id: FilterTab; label: string; kbd?: string }[] = [
  { id: "all", label: "All" },
  { id: "actions", label: "Actions", kbd: "⌘1" },
  { id: "documents", label: "Documents", kbd: "⌘2" },
  { id: "jobs", label: "Jobs", kbd: "⌘3" },
  { id: "sage", label: "Ask Sage", kbd: "⌘4" },
];

function cleanDocTitle(title: string): string {
  return (title || "Untitled").replace(/^Series\s+\d+\s*[—\-·]\s*/i, "");
}

function formatShortEdited(raw?: string): string {
  if (!raw) return "recently";
  const ts = Date.parse(raw);
  if (Number.isNaN(ts)) return raw;
  const diffMs = Date.now() - ts;
  const hrs = Math.floor(diffMs / 3_600_000);
  if (hrs < 1) return "just now";
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function CommandPalette({
  open,
  onOpenChange,
  navItems,
  hiddenHrefs,
  docs,
  tracker,
  jobs,
  atDocLimit,
  onNewDocument,
  onAskSage,
}: CommandPaletteProps) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<FilterTab>("all");
  const [activeIndex, setActiveIndex] = useState(0);

  // Capture trigger for focus restoration on close
  useEffect(() => {
    if (open) {
      triggerRef.current = document.activeElement as HTMLElement | null;
      setQuery("");
      setFilter("all");
      setActiveIndex(0);
      const id = window.requestAnimationFrame(() => inputRef.current?.focus());
      return () => window.cancelAnimationFrame(id);
    } else if (triggerRef.current && typeof triggerRef.current.focus === "function") {
      triggerRef.current.focus();
      triggerRef.current = null;
    }
  }, [open]);

  const close = useCallback(() => onOpenChange(false), [onOpenChange]);

  const navigate = useCallback(
    (href: string, newTab?: boolean) => {
      close();
      if (newTab) {
        window.open(href, "_blank", "noopener,noreferrer");
      } else {
        router.push(href);
      }
    },
    [close, router]
  );

  const primaryResume = useMemo(
    () => docs.find((d) => d.type === "resume") || docs[0] || null,
    [docs]
  );

  const entries = useMemo<PaletteEntry[]>(() => {
    const q = query.trim();
    const list: PaletteEntry[] = [];

    // 1. Actions
    list.push(
      {
        id: "act-tailor",
        group: "Actions",
        title: "Tailor a resume to a job",
        sub: "Paste a job ad, Sage matches your resume",
        keywords: "tailor resume job match ats",
        kbd: ["⌘", "T"],
        kind: "action-gold",
        icon: Target,
        onRun: (nt) =>
          navigate(
            primaryResume ? `/editor/${primaryResume.id}?tab=tailor` : "/checker",
            nt
          ),
      },
      {
        id: "act-new",
        group: "Actions",
        title: atDocLimit ? `New document (${FREE_MAX_RESUMES} of ${FREE_MAX_RESUMES} free resume used · See plans)` : "New document",
        sub: atDocLimit
          ? "Upgrade to create unlimited resumes and cover letters"
          : "Start from a template or import a PDF/DOCX",
        keywords: "new create resume document template import pdf",
        kbd: ["⌘", "N"],
        kind: "action-sage",
        icon: Plus,
        onRun: () => {
          close();
          if (atDocLimit) router.push("/pricing");
          else onNewDocument();
        },
      },
      {
        id: "act-cover",
        group: "Actions",
        title: "Write a cover letter",
        sub: "Draft a tailored cover letter from your resume",
        keywords: "cover letter write mail",
        kind: "action-sage",
        icon: Mail,
        onRun: (nt) => navigate("/documents?tab=cover", nt),
      },
      {
        id: "act-check",
        group: "Actions",
        title: "Run ATS checks",
        sub: "Check formatting, keywords and impact metrics",
        keywords: "check ats scan review score",
        kind: "action-sage",
        icon: ScanSearch,
        onRun: (nt) =>
          navigate(
            primaryResume ? `/editor/${primaryResume.id}?tab=review` : "/checker",
            nt
          ),
      }
    );

    // 2. Ask Sage (always present; mirrors typed query if present)
    list.push({
      id: "act-sage-query",
      group: q ? "Ask Sage" : "Actions",
      title: q
        ? `Ask Sage “${q}”`
        : "Ask Sage “tailor my resume for a fintech role”",
      sub: "Sage asks before adding anything",
      keywords: `ask sage ai assistant help ${q}`,
      kbd: ["↵"],
      kind: "action-heather",
      icon: Sparkles,
      onRun: () => {
        close();
        onAskSage(q || undefined);
      },
    });

    // 3. Documents
    const sortedDocs = [...docs].sort((a, b) =>
      (b.updatedAt || "").localeCompare(a.updatedAt || "")
    );
    for (const d of sortedDocs) {
      const typeLabel =
        d.type === "tailored"
          ? "Tailored"
          : d.type === "cover"
            ? "Cover letter"
            : "Resume";
      const passed = Number.isFinite(Number(d.score))
        ? Math.round((Math.min(100, Math.max(0, Number(d.score))) / 100) * 28)
        : 24;
      list.push({
        id: `doc-${d.id}`,
        group: "Documents",
        title: cleanDocTitle(d.title),
        sub: `${typeLabel} · ${passed} of 28 checks · edited ${formatShortEdited(d.updatedAt)}`,
        keywords: `${d.title} ${typeLabel} ${d.tailoredCompany || ""} document resume`,
        href: `/editor/${d.id}`,
        kind: "doc",
        onRun: (nt) => navigate(`/editor/${d.id}`, nt),
      });
    }

    // 4. Jobs (Tracker items + Job board items)
    const seenJobKey = new Set<string>();
    for (const t of tracker) {
      const k = `${t.title.toLowerCase()}::${t.company.toLowerCase()}`;
      seenJobKey.add(k);
      const stageLabel =
        t.status === "shortlist"
          ? "Saved"
          : t.status === "auto"
            ? "Ready to apply"
            : t.status.charAt(0).toUpperCase() + t.status.slice(1);
      list.push({
        id: `tr-${t.id}`,
        group: "Jobs",
        title: `${t.title} · ${t.company}`,
        sub: `${stageLabel}${t.location ? ` · ${t.location}` : ""}${t.notes ? ` · ${t.notes}` : ""}`,
        keywords: `${t.title} ${t.company} ${stageLabel} ${t.location || ""} job tracker`,
        href: "/tracker",
        kind: "job",
        icon: Briefcase,
        onRun: (nt) => navigate("/tracker", nt),
      });
    }
    for (const j of jobs) {
      const k = `${j.title.toLowerCase()}::${j.company.toLowerCase()}`;
      if (seenJobKey.has(k)) continue;
      list.push({
        id: `job-${j.id}`,
        group: "Jobs",
        title: `${j.title} · ${j.company}`,
        sub: [j.location, j.mode, j.salary].filter(Boolean).join(" · "),
        keywords: `${j.title} ${j.company} ${j.tags.join(" ")} ${j.location || ""} job`,
        href: "/jobs",
        kind: "job",
        icon: Briefcase,
        onRun: (nt) => navigate("/jobs", nt),
      });
    }

    // 5. Pages (including hidden sidebar pages)
    const hiddenSet = new Set(hiddenHrefs);
    for (const item of navItems) {
      const isHidden = hiddenSet.has(item.href);
      list.push({
        id: `page-${item.href}`,
        group: "Pages",
        title: item.label,
        sub: isHidden ? "Hidden from sidebar · press ↵ to open" : `Go to ${item.label}`,
        keywords: `${item.label} ${item.href} page navigate ${isHidden ? "hidden" : ""}`,
        badge: isHidden ? "Hidden" : undefined,
        href: item.href,
        kind: "page",
        icon: item.icon,
        onRun: (nt) => navigate(item.href, nt),
      });
    }

    return list;
  }, [
    query,
    docs,
    tracker,
    jobs,
    navItems,
    hiddenHrefs,
    atDocLimit,
    primaryResume,
    navigate,
    close,
    router,
    onNewDocument,
    onAskSage,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    let pool = entries.filter((e) => {
      if (filter === "actions") return e.group === "Actions" || e.group === "Pages";
      if (filter === "documents") return e.group === "Documents";
      if (filter === "jobs") return e.group === "Jobs";
      if (filter === "sage") return e.id === "act-sage-query";
      return true;
    });

    if (q) {
      pool = pool.filter(
        (e) =>
          e.id === "act-sage-query" ||
          e.title.toLowerCase().includes(q) ||
          e.sub.toLowerCase().includes(q) ||
          e.keywords.toLowerCase().includes(q)
      );
      // Put exact title/action matches ahead of the Sage fallthrough unless only Sage matches
      pool.sort((a, b) => {
        if (a.id === "act-sage-query" && pool.length > 1) return 1;
        if (b.id === "act-sage-query" && pool.length > 1) return -1;
        const aStarts = a.title.toLowerCase().startsWith(q) ? 0 : 1;
        const bStarts = b.title.toLowerCase().startsWith(q) ? 0 : 1;
        return aStarts - bStarts;
      });
    } else if (filter === "all") {
      // Compact curated default view: top actions, 3 docs, 2 jobs, pages
      const acts = pool.filter((e) => e.group === "Actions").slice(0, 3);
      const dcs = pool.filter((e) => e.group === "Documents").slice(0, 3);
      const jbs = pool.filter((e) => e.group === "Jobs").slice(0, 2);
      const pgs = pool.filter((e) => e.group === "Pages").slice(0, 4);
      pool = [...acts, ...dcs, ...jbs, ...pgs];
    }

    return pool;
  }, [entries, filter, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, filter]);

  // Keyboard handling inside palette: ↑↓, ↵, ⌘↵, Tab (cycle filter), ⌘1-4, Esc
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (e.key === "Escape") {
        e.preventDefault();
        close();
        return;
      }
      if (mod && ["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        const map: Record<string, FilterTab> = {
          "1": "actions",
          "2": "documents",
          "3": "jobs",
          "4": "sage",
        };
        const target = map[e.key];
        setFilter((curr) => (curr === target ? "all" : target));
        return;
      }
      if (e.key === "Tab") {
        e.preventDefault();
        setFilter((curr) => {
          const i = FILTER_ORDER.indexOf(curr);
          const next = e.shiftKey
            ? (i - 1 + FILTER_ORDER.length) % FILTER_ORDER.length
            : (i + 1) % FILTER_ORDER.length;
          return FILTER_ORDER[next];
        });
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((i) => (filtered.length ? (i + 1) % filtered.length : 0));
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((i) =>
          filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
        );
        return;
      }
      if (e.key === "Enter") {
        e.preventDefault();
        const selected = filtered[activeIndex];
        if (selected) {
          selected.onRun(mod);
        } else if (query.trim()) {
          close();
          onAskSage(query.trim());
        }
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, filtered, activeIndex, query, close, onAskSage]);

  // Keep active row scrolled into view
  useEffect(() => {
    if (!open || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(
      `[data-pal-idx="${activeIndex}"]`
    );
    el?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, open]);

  if (!open) return null;

  // Group filtered items while preserving global flat index for keyboard nav
  const grouped: { group: string; items: { entry: PaletteEntry; idx: number }[] }[] = [];
  filtered.forEach((entry, idx) => {
    let bucket = grouped.find((g) => g.group === entry.group);
    if (!bucket) {
      bucket = { group: entry.group, items: [] };
      grouped.push(bucket);
    }
    bucket.items.push({ entry, idx });
  });

  return (
    <div
      className="app-ov-dim"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={close}
    >
      <div className="app-pal" onClick={(e) => e.stopPropagation()}>
        {/* Search Input Row (60px) */}
        <div className="app-pal-in">
          <Search strokeWidth={1.7} className="h-5 w-5 shrink-0 text-[var(--app-ink-3)]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search pages, documents, jobs, or ask Sage…"
            aria-label="Search commands, documents, jobs, or ask Sage"
            className="app-pal-input"
          />
          <span className="app-pal-esc">esc to close</span>
        </div>

        {/* Filter Chips Row (⌘1–⌘4) */}
        <div className="app-pal-filters" role="tablist" aria-label="Filter results">
          {FILTER_LABELS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-active={active ? "true" : "false"}
                className="app-pal-chip app-focus"
                onClick={() => setFilter(tab.id)}
              >
                <span>{tab.label}</span>
                {tab.kbd && <kbd>{tab.kbd}</kbd>}
              </button>
            );
          })}
        </div>

        {/* Grouped Results */}
        <div ref={listRef} className="app-pal-body" role="listbox">
          {grouped.length === 0 ? (
            <div className="app-pal-empty">
              <span>No matching items.</span>
              {query.trim() && (
                <button
                  type="button"
                  className="app-pal-empty-btn app-focus"
                  onClick={() => {
                    close();
                    onAskSage(query.trim());
                  }}
                >
                  <Sparkles className="h-3.5 w-3.5" strokeWidth={1.7} />
                  <span>Ask Sage “{query.trim()}”</span>
                </button>
              )}
            </div>
          ) : (
            grouped.map((sec) => (
              <div key={sec.group} className="app-pal-group">
                <div className="app-pal-gh">{sec.group}</div>
                {sec.items.map(({ entry, idx }) => {
                  const Icon = entry.icon || FileText;
                  const isActive = idx === activeIndex;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      data-pal-idx={idx}
                      data-active={isActive ? "true" : "false"}
                      className="app-pal-row app-focus"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={(e) => entry.onRun(e.metaKey || e.ctrlKey)}
                    >
                      {entry.kind === "doc" ? (
                        <span className="app-pal-mini-doc" aria-hidden="true">
                          <i data-accent="true" style={{ width: "60%" }} />
                          <i />
                          <i />
                          <i style={{ width: "70%" }} />
                          <i />
                        </span>
                      ) : entry.kind === "action-gold" ? (
                        <span className="app-pal-tile" data-tone="gold" aria-hidden="true">
                          <Icon strokeWidth={1.7} className="h-4 w-4" />
                        </span>
                      ) : entry.kind === "action-heather" ? (
                        <span className="app-pal-tile" data-tone="heather" aria-hidden="true">
                          <Icon strokeWidth={1.7} className="h-4 w-4" />
                        </span>
                      ) : entry.kind === "job" ? (
                        <span className="app-pal-tile" data-tone="mist" aria-hidden="true">
                          <Icon strokeWidth={1.7} className="h-4 w-4" />
                        </span>
                      ) : entry.kind === "action-sage" ? (
                        <span className="app-pal-tile" data-tone="sage" aria-hidden="true">
                          <Icon strokeWidth={1.7} className="h-4 w-4" />
                        </span>
                      ) : (
                        <span className="app-pal-tile" data-tone="neutral" aria-hidden="true">
                          <Icon strokeWidth={1.7} className="h-4 w-4" />
                        </span>
                      )}

                      <div className="min-w-0 flex-1 text-left">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-medium text-[var(--app-ink)]">
                            {entry.title}
                          </span>
                          {entry.badge && (
                            <span className="app-pal-hidden-badge">{entry.badge}</span>
                          )}
                        </div>
                        <div className="truncate text-[12px] text-[var(--app-ink-3)]">
                          {entry.sub}
                        </div>
                      </div>

                      {entry.kbd && (
                        <kbd className="app-pal-kbd" aria-hidden="true">
                          {entry.kbd.map((k, kIdx) => (
                            <b key={kIdx}>{k}</b>
                          ))}
                        </kbd>
                      )}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        {/* Footer Hints */}
        <div className="app-pal-foot">
          <span>
            <b>↑↓</b>move
          </span>
          <span>
            <b>↵</b>open
          </span>
          <span className="hidden sm:inline-flex sm:items-center">
            <b>⌘↵</b>new tab
          </span>
          <span>
            <b>tab</b>filter
          </span>
          <span>
            <b>⌘K</b>close
          </span>
          <span className="ml-auto hidden sm:inline">Hidden pages show here too</span>
        </div>
      </div>
    </div>
  );
}