"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Bookmark,
  Briefcase,
  Check,
  ExternalLink,
  EyeOff,
  FileText,
  Minus,
  RefreshCw,
  Search,
  Target,
  Undo2,
  X,
} from "lucide-react";
import type { Doc, Job, TrackItem } from "@/lib/store";

export interface ClippedDashboardJob extends Job {
  requirements?: string[];
  sourceUrl?: string | null;
  closesInDays?: number | null;
}

interface JobMatchesSectionProps {
  targetRole: string;
  jobs: ClippedDashboardJob[];
  savedJobs: string[];
  tracker: TrackItem[];
  primaryResume: Doc | null;
  onToggleSaveJob: (job: ClippedDashboardJob) => void;
  onOpenClipper: () => void;
  onAskSage?: (prompt: string) => void;
}

interface RequirementCheck {
  label: string;
  met: boolean;
}

interface EvaluatedJob {
  job: ClippedDashboardJob;
  initials: string;
  toneIdx: number;
  isNew: boolean;
  isSaved: boolean;
  appliedDateLabel: string | null;
  closesInDays: number | null;
  checks: RequirementCheck[];
  metCount: number;
  totalCount: number;
  metaLine: string;
}

const SEEN_STORAGE_KEY = "farnavi_job_matches_seen_v1";
const HIDDEN_STORAGE_KEY = "farnavi_job_matches_hidden_v1";

function getInitials(company: string): string {
  const words = (company || "")
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "JB";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

function hashString(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i += 1) {
    h = (h * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}

function buildResumeCorpus(doc: Doc | null): string {
  if (!doc?.content) return "";
  const c = doc.content;
  const parts: string[] = [
    c.role || "",
    c.summary || "",
    ...(Array.isArray(c.skills) ? c.skills : []),
    ...(Array.isArray(c.technicalSkills) ? c.technicalSkills : []),
    ...(Array.isArray(c.areasOfExpertise) ? c.areasOfExpertise : []),
    ...(Array.isArray(c.extras) ? c.extras : []),
  ];
  if (Array.isArray(c.skillCategories)) {
    for (const cat of c.skillCategories) {
      if (cat?.name) parts.push(cat.name);
      if (Array.isArray(cat?.items)) parts.push(...cat.items);
    }
  }
  if (Array.isArray(c.experience)) {
    for (const e of c.experience) {
      parts.push(e.role || "", e.company || "", e.overview || "", e.description || "");
      if (Array.isArray(e.bullets)) parts.push(...e.bullets);
    }
  }
  if (Array.isArray(c.education)) {
    for (const ed of c.education) {
      parts.push(ed.degree || "", ed.field || "", ed.school || "", ed.description || "");
    }
  }
  return parts.join(" ").toLowerCase();
}

function extractRequirements(job: ClippedDashboardJob): string[] {
  const items: string[] = [];
  const pushUnique = (raw: string) => {
    const clean = raw.replace(/\s+/g, " ").trim().replace(/[.;,]+$/, "");
    if (!clean || clean.length < 2) return;
    if (!items.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      items.push(clean);
    }
  };

  if (Array.isArray(job.requirements) && job.requirements.length > 0) {
    for (const r of job.requirements) pushUnique(r);
  }
  if (Array.isArray(job.tags)) {
    for (const tag of job.tags) pushUnique(tag);
  }

  const summary = job.summary || "";
  const keywordRules: { pattern: RegExp; label: string }[] = [
    { pattern: /\bproduct design(er)?\b/i, label: "Product design experience" },
    { pattern: /\bdesign systems?\b/i, label: "Design systems" },
    { pattern: /\bfigma\b/i, label: "Figma proficiency" },
    { pattern: /\bb2b\b/i, label: "B2B SaaS workflows" },
    { pattern: /\bsaas\b/i, label: "SaaS product background" },
    { pattern: /\bend[- ]to[- ]end\b/i, label: "End-to-end delivery" },
    { pattern: /\bresearch\b/i, label: "User research & testing" },
    { pattern: /\bmentor|lead\b/i, label: "Mentorship & team leadership" },
    { pattern: /\bfintech\b/i, label: "Fintech domain experience" },
    { pattern: /\bmobile\b/i, label: "Mobile app UX" },
    { pattern: /\bfrontend|react\b/i, label: "React & modern UI" },
    { pattern: /\btypescript|\bts\b/i, label: "TypeScript" },
    { pattern: /\bsql\b/i, label: "SQL querying" },
    { pattern: /\bpython\b/i, label: "Python analytics" },
    { pattern: /\bdashboards?|analytics\b/i, label: "Analytics & dashboards" },
    { pattern: /\bdemand gen|lifecycle|marketing\b/i, label: "Lifecycle & demand generation" },
    { pattern: /\bcontent|ux writer|flows\b/i, label: "UX writing & content design" },
    { pattern: /\bapi|platform\b/i, label: "API / platform products" },
  ];

  const combined = `${job.title} ${summary}`;
  for (const rule of keywordRules) {
    if (rule.pattern.test(combined)) pushUnique(rule.label);
  }

  if (job.mode) {
    pushUnique(`${job.mode} collaboration`);
  }

  return items.slice(0, 9);
}

function requirementMatchesCorpus(req: string, corpus: string): boolean {
  if (!corpus) return false;
  const low = req.toLowerCase();
  if (corpus.includes(low)) return true;

  const stop = new Set([
    "and",
    "the",
    "for",
    "with",
    "experience",
    "proficiency",
    "background",
    "workflows",
    "collaboration",
    "domain",
    "modern",
    "product",
    "products",
    "team",
    "app",
  ]);
  const tokens = low
    .replace(/[^a-z0-9+#\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !stop.has(w));
  if (tokens.length === 0) return false;

  const aliases: Record<string, string[]> = {
    figma: ["figma", "sketch", "design system", "prototyping"],
    b2b: ["b2b", "saas", "enterprise"],
    saas: ["saas", "web app", "platform", "b2b"],
    design: ["design", "ux", "ui", "product designer"],
    research: ["research", "usability", "interviews", "testing"],
    remote: ["remote", "distributed", "async", "cross-functional"],
    hybrid: ["hybrid", "cross-functional", "collaborated"],
    "on-site": ["cross-functional", "on-site", "team"],
    analytics: ["analytics", "metrics", "data", "kpi", "conversion"],
    leadership: ["led", "lead", "mentored", "managed", "head"],
    mentorship: ["mentored", "coached", "led"],
    mobile: ["mobile", "ios", "android", "responsive"],
    react: ["react", "next.js", "nextjs", "frontend"],
    typescript: ["typescript", "javascript", "tsx"],
    sql: ["sql", "postgres", "database", "query"],
    python: ["python", "pandas", "numpy"],
  };

  let hits = 0;
  for (const t of tokens) {
    const candidates = aliases[t] ? [t, ...aliases[t]] : [t];
    if (candidates.some((c) => corpus.includes(c))) {
      hits += 1;
    }
  }
  return hits >= Math.ceil(tokens.length * 0.5);
}

function parsePostedDays(posted?: string): number {
  if (!posted) return 0;
  const p = posted.toLowerCase();
  if (p.includes("today") || p.includes("just now") || p.includes("h ago")) return 0;
  if (p.includes("yesterday")) return 1;
  const m = p.match(/(\d+)\s*d/);
  if (m) return Number(m[1]);
  return 3;
}

function formatAgeLabel(posted?: string): string {
  if (!posted) return "today";
  const p = posted.trim();
  const low = p.toLowerCase();
  if (low === "today") return "today";
  const m = low.match(/^(\d+)d ago$/);
  if (m) {
    const n = Number(m[1]);
    return n === 1 ? "1 day ago" : `${n} days ago`;
  }
  return p;
}

export function JobMatchesSection({
  targetRole,
  jobs,
  savedJobs,
  tracker,
  primaryResume,
  onToggleSaveJob,
  onOpenClipper,
}: JobMatchesSectionProps) {
  const router = useRouter();
  const rowRefs = useRef<(HTMLDivElement | null)[]>([]);
  const longPressTimerRef = useRef<number | null>(null);
  const swipeStartRef = useRef<{ id: string; x: number; y: number } | null>(null);

  const [seenIds, setSeenIds] = useState<string[]>([]);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [showFilters, setShowFilters] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [updatedMinsAgo, setUpdatedMinsAgo] = useState(0);
  const [peekJobId, setPeekJobId] = useState<string | null>(null);
  const [tailoringId, setTailoringId] = useState<string | null>(null);
  const [swipeState, setSwipeState] = useState<{ id: string; dx: number } | null>(null);
  const [undoHide, setUndoHide] = useState<{ job: ClippedDashboardJob; seconds: number } | null>(null);

  useEffect(() => {
    try {
      const rawSeen = localStorage.getItem(SEEN_STORAGE_KEY);
      if (rawSeen) setSeenIds(JSON.parse(rawSeen));
      const rawHidden = localStorage.getItem(HIDDEN_STORAGE_KEY);
      if (rawHidden) setHiddenIds(JSON.parse(rawHidden));
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => {
      setUpdatedMinsAgo((m) => m + 1);
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (!undoHide) return;
    const interval = window.setInterval(() => {
      setUndoHide((prev) => {
        if (!prev) return null;
        if (prev.seconds <= 1) return null;
        return { ...prev, seconds: prev.seconds - 1 };
      });
    }, 1000);
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        setHiddenIds((prev) => {
          const next = prev.filter((id) => id !== undoHide.job.id);
          try {
            localStorage.setItem(HIDDEN_STORAGE_KEY, JSON.stringify(next));
          } catch {}
          return next;
        });
        setUndoHide(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("keydown", onKey);
    };
  }, [undoHide]);

  useEffect(() => {
    if (!peekJobId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPeekJobId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [peekJobId]);

  const corpus = useMemo(() => buildResumeCorpus(primaryResume), [primaryResume]);

  const evaluated = useMemo<EvaluatedJob[]>(() => {
    if (!primaryResume && jobs.length === 0) return [];
    const seenSet = new Set(seenIds);
    const hiddenSet = new Set(hiddenIds);
    const savedSet = new Set(savedJobs);

    const trackerByKey = new Map<string, TrackItem>();
    for (const item of tracker) {
      trackerByKey.set(`${item.title.toLowerCase()}::${item.company.toLowerCase()}`, item);
    }

    const isJobApplied = (job: ClippedDashboardJob) => {
      const tr = trackerByKey.get(`${job.title.toLowerCase()}::${job.company.toLowerCase()}`);
      return Boolean(
        tr && (tr.status === "applied" || tr.status === "interviewing" || tr.status === "offer")
      );
    };

    const visible = jobs
      .filter((j) => !hiddenSet.has(j.id))
      .sort((a, b) => {
        const aApp = isJobApplied(a) ? 1 : 0;
        const bApp = isJobApplied(b) ? 1 : 0;
        if (aApp !== bApp) return aApp - bApp;
        return parsePostedDays(a.posted) - parsePostedDays(b.posted);
      })
      .slice(0, 4);

    return visible.map((job, idx) => {
      const key = `${job.title.toLowerCase()}::${job.company.toLowerCase()}`;
      const tr = trackerByKey.get(key);
      const isApplied = Boolean(
        tr && (tr.status === "applied" || tr.status === "interviewing" || tr.status === "offer")
      );
      const isSaved = savedSet.has(job.id) || tr?.status === "shortlist";
      const postedDays = parsePostedDays(job.posted);
      const isNew = postedDays <= 2 && !seenSet.has(job.id) && !isApplied;

      const reqs = extractRequirements(job);
      const checks: RequirementCheck[] = reqs.map((label) => ({
        label,
        met: requirementMatchesCorpus(label, corpus),
      }));
      const metCount = checks.filter((c) => c.met).length;

      const metaParts = [
        job.company,
        job.location,
        job.mode,
        job.salary ? job.salary.replace(/\s+/g, " ") : "salary not listed",
        formatAgeLabel(job.posted),
      ].filter(Boolean);

      return {
        job,
        initials: getInitials(job.company),
        toneIdx: idx % 4,
        isNew,
        isSaved,
        appliedDateLabel: isApplied ? tr?.date || "recently" : null,
        closesInDays: typeof job.closesInDays === "number" ? job.closesInDays : null,
        checks,
        metCount,
        totalCount: checks.length,
        metaLine: metaParts.join(" · "),
      };
    });
  }, [jobs, primaryResume, seenIds, hiddenIds, savedJobs, tracker, corpus]);

  const newCount = useMemo(
    () => evaluated.filter((e) => e.isNew).length,
    [evaluated]
  );

  const markSeen = useCallback((jobId: string) => {
    setSeenIds((prev) => {
      if (prev.includes(jobId)) return prev;
      const next = [...prev, jobId];
      try {
        localStorage.setItem(SEEN_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const hideJob = useCallback((job: ClippedDashboardJob) => {
    setHiddenIds((prev) => {
      if (prev.includes(job.id)) return prev;
      const next = [...prev, job.id];
      try {
        localStorage.setItem(HIDDEN_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
    setUndoHide({ job, seconds: 8 });
    setPeekJobId((curr) => (curr === job.id ? null : curr));
  }, []);

  const restoreHidden = useCallback(() => {
    setHiddenIds([]);
    setUndoHide(null);
    try {
      localStorage.removeItem(HIDDEN_STORAGE_KEY);
    } catch {}
  }, []);

  const handleTailor = useCallback(
    (job: ClippedDashboardJob) => {
      markSeen(job.id);
      setTailoringId(job.id);
      window.setTimeout(() => {
        setTailoringId(null);
        router.push(
          primaryResume
            ? `/editor/${primaryResume.id}?tab=tailor`
            : "/checker"
        );
      }, 280);
    },
    [markSeen, primaryResume, router]
  );

  const handleRefresh = useCallback(() => {
    if (refreshing) return;
    setRefreshing(true);
    window.setTimeout(() => {
      setRefreshing(false);
      setUpdatedMinsAgo(0);
    }, 650);
  }, [refreshing]);

  const peekEntry = useMemo(
    () => evaluated.find((e) => e.job.id === peekJobId) || null,
    [evaluated, peekJobId]
  );

  const showEmpty = !primaryResume || evaluated.length === 0;

  return (
    <section
      aria-label="Job matches"
      className="app-sec app-jm-island"
      onKeyDown={(e) => {
        if (
          e.key.toLowerCase() === "r" &&
          !e.metaKey &&
          !e.ctrlKey &&
          !e.altKey &&
          document.activeElement?.tagName !== "INPUT" &&
          document.activeElement?.tagName !== "TEXTAREA"
        ) {
          handleRefresh();
        }
      }}
    >
      <div className="app-jm-head">
        <div className="app-jm-head-left">
          <h2 className="app-sec-title app-serif app-jm-title">Job matches</h2>
          <button
            type="button"
            className="app-jm-sub app-focus"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            title="Show search criteria"
          >
            <span>
              {targetRole} · last 7 days
              {newCount > 0 ? ` · ${newCount} new` : ""}
            </span>
          </button>
        </div>
        <Link href="/jobs" className="app-jm-more app-focus">
          <span>Find jobs</span>
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.7} />
        </Link>
      </div>

      {showFilters && (
        <div className="app-jm-chips" role="region" aria-label="Match search criteria">
          <span className="app-jm-chip" data-tone="sage">
            {targetRole}
          </span>
          <span className="app-jm-chip">Remote or Hybrid</span>
          <span className="app-jm-chip">Last 7 days</span>
          <Link href="/jobs" className="app-jm-chip app-jm-chip-link app-focus">
            + Edit
          </Link>
        </div>
      )}

      {refreshing && (
        <div className="app-jm-ptr" role="status" aria-live="polite">
          <span className="app-jm-spin" aria-hidden="true" />
          <span>Looking for new jobs…</span>
        </div>
      )}

      {showEmpty ? (
        <div className="app-jm-empty">
          <div className="app-jm-empty-ic" aria-hidden="true">
            <Briefcase className="h-5 w-5" strokeWidth={1.7} />
          </div>
          <p className="app-jm-empty-copy">
            No matches yet. Save a job or paste an ad, and Sage shows how well you fit.
          </p>
          <div className="app-jm-empty-acts">
            <button
              type="button"
              className="app-btn-secondary app-jm-btn app-focus"
              onClick={onOpenClipper}
            >
              <FileText className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span>Paste a job ad</span>
            </button>
            <Link href="/jobs" className="app-btn-primary app-jm-btn app-focus">
              <Search className="h-3.5 w-3.5" strokeWidth={1.7} />
              <span>Find jobs</span>
            </Link>
          </div>
          {hiddenIds.length > 0 && (
            <button
              type="button"
              onClick={restoreHidden}
              className="app-jm-restore app-focus"
            >
              Restore {hiddenIds.length} hidden{" "}
              {hiddenIds.length === 1 ? "match" : "matches"}
            </button>
          )}
        </div>
      ) : (
        <div className="app-jm-list" role="list">
          {evaluated.map((entry, idx) => {
            const { job } = entry;
            const isApplied = Boolean(entry.appliedDateLabel);
            const isLowFit =
              entry.totalCount > 0 &&
              entry.metCount / entry.totalCount < 0.5;
            const isTailoring = tailoringId === job.id;
            const dx = swipeState?.id === job.id ? swipeState.dx : 0;

            return (
              <div
                key={job.id}
                role="listitem"
                className="app-jm-swipe-wrap"
                onTouchStart={(e) => {
                  const t = e.touches[0];
                  if (!t) return;
                  swipeStartRef.current = { id: job.id, x: t.clientX, y: t.clientY };
                }}
                onTouchMove={(e) => {
                  const st = swipeStartRef.current;
                  const t = e.touches[0];
                  if (!st || !t || st.id !== job.id) return;
                  const deltaX = t.clientX - st.x;
                  const deltaY = Math.abs(t.clientY - st.y);
                  if (deltaY > Math.abs(deltaX) && Math.abs(deltaX) < 14) return;
                  const clamped = Math.max(-120, Math.min(120, deltaX));
                  setSwipeState({ id: job.id, dx: clamped });
                }}
                onTouchEnd={() => {
                  if (swipeState?.id === job.id) {
                    if (swipeState.dx > 64) {
                      onToggleSaveJob(job);
                    } else if (swipeState.dx < -64) {
                      hideJob(job);
                    }
                  }
                  swipeStartRef.current = null;
                  setSwipeState(null);
                }}
              >
                {dx !== 0 && (
                  <div
                    className="app-jm-swipe-bg"
                    data-dir={dx > 0 ? "right" : "left"}
                    aria-hidden="true"
                  >
                    <span className="app-jm-swipe-lbl">
                      <Bookmark className="h-3.5 w-3.5" strokeWidth={1.7} />
                      Save
                    </span>
                    <span className="app-jm-swipe-lbl">
                      Hide
                      <EyeOff className="h-3.5 w-3.5" strokeWidth={1.7} />
                    </span>
                  </div>
                )}

                <div
                  ref={(el) => {
                    rowRefs.current[idx] = el;
                  }}
                  tabIndex={0}
                  className="app-jm-row app-focus"
                  data-done={isApplied ? "true" : "false"}
                  style={
                    dx !== 0
                      ? { transform: `translateX(${dx}px)` }
                      : undefined
                  }
                  onClick={() => {
                    markSeen(job.id);
                    setPeekJobId(job.id);
                  }}
                  onPointerDown={(e) => {
                    if (e.pointerType === "touch") {
                      longPressTimerRef.current = window.setTimeout(() => {
                        markSeen(job.id);
                        setPeekJobId(job.id);
                      }, 350);
                    }
                  }}
                  onPointerUp={() => {
                    if (longPressTimerRef.current) {
                      window.clearTimeout(longPressTimerRef.current);
                      longPressTimerRef.current = null;
                    }
                  }}
                  onPointerCancel={() => {
                    if (longPressTimerRef.current) {
                      window.clearTimeout(longPressTimerRef.current);
                      longPressTimerRef.current = null;
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown") {
                      e.preventDefault();
                      rowRefs.current[(idx + 1) % evaluated.length]?.focus();
                    } else if (e.key === "ArrowUp") {
                      e.preventDefault();
                      rowRefs.current[
                        (idx - 1 + evaluated.length) % evaluated.length
                      ]?.focus();
                    } else if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      markSeen(job.id);
                      setPeekJobId(job.id);
                    } else if (e.key.toLowerCase() === "s") {
                      e.preventDefault();
                      onToggleSaveJob(job);
                    } else if (e.key.toLowerCase() === "t") {
                      e.preventDefault();
                      handleTailor(job);
                    } else if (e.key.toLowerCase() === "h") {
                      e.preventDefault();
                      hideJob(job);
                    }
                  }}
                >
                  {entry.isNew && (
                    <span
                      className="app-jm-unread"
                      aria-label="New since last visit"
                    />
                  )}

                  <div
                    className="app-jm-logo"
                    data-tone={String(entry.toneIdx)}
                    aria-hidden="true"
                  >
                    {entry.initials}
                  </div>

                  <div className="app-jm-body">
                    <div className="app-jm-role-row">
                      <span className="app-jm-role">{job.title}</span>
                      {entry.appliedDateLabel ? (
                        <span className="app-jm-pill" data-tone="sage">
                          Applied {entry.appliedDateLabel}
                        </span>
                      ) : entry.closesInDays !== null && entry.closesInDays <= 3 ? (
                        <span className="app-jm-pill" data-tone="gold">
                          Closes in {entry.closesInDays}{" "}
                          {entry.closesInDays === 1 ? "day" : "days"}
                        </span>
                      ) : entry.isSaved ? (
                        <span className="app-jm-pill" data-tone="gray">
                          Saved
                        </span>
                      ) : entry.isNew ? (
                        <span className="app-jm-pill" data-tone="sage">
                          New
                        </span>
                      ) : null}
                    </div>
                    <div className="app-jm-meta">{entry.metaLine}</div>
                  </div>

                  <div className="app-jm-right">
                    {isTailoring ? (
                      <div className="app-jm-tailoring">
                        <span className="app-jm-mini-ring" aria-hidden="true" />
                        <span>
                          Tailoring {Math.min(entry.metCount + 1, entry.totalCount)} of{" "}
                          {entry.totalCount}
                        </span>
                      </div>
                    ) : isApplied ? (
                      <span className="app-jm-in-tracker">In Job tracker</span>
                    ) : (
                      <div className="app-jm-fit">
                        <span>
                          Fits <b>{entry.metCount} of {entry.totalCount}</b>
                        </span>
                        <div
                          className="app-jm-segs"
                          data-low={isLowFit ? "true" : "false"}
                          aria-label={`Fits ${entry.metCount} of ${entry.totalCount} requirements`}
                        >
                          {entry.checks.map((_, sIdx) => (
                            <i
                              key={sIdx}
                              data-on={sIdx < entry.metCount ? "true" : "false"}
                            />
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {!isApplied && !isTailoring && (
                    <div
                      className="app-jm-acts"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="app-jm-ib app-focus"
                        data-active={entry.isSaved ? "true" : "false"}
                        aria-label={
                          entry.isSaved
                            ? `Remove ${job.title} from saved`
                            : `Save ${job.title}`
                        }
                        title={entry.isSaved ? "Saved (S)" : "Save (S)"}
                        onClick={() => onToggleSaveJob(job)}
                      >
                        <Bookmark
                          className="h-[15px] w-[15px]"
                          strokeWidth={1.7}
                          fill={entry.isSaved ? "currentColor" : "none"}
                        />
                      </button>
                      <button
                        type="button"
                        className="app-btn-secondary app-jm-act-sm app-focus"
                        onClick={() => handleTailor(job)}
                      >
                        <Target className="h-3.5 w-3.5" strokeWidth={1.7} />
                        <span>Tailor</span>
                      </button>
                      <button
                        type="button"
                        className="app-btn-primary app-jm-act-sm app-focus"
                        onClick={() => {
                          markSeen(job.id);
                          setPeekJobId(job.id);
                        }}
                      >
                        View
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="app-jm-foot">
        <span className="app-jm-credit">
          From public job boards. Board list: StoreSignal, CC BY 4.0.
        </span>
        <div className="app-jm-foot-right">
          <button
            type="button"
            className="app-jm-foot-btn app-focus"
            onClick={onOpenClipper}
          >
            Paste ad
          </button>
          <span aria-hidden="true">·</span>
          <button
            type="button"
            className="app-jm-foot-btn app-focus"
            onClick={handleRefresh}
            aria-label="Refresh job matches"
          >
            <RefreshCw
              className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`}
              strokeWidth={1.7}
            />
            <span>
              {updatedMinsAgo === 0
                ? "Updated just now"
                : `Updated ${updatedMinsAgo} min ago`}
            </span>
          </button>
        </div>
      </div>

      {peekEntry && (
        <div
          className="app-jm-peek-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Job fit details for ${peekEntry.job.title}`}
          onClick={() => setPeekJobId(null)}
        >
          <div
            className="app-jm-peek-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="app-jm-peek-top">
              <div
                className="app-jm-logo"
                data-tone={String(peekEntry.toneIdx)}
                aria-hidden="true"
              >
                {peekEntry.initials}
              </div>
              <div className="app-jm-body">
                <div className="app-jm-role">{peekEntry.job.title}</div>
                <div className="app-jm-meta">
                  {[
                    peekEntry.job.company,
                    peekEntry.job.location,
                    peekEntry.job.salary,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </div>
              </div>
              <button
                type="button"
                className="app-jm-ib app-focus"
                aria-label="Close job preview"
                onClick={() => setPeekJobId(null)}
              >
                <X className="h-4 w-4" strokeWidth={1.7} />
              </button>
            </div>

            <div className="app-jm-peek-fit">
              <span className="app-jm-peek-fit-title">
                You meet {peekEntry.metCount} of {peekEntry.totalCount}
              </span>
              <div
                className="app-jm-segs"
                data-low={
                  peekEntry.totalCount > 0 && peekEntry.metCount / peekEntry.totalCount < 0.5 && peekEntry.metCount <
                  Math.min(5, Math.ceil(peekEntry.totalCount / 2))
                    ? "true"
                    : "false"
                }
              >
                {peekEntry.checks.map((_, sIdx) => (
                  <i
                    key={sIdx}
                    data-on={sIdx < peekEntry.metCount ? "true" : "false"}
                  />
                ))}
              </div>
            </div>

            <div className="app-jm-reqs">
              {peekEntry.checks.map((req, idx) => (
                <div
                  key={idx}
                  className="app-jm-req"
                  data-met={req.met ? "true" : "false"}
                >
                  {req.met ? (
                    <Check className="h-3.5 w-3.5" strokeWidth={2} />
                  ) : (
                    <Minus className="h-3.5 w-3.5" strokeWidth={2} />
                  )}
                  <span>
                    {req.label}
                    {!req.met ? " (not on your resume)" : ""}
                  </span>
                </div>
              ))}
            </div>

            <div className="app-jm-peek-acts">
              <button
                type="button"
                className="app-btn-secondary app-jm-act-sm app-focus"
                onClick={() => onToggleSaveJob(peekEntry.job)}
              >
                <Bookmark
                  className="h-3.5 w-3.5"
                  strokeWidth={1.7}
                  fill={peekEntry.isSaved ? "currentColor" : "none"}
                />
                <span>{peekEntry.isSaved ? "Saved" : "Save"}</span>
              </button>
              <button
                type="button"
                className="app-btn-secondary app-jm-act-sm app-focus"
                onClick={() => {
                  setPeekJobId(null);
                  handleTailor(peekEntry.job);
                }}
              >
                <Target className="h-3.5 w-3.5" strokeWidth={1.7} />
                <span>Tailor</span>
              </button>
              <button
                type="button"
                className="app-jm-ib app-focus"
                aria-label="Hide this job"
                title="Hide (H)"
                onClick={() => hideJob(peekEntry.job)}
              >
                <EyeOff className="h-[15px] w-[15px]" strokeWidth={1.7} />
              </button>
              {peekEntry.job.sourceUrl ? (
                <a
                  href={peekEntry.job.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="app-btn-primary app-jm-act-sm app-focus ml-auto"
                >
                  <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.7} />
                  <span>Open ad</span>
                </a>
              ) : (
                <Link
                  href="/jobs"
                  className="app-btn-primary app-jm-act-sm app-focus ml-auto"
                >
                  <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.7} />
                  <span>Open in Jobs</span>
                </Link>
              )}
            </div>
          </div>
        </div>
      )}

      {undoHide && (
        <div className="app-jm-undo-pill" role="status" aria-live="polite">
          <span
            className="app-jm-undo-ring"
            style={
              {
                "--p": `${Math.round((undoHide.seconds / 8) * 100)}%`,
              } as React.CSSProperties
            }
          >
            {undoHide.seconds}
          </span>
          <span>Hidden. Fewer jobs like this.</span>
          <button
            type="button"
            className="app-jm-undo-btn app-focus"
            onClick={() => {
              setHiddenIds((prev) => {
                const next = prev.filter((id) => id !== undoHide.job.id);
                try {
                  localStorage.setItem(HIDDEN_STORAGE_KEY, JSON.stringify(next));
                } catch {}
                return next;
              });
              setUndoHide(null);
            }}
          >
            <Undo2 className="h-3.5 w-3.5" strokeWidth={1.8} />
            <span>Undo</span>
          </button>
        </div>
      )}
    </section>
  );
}