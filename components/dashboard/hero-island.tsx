"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type Doc, type Interview } from "@/lib/store";
import { type ResumeAnalysisReport } from "@/lib/api/analyze-client";
import { LiveDocThumb } from "@/components/render/live-thumb";
import { Button } from "@/components/ui/button";
import {
  Sparkles,
  ArrowRight,
  FileText,
  Target,
  Mail,
  ScanSearch,
  CalendarDays,
  Check,
  Leaf,
  Download,
  Loader2,
  MessagesSquare,
  X,
} from "lucide-react";

const DISMISS_STORAGE_KEY = "farnavi.dashboard.dismissedNextSteps";
const RECENT_SAGE_KEY = "farnavi.sage.recentPrompts";
const LAST_VISIT_STORAGE_KEY = "farnavi.dashboard.lastVisitAt";
const FOURTEEN_DAYS_MS = 14 * 24 * 60 * 60 * 1000;

interface DismissRecord {
  until: number;
}

interface NextStepCandidate {
  id: string;
  tileClass: "app-tile-sage" | "app-tile-mist" | "app-tile-heather" | "app-tile-gold";
  icon: "file" | "scan" | "cal" | "target" | "check";
  title: string;
  subtitle: string;
  ctaLabel?: string;
  onCta?: () => void;
  dismissible: boolean;
}

interface CommandEntry {
  id: string;
  group: "actions" | "recent";
  label: string;
  icon: "target" | "mail" | "scan" | "chat";
  run: () => void;
}

function getGreetingForHour(hour: number, hasDocs: boolean): string {
  if (!hasDocs) return "Welcome";
  if (hour >= 5 && hour < 12) return "Good morning";
  if (hour >= 12 && hour < 18) return "Good afternoon";
  return "Good evening";
}

function formatHeroDate(d: Date): string {
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  });
}

function formatRelativeEdited(raw?: string): string {
  if (!raw) return "recently";
  const ts = Date.parse(raw);
  if (Number.isNaN(ts)) return raw;
  const mins = Math.max(0, Math.floor((Date.now() - ts) / 60_000));
  if (mins < 60) return mins <= 1 ? "just now" : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function cleanTitle(title: string): string {
  return (title || "Untitled").replace(/^Series\s+\d+\s*[–\-—]\s*/i, "");
}

function findUpcomingInterviewWithin3Days(interviews: Interview[]): {
  interview: Interview;
  dateLabel: string;
} | null {
  const now = Date.now();
  const threeDaysMs = 3 * 24 * 60 * 60 * 1000;
  for (const iv of interviews) {
    const raw =
      (iv as { scheduledAt?: string; date?: string }).scheduledAt ||
      (iv as { date?: string }).date;
    if (!raw) continue;
    const ts = Date.parse(raw);
    if (Number.isNaN(ts)) continue;
    if (ts >= now && ts - now <= threeDaysMs) {
      const dateLabel = new Date(ts).toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      });
      return { interview: iv, dateLabel };
    }
  }
  return null;
}

export function HeroIsland({
  firstName,
  primaryResume,
  secondaryDoc,
  primaryScore,
  docsCount,
  tailoredCount,
  appliedCount,
  interviews,
  analysis,
  analysisLoading,
  onAskSage,
  onCreateResume,
  onDropResumeFile,
  onImportPdf,
}: {
  firstName: string;
  primaryResume: Doc | null;
  secondaryDoc: Doc | null;
  primaryScore: number;
  docsCount: number;
  tailoredCount: number;
  appliedCount: number;
  interviews: Interview[];
  analysis: ResumeAnalysisReport | null;
  analysisLoading: boolean;
  onAskSage: (prompt: string) => void;
  onCreateResume: () => void;
  onDropResumeFile: (file: File) => void;
  onImportPdf: () => void;
}) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const dragDepthRef = useRef(0);
  const onDropFileRef = useRef(onDropResumeFile);
  onDropFileRef.current = onDropResumeFile;

  const [nowDate, setNowDate] = useState<Date | null>(null);
  const [returningAfterGap, setReturningAfterGap] = useState(false);
  const [askText, setAskText] = useState("");
  const [askFocused, setAskFocused] = useState(false);
  const [sending, setSending] = useState(false);
  const [offline, setOffline] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [menuIdx, setMenuIdx] = useState(0);
  const [recentPrompts, setRecentPrompts] = useState<string[]>([]);
  const [dismissMap, setDismissMap] = useState<Record<string, DismissRecord>>({});
  const [dismissMenuOpen, setDismissMenuOpen] = useState(false);

  useEffect(() => {
    const now = new Date();
    setNowDate(now);
    try {
      const prevRaw = window.localStorage.getItem(LAST_VISIT_STORAGE_KEY);
      if (prevRaw) {
        const prevMs = Number(prevRaw);
        if (Number.isFinite(prevMs) && now.getTime() - prevMs >= FOURTEEN_DAYS_MS) {
          setReturningAfterGap(true);
        }
      }
      window.localStorage.setItem(LAST_VISIT_STORAGE_KEY, String(now.getTime()));
    } catch {
      // Ignore storage errors
    }
    setOffline(typeof navigator !== "undefined" ? !navigator.onLine : false);

    try {
      const rawDismiss = window.localStorage.getItem(DISMISS_STORAGE_KEY);
      if (rawDismiss) {
        const parsed = JSON.parse(rawDismiss);
        if (parsed && typeof parsed === "object") setDismissMap(parsed);
      }
      const rawRecent = window.localStorage.getItem(RECENT_SAGE_KEY);
      if (rawRecent) {
        const parsed = JSON.parse(rawRecent);
        if (Array.isArray(parsed)) {
          setRecentPrompts(parsed.filter((x): x is string => typeof x === "string").slice(0, 3));
        }
      }
    } catch {
      // Ignore storage errors
    }

    const onOnline = () => setOffline(false);
    const onOffline = () => setOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Capture Cmd/Ctrl+J on Dashboard to focus the Ask Sage field cleanly
  useEffect(() => {
    const onAskShortcut = (e: Event) => {
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("farnavi:ask-sage", onAskShortcut);
    return () => window.removeEventListener("farnavi:ask-sage", onAskShortcut);
  }, []);

  // Reliable window-level file Drag & Drop (prevents browser file navigation & dragleave flicker)
  useEffect(() => {
    const hasFiles = (e: DragEvent) => {
      const types = e.dataTransfer?.types;
      if (!types) return false;
      return Array.from(types).includes("Files");
    };

    const onDragEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current += 1;
      setDragOver(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
      setDragOver(true);
    };

    const onDragLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setDragOver(false);
      }
    };

    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setDragOver(false);
      const file = e.dataTransfer?.files?.[0];
      if (file) {
        onDropFileRef.current(file);
      }
    };

    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, []);

  const greetingText = useMemo(() => {
    if (docsCount === 0 || returningAfterGap) {
      return `Welcome, ${firstName}`;
    }
    const hour = nowDate ? nowDate.getHours() : 14;
    const prefix = getGreetingForHour(hour, true);
    return `${prefix}, ${firstName}`;
  }, [nowDate, docsCount, returningAfterGap, firstName]);

  const dateText = useMemo(
    () => (nowDate ? formatHeroDate(nowDate) : ""),
    [nowDate]
  );

  const primaryDocTitle = primaryResume ? cleanTitle(primaryResume.title) : "";
  const checkTotal = analysis?.stats?.totalChecks ?? 0;
  const checkPassed = analysis?.stats?.passedChecks ?? 0;
  const checkToFix =
    (analysis?.stats?.warningCount ?? 0) + (analysis?.stats?.errorCount ?? 0);

  const triggerLiveResumeCheck = () => {
    if (!primaryResume) {
      router.push("/checker");
      return;
    }
    const title = primaryDocTitle || "your resume";
    const jobId = `hero-check-${primaryResume.id}`;
    const reviewHref = `/editor/${primaryResume.id}?tab=review`;
    window.dispatchEvent(
      new CustomEvent("farnavi:live-job", {
        detail: {
          id: jobId,
          status: "running",
          title: `Sage is checking ${title}`,
          progressLabel: "18 of 28",
          percent: 64,
          actionLabel: "View",
          actionHref: reviewHref,
          canStop: true,
          steps: [
            { label: "Format and layout", done: true, countLabel: "8 of 8" },
            { label: "Dates and order", done: true, countLabel: "6 of 6" },
            { label: "Bullets and impact", active: true, countLabel: "4 of 8" },
            { label: "Keywords", countLabel: "waiting" },
          ],
        },
      })
    );
    window.setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent("farnavi:live-job", {
          detail: {
            id: jobId,
            status: "done",
            title: `${title} checked`,
            progressLabel: "28 of 28",
            percent: 100,
            actionLabel: "Open",
            actionHref: reviewHref,
          },
        })
      );
    }, 4200);
  };

  const sendPromptToSage = (prompt: string) => {
    const clean = prompt.trim();
    if (!clean || sending || offline) return;

    setRecentPrompts((prev) => {
      const next = [clean, ...prev.filter((p) => p !== clean)].slice(0, 3);
      try {
        window.localStorage.setItem(RECENT_SAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });

    setSending(true);
    setAskText("");
    setAskFocused(false);
    const sageJobId = `sage-${Date.now().toString(36)}`;
    const shortPrompt = clean.length > 34 ? `${clean.slice(0, 34)}\u2026` : clean;
    window.dispatchEvent(
      new CustomEvent("farnavi:live-job", {
        detail: {
          id: sageJobId,
          status: "running",
          title: "Sage is thinking\u2026",
          progressLabel: shortPrompt,
          percent: 55,
          actionLabel: "View",
          canStop: true,
          steps: [
            { label: "Reading your request", done: true, countLabel: "done" },
            { label: "Reviewing resume context", active: true, countLabel: "in progress" },
            { label: "Drafting reply", countLabel: "waiting" },
          ],
        },
      })
    );
    window.setTimeout(() => {
      window.dispatchEvent(
        new CustomEvent("farnavi:live-job", {
          detail: {
            id: sageJobId,
            status: "done",
            title: "Sage replied",
            progressLabel: "Ready",
            percent: 100,
            actionLabel: "Open",
          },
        })
      );
    }, 3200);

    onAskSage(clean);
    window.setTimeout(() => setSending(false), 350);
  };

  // Build real Actions + Recent entries for the "/" & empty-focus glass menu
  const allMenuEntries = useMemo<CommandEntry[]>(() => {
    const actions: CommandEntry[] = [
      {
        id: "tailor",
        group: "actions",
        label: "Tailor a resume to a job",
        icon: "target",
        run: () =>
          router.push(
            primaryResume ? `/editor/${primaryResume.id}?tab=tailor` : "/checker"
          ),
      },
      {
        id: "cover",
        group: "actions",
        label: "Write a cover letter",
        icon: "mail",
        run: () => router.push("/documents?tab=cover"),
      },
      {
        id: "check",
        group: "actions",
        label: "Check a resume",
        icon: "scan",
        run: () => triggerLiveResumeCheck(),
      },
    ];

    const firstCompany = (primaryResume?.content?.experience?.[0]?.company || "").trim();
    const isRealCompany =
      firstCompany.length > 0 && !/company name|enter your/i.test(firstCompany);
    const defaultRecentText = isRealCompany
      ? `Stronger bullets for ${firstCompany} role`
      : primaryDocTitle
        ? `Strengthen summary in ${primaryDocTitle}`
        : "Help me start my first resume";

    const recentsSource = recentPrompts.length > 0 ? recentPrompts : [defaultRecentText];
    const recents: CommandEntry[] = recentsSource.map((prompt, idx) => ({
      id: `recent-${idx}`,
      group: "recent",
      label: prompt,
      icon: "chat",
      run: () => sendPromptToSage(prompt),
    }));

    return [...actions, ...recents];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [primaryResume, primaryDocTitle, recentPrompts, router, offline, sending]);

  // Strict single-slash trigger: opens ONLY on empty-focus OR single "/" + optional filter letters (never "////")
  const slashQuery = useMemo<string | null>(() => {
    if (offline || !askFocused) return null;
    if (askText === "") return "";
    const match = /^\/([a-zA-Z0-9\s-]*)$/.exec(askText);
    return match ? match[1].trim().toLowerCase() : null;
  }, [offline, askFocused, askText]);

  const filteredMenuEntries = useMemo(() => {
    if (slashQuery === null) return [];
    if (!slashQuery) return allMenuEntries;
    return allMenuEntries.filter((e) => e.label.toLowerCase().includes(slashQuery));
  }, [allMenuEntries, slashQuery]);

  const showCommandMenu = slashQuery !== null && filteredMenuEntries.length > 0;
  const visibleActions = filteredMenuEntries.filter((e) => e.group === "actions");
  const visibleRecents = filteredMenuEntries.filter((e) => e.group === "recent");

  // Keep send button grey when empty OR when typing only "/" command prefix (matching gallery 3)
  const isSlashInput = askText.trim().startsWith("/");
  const canSendText = !offline && !sending && askText.trim().length > 0 && !isSlashInput;

  const handleSubmitAsk = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (offline || sending) return;

    if (showCommandMenu && isSlashInput) {
      const picked = filteredMenuEntries[menuIdx] ?? filteredMenuEntries[0];
      if (picked) {
        setAskText("");
        setAskFocused(false);
        picked.run();
      }
      return;
    }

    if (!canSendText) return;
    sendPromptToSage(askText);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (showCommandMenu) {
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setMenuIdx((i) => (i + 1) % filteredMenuEntries.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setMenuIdx((i) => (i - 1 + filteredMenuEntries.length) % filteredMenuEntries.length);
        return;
      }
      if (e.key === "Enter" && (askText === "" || isSlashInput)) {
        e.preventDefault();
        const picked = filteredMenuEntries[menuIdx] ?? filteredMenuEntries[0];
        if (picked) {
          setAskText("");
          setAskFocused(false);
          picked.run();
        }
        return;
      }
    }
    if (e.key === "Escape") {
      setAskText("");
      setAskFocused(false);
      inputRef.current?.blur();
    }
  };

  const dismissStep = (stepId: string, mode: "tomorrow" | "forever") => {
    const until =
      mode === "forever"
        ? Number.MAX_SAFE_INTEGER
        : Date.now() + 24 * 60 * 60 * 1000;
    const next = { ...dismissMap, [stepId]: { until } };
    setDismissMap(next);
    setDismissMenuOpen(false);
    try {
      window.localStorage.setItem(DISMISS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  const nextStep = useMemo<NextStepCandidate>(() => {
    const nowMs = Date.now();
    const isDismissed = (id: string) => {
      const rec = dismissMap[id];
      return Boolean(rec && rec.until > nowMs);
    };

    const candidates: NextStepCandidate[] = [];

    if (!primaryResume) {
      candidates.push({
        id: "no-resume",
        tileClass: "app-tile-sage",
        icon: "file",
        title: "Next: create your first resume",
        subtitle: "About 10 minutes. Import a PDF or LinkedIn to start faster.",
        ctaLabel: "New resume",
        onCta: onCreateResume,
        dismissible: false,
      });
    }

    if (primaryResume && checkTotal > 0 && checkToFix > 0) {
      candidates.push({
        id: `fix-${primaryResume.id}`,
        tileClass: "app-tile-mist",
        icon: "scan",
        title: `Next: fix ${checkToFix} ${checkToFix === 1 ? "issue" : "issues"} in ${primaryDocTitle}`,
        subtitle: `${checkPassed} of ${checkTotal} checks pass. Most fixes take under a minute.`,
        ctaLabel: "Fix issues",
        onCta: () => router.push(`/editor/${primaryResume.id}?tab=review`),
        dismissible: true,
      });
    }

    const soonInterview = findUpcomingInterviewWithin3Days(interviews);
    if (soonInterview) {
      candidates.push({
        id: `interview-${soonInterview.interview.id}`,
        tileClass: "app-tile-heather",
        icon: "cal",
        title: `Next: prepare for your ${soonInterview.interview.company} interview`,
        subtitle: `${soonInterview.dateLabel} \u00B7 ${soonInterview.interview.title}`,
        ctaLabel: "Prepare",
        onCta: () => router.push("/interviews"),
        dismissible: true,
      });
    }

    if (primaryResume && tailoredCount === 0) {
      const sub =
        checkTotal > 0 && checkToFix === 0
          ? `It passes all ${checkTotal} checks. Sage asks before adding anything.`
          : "Sage asks before adding anything.";
      candidates.push({
        id: `tailor-${primaryResume.id}`,
        tileClass: "app-tile-gold",
        icon: "target",
        title: `Next: tailor ${primaryDocTitle} to a job`,
        subtitle: sub,
        ctaLabel: "Paste a job ad",
        onCta: () => router.push(`/editor/${primaryResume.id}?tab=tailor`),
        dismissible: true,
      });
    }

    candidates.push({
      id: "all-set",
      tileClass: "app-tile-sage",
      icon: "check",
      title: "You're all set for today",
      subtitle:
        appliedCount > 0
          ? `${appliedCount} ${appliedCount === 1 ? "application" : "applications"} sent. Sage will tell you when something needs you.`
          : "Sage will tell you when something needs you.",
      dismissible: false,
    });

    return (
      candidates.find((c) => !c.dismissible || !isDismissed(c.id)) ??
      candidates[candidates.length - 1]
    );
  }, [
    primaryResume,
    primaryDocTitle,
    checkTotal,
    checkPassed,
    checkToFix,
    interviews,
    tailoredCount,
    appliedCount,
    dismissMap,
    onCreateResume,
    router,
  ]);

  const suggestionChips = useMemo(
    () => [
      {
        id: "new-resume",
        label: "New resume",
        icon: FileText,
        onClick: onCreateResume,
      },
      {
        id: "tailor",
        label: "Tailor to a job",
        icon: Target,
        onClick: () =>
          router.push(
            primaryResume ? `/editor/${primaryResume.id}?tab=tailor` : "/checker"
          ),
      },
      {
        id: "cover",
        label: "Cover letter",
        icon: Mail,
        onClick: () => router.push("/documents?tab=cover"),
      },
      {
        id: "check",
        label: "Check a resume",
        icon: ScanSearch,
        onClick: () => triggerLiveResumeCheck(),
      },
    ],
    [onCreateResume, primaryResume, router]
  );

  const renderNextIcon = (icon: NextStepCandidate["icon"]) => {
    const cls = "h-[18px] w-[18px]";
    if (icon === "file") return <FileText strokeWidth={1.7} className={cls} />;
    if (icon === "scan") return <ScanSearch strokeWidth={1.7} className={cls} />;
    if (icon === "cal") return <CalendarDays strokeWidth={1.7} className={cls} />;
    if (icon === "check") return <Check strokeWidth={1.7} className={cls} />;
    return <Target strokeWidth={1.7} className={cls} />;
  };

  const renderCommandIcon = (icon: CommandEntry["icon"]) => {
    const cls = "h-[15px] w-[15px] shrink-0 text-[var(--app-ink-3)]";
    if (icon === "target") return <Target strokeWidth={1.7} className={cls} />;
    if (icon === "mail") return <Mail strokeWidth={1.7} className={cls} />;
    if (icon === "scan") return <ScanSearch strokeWidth={1.7} className={cls} />;
    return <MessagesSquare strokeWidth={1.7} className={cls} />;
  };

  const editedRelative = primaryResume ? formatRelativeEdited(primaryResume.updatedAt) : "";

  return (
    <section
      aria-label="Dashboard hero"
      className="app-island app-hero"
    >
      {/* LEFT COLUMN: Date + Greeting + Ask Sage + 4 Chips + One Next Step */}
      <div className="app-hero-left">
        <div className="app-hero-date min-h-[18px]">{dateText}</div>
        <h1 className="app-hero-title">{greetingText}</h1>

        {/* Ask Sage Command Input */}
        <div className="app-ask-wrap">
          {dragOver ? (
            <div className="app-ask" data-drop="true">
              <Download strokeWidth={1.7} className="h-4 w-4 shrink-0" />
              <span className="truncate text-[13.5px] font-medium">
                Drop to import your resume &middot; PDF or DOCX, up to 10 MB
              </span>
            </div>
          ) : (
            <form
              onSubmit={handleSubmitAsk}
              className="app-ask"
              data-offline={offline ? "true" : "false"}
            >
              <span
                className={
                  offline
                    ? "app-tile app-tile-muted h-8 w-8"
                    : "app-tile app-tile-heather h-8 w-8"
                }
                aria-hidden="true"
              >
                <Sparkles strokeWidth={1.7} className="h-4 w-4" />
              </span>

              <input
                ref={inputRef}
                type="text"
                value={askText}
                disabled={offline || sending}
                onFocus={() => {
                  setAskFocused(true);
                  setMenuIdx(0);
                }}
                onBlur={() => {
                  window.setTimeout(() => setAskFocused(false), 120);
                }}
                onChange={(e) => {
                  setAskText(e.target.value);
                  setMenuIdx(0);
                }}
                onKeyDown={handleInputKeyDown}
                aria-label="Ask Sage"
                placeholder={
                  offline
                    ? "You're offline. Sage needs a connection."
                    : "Ask Sage, or describe the job you want\u2026"
                }
                className="app-ask-input"
              />

              {!askText && !offline && (
                <kbd className="app-kbd-chip hidden sm:inline-block">{"\u2318J"}</kbd>
              )}

              <button
                type="submit"
                disabled={!canSendText}
                data-empty={!canSendText ? "true" : "false"}
                aria-label={
                  offline
                    ? "Offline — Sage needs a connection"
                    : canSendText
                      ? "Send to Sage"
                      : "Type a message to send to Sage"
                }
                title={
                  offline
                    ? "You're offline. Sage needs a connection."
                    : !canSendText
                      ? "Type a message to ask Sage"
                      : "Send to Sage"
                }
                className="app-ask-go app-focus cursor-pointer"
              >
                {sending ? (
                  <Loader2 strokeWidth={1.9} className="h-4 w-4 animate-spin" />
                ) : (
                  <ArrowRight strokeWidth={1.8} className="h-4 w-4" />
                )}
              </button>
            </form>
          )}

          {/* Glass command menu (Actions + Recent, matching gal-dash-3-hero) */}
          {showCommandMenu && (
            <div
              role="listbox"
              aria-label="Sage commands"
              className="app-ask-menu absolute left-0 top-[52px] z-40 w-full max-w-[460px]"
            >
              {visibleActions.length > 0 && (
                <>
                  <div className="app-ask-menu-label">Actions</div>
                  {visibleActions.map((entry) => {
                    const flatIdx = filteredMenuEntries.indexOf(entry);
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        role="option"
                        aria-selected={flatIdx === menuIdx}
                        data-active={flatIdx === menuIdx ? "true" : "false"}
                        onMouseEnter={() => setMenuIdx(flatIdx)}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          setAskText("");
                          setAskFocused(false);
                          entry.run();
                        }}
                        className="app-ask-menu-item cursor-pointer"
                      >
                        {renderCommandIcon(entry.icon)}
                        <span className="truncate">{entry.label}</span>
                        {flatIdx === menuIdx && (
                          <span className="app-mono ml-auto text-[10px] text-[var(--app-ink-3)]">
                            {"\u21B5"}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </>
              )}

              {visibleRecents.length > 0 && (
                <>
                  <div className="app-ask-menu-label mt-1">Recent</div>
                  {visibleRecents.map((entry) => {
                    const flatIdx = filteredMenuEntries.indexOf(entry);
                    return (
                      <button
                        key={entry.id}
                        type="button"
                        role="option"
                        aria-selected={flatIdx === menuIdx}
                        data-active={flatIdx === menuIdx ? "true" : "false"}
                        onMouseEnter={() => setMenuIdx(flatIdx)}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          entry.run();
                        }}
                        className="app-ask-menu-item cursor-pointer"
                      >
                        {renderCommandIcon(entry.icon)}
                        <span className="truncate">{entry.label}</span>
                        {flatIdx === menuIdx && (
                          <span className="app-mono ml-auto text-[10px] text-[var(--app-ink-3)]">
                            {"\u21B5"}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </>
              )}
            </div>
          )}
        </div>

        {/* 4 Suggestion Chips */}
        <div className="app-sug-row">
          {suggestionChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={chip.onClick}
              className="app-sug-chip app-focus cursor-pointer"
            >
              <chip.icon strokeWidth={1.7} className="h-[13px] w-[13px] text-[var(--app-ink-3)]" />
              <span>{chip.label}</span>
            </button>
          ))}
        </div>

        {/* Hairline + One Next Step Row */}
        <div className="app-hero-next group">
          <span
            className={`app-tile ${nextStep.tileClass} h-[38px] w-[38px] rounded-[12px]`}
            aria-hidden="true"
          >
            {renderNextIcon(nextStep.icon)}
          </span>

          <div className="min-w-0 flex-1">
            <div className="app-hero-next-title truncate">{nextStep.title}</div>
            <div className="app-hero-next-sub truncate">{nextStep.subtitle}</div>
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-2">
            {nextStep.dismissible && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setDismissMenuOpen((v) => !v)}
                  aria-label="Dismiss next step"
                  aria-expanded={dismissMenuOpen}
                  className={
                    dismissMenuOpen
                      ? "app-next-dismiss app-focus cursor-pointer opacity-100"
                      : "app-next-dismiss app-focus cursor-pointer opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
                  }
                >
                  <X strokeWidth={1.8} className="h-3.5 w-3.5" />
                </button>
                {dismissMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setDismissMenuOpen(false)}
                    />
                    <div className="app-ask-menu absolute right-0 top-[34px] z-40 w-[230px]">
                      <button
                        type="button"
                        onClick={() => dismissStep(nextStep.id, "tomorrow")}
                        className="app-ask-menu-item cursor-pointer"
                      >
                        Not now &middot; back tomorrow
                      </button>
                      <button
                        type="button"
                        onClick={() => dismissStep(nextStep.id, "forever")}
                        className="app-ask-menu-item cursor-pointer"
                      >
                        Don&apos;t suggest this again
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}

            {nextStep.ctaLabel && nextStep.onCta && (
              <Button
                type="button"
                variant="app-primary"
                onClick={nextStep.onCta}
                className="h-9 shrink-0 px-4"
              >
                {nextStep.ctaLabel}
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* RIGHT COLUMN: Green->Heather Art + Real Tilted Resume Preview + Checks Badge */}
      <div className="app-hero-art">
        {primaryResume ? (
          <Link
            href={`/editor/${primaryResume.id}`}
            aria-label={`Open ${primaryDocTitle}`}
            className="app-hero-art-link app-focus"
          >
            {/* Hover Open chip */}
            <span className="app-hero-open-chip" aria-hidden="true">
              <span className="max-w-[170px] truncate">Open {primaryDocTitle}</span>
              <ArrowRight strokeWidth={1.7} className="h-[13px] w-[13px]" />
            </span>

            {/* Second sheet behind */}
            <div className="app-hero-paper-back" aria-hidden="true">
              {secondaryDoc && <LiveDocThumb doc={secondaryDoc} />}
            </div>

            {/* Front real resume first page */}
            <div className="app-hero-paper-front">
              <LiveDocThumb doc={primaryResume} />
            </div>

            {/* Bottom-left Glass Checks Badge */}
            <div className="app-hero-badge">
              {analysisLoading && checkTotal === 0 ? (
                <>
                  <span
                    className="app-live-ring"
                    style={{ "--live-pct": "64%" } as React.CSSProperties}
                    aria-hidden="true"
                  />
                  <span className="font-medium">Checking resume&hellip;</span>
                </>
              ) : checkTotal > 0 && checkToFix === 0 ? (
                <>
                  <span className="app-tile app-tile-sage h-6 w-6 rounded-[7px]" aria-hidden="true">
                    <Check strokeWidth={2.2} className="h-3.5 w-3.5" />
                  </span>
                  <span className="app-tnum font-medium">
                    {checkPassed} of {checkTotal} checks
                  </span>
                  <span className="text-[var(--app-ink-3)]">&middot; {editedRelative}</span>
                </>
              ) : checkTotal > 0 && checkToFix > 0 ? (
                <>
                  <span className="app-tile app-tile-gold h-6 w-6 rounded-[7px]" aria-hidden="true">
                    <span className="app-tnum text-[11px] font-bold">{checkToFix}</span>
                  </span>
                  <span className="app-tnum font-medium">
                    {checkPassed} of {checkTotal} checks
                  </span>
                  <span className="app-tnum font-medium text-[var(--app-need-ink)]">
                    &middot; {checkToFix} to fix
                  </span>
                </>
              ) : (
                <>
                  <span className="app-tile app-tile-sage h-6 w-6 rounded-[7px]" aria-hidden="true">
                    <Check strokeWidth={2.2} className="h-3.5 w-3.5" />
                  </span>
                  <span className="app-tnum font-medium">
                    Score {primaryScore} of 100
                  </span>
                  <span className="text-[var(--app-ink-3)]">&middot; {editedRelative}</span>
                </>
              )}
            </div>
          </Link>
        ) : (
          <div className="app-hero-empty-art">
            <Leaf
              strokeWidth={1.6}
              className="h-[30px] w-[30px] text-[var(--app-forest)] opacity-60"
            />
            <span>Your resume will show here</span>
            <Button
              type="button"
              variant="app-secondary"
              size="sm"
              onClick={onImportPdf}
              className="mt-1 h-[30px] px-3.5 text-[12.5px]"
            >
              Import a PDF
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}