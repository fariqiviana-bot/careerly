"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { type Doc, type Interview, type TrackItem } from "@/lib/store";
import { type ResumeAnalysisReport } from "@/lib/api/analyze-client";

import {
  ArrowRight,
  Check,
  ChevronDown,
  EyeOff,
  RotateCcw,
  Target,
  ExternalLink,
} from "lucide-react";

type ProgressTab = "resume" | "jobs" | "interviews";
type RangeKey = "this-week" | "last-week" | "last-30";

const TAB_STORAGE_KEY = "farnavi.dashboard.progressTab";
const RANGE_STORAGE_KEY = "farnavi.dashboard.progressRange";
const GOAL_STORAGE_KEY = "farnavi.dashboard.weeklyAppGoal";
const HIDDEN_STORAGE_KEY = "farnavi.dashboard.hiddenProgressCells";

const TABS: { id: ProgressTab; label: string }[] = [
  { id: "resume", label: "Resume" },
  { id: "jobs", label: "Job search" },
  { id: "interviews", label: "Interviews" },
];

interface RangeWindow {
  key: RangeKey;
  title: string;
  inlinePrefix: string;
  shortRange: string;
  rangeLabel: string;
  startMs: number;
  endMs: number;
}

interface KpiCellModel {
  id: string;
  label: string;
  info: string;
  value: number;
  totalSuffix?: string;
  complete?: boolean;
  progressPct?: number | null;
  subText?: string;
  inlineActionLabel?: string;
  onInlineAction?: () => void;
  destLabel: string;
  onOpen: () => void;
  loading?: boolean;
  supportsGoal?: boolean;
}

function cleanDocTitle(title: string): string {
  return (title || "Untitled").replace(/^Series\s+\d+\s*[–\-—]\s*/i, "");
}

function startOfMonday(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay(); // 0=Sun..6=Sat
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function formatDayMonth(d: Date, includeWeekday = false): string {
  if (includeWeekday) {
    const wd = d.toLocaleDateString("en-US", { weekday: "short" });
    return `${wd} ${d.getDate()}`;
  }
  const mon = d.toLocaleDateString("en-US", { month: "short" });
  return `${mon} ${d.getDate()}`;
}

function formatSpan(start: Date, end: Date, includeWeekdays: boolean): string {
  const sMon = start.toLocaleDateString("en-US", { month: "short" });
  const eMon = end.toLocaleDateString("en-US", { month: "short" });
  if (includeWeekdays) {
    const sWd = start.toLocaleDateString("en-US", { weekday: "short" });
    const eWd = end.toLocaleDateString("en-US", { weekday: "short" });
    if (sMon === eMon) {
      return `${sWd} ${start.getDate()} \u2013 ${eWd} ${end.getDate()} ${eMon}`;
    }
    return `${sWd} ${start.getDate()} ${sMon} \u2013 ${eWd} ${end.getDate()} ${eMon}`;
  }
  if (sMon === eMon) {
    return `${sMon} ${start.getDate()} \u2013 ${end.getDate()}`;
  }
  return `${sMon} ${start.getDate()} \u2013 ${eMon} ${end.getDate()}`;
}

function buildRangeWindows(now: Date): Record<RangeKey, RangeWindow> {
  const thisMon = startOfMonday(now);
  const thisSun = new Date(thisMon);
  thisSun.setDate(thisMon.getDate() + 6);
  thisSun.setHours(23, 59, 59, 999);

  const lastMon = new Date(thisMon);
  lastMon.setDate(thisMon.getDate() - 7);
  const lastSun = new Date(lastMon);
  lastSun.setDate(lastMon.getDate() + 6);
  lastSun.setHours(23, 59, 59, 999);

  const thirtyStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
  thirtyStart.setHours(0, 0, 0, 0);
  const thirtyEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  thirtyEnd.setHours(23, 59, 59, 999);

  return {
    "this-week": {
      key: "this-week",
      title: "This week",
      inlinePrefix: "this week",
      shortRange: formatSpan(thisMon, thisSun, false),
      rangeLabel: formatSpan(thisMon, thisSun, true),
      startMs: thisMon.getTime(),
      endMs: thisSun.getTime(),
    },
    "last-week": {
      key: "last-week",
      title: "Last week",
      inlinePrefix: "last week",
      shortRange: formatSpan(lastMon, lastSun, false),
      rangeLabel: formatSpan(lastMon, lastSun, true),
      startMs: lastMon.getTime(),
      endMs: lastSun.getTime(),
    },
    "last-30": {
      key: "last-30",
      title: "Last 30 days",
      inlinePrefix: "last 30 days",
      shortRange: formatSpan(thirtyStart, thirtyEnd, false),
      rangeLabel: `${formatDayMonth(thirtyStart)} \u2013 ${formatDayMonth(thirtyEnd)}`,
      startMs: thirtyStart.getTime(),
      endMs: thirtyEnd.getTime(),
    },
  };
}

function isInWindow(rawDate: string | undefined, win: RangeWindow): boolean {
  if (!rawDate) return false;
  const ts = Date.parse(rawDate);
  if (Number.isNaN(ts)) return false;
  return ts >= win.startMs && ts <= win.endMs;
}


function RollingNumber({ value }: { value: number }) {
  const prevRef = useRef<number>(value);
  const [anim, setAnim] = useState<{ from: number; to: number; dir: "up" | "down"; seq: number } | null>(null);

  useEffect(() => {
    if (prevRef.current === value) return;
    const prev = prevRef.current;
    prevRef.current = value;
    setAnim((cur) => ({
      from: prev,
      to: value,
      dir: value > prev ? "up" : "down",
      seq: (cur?.seq ?? 0) + 1,
    }));
    const timer = setTimeout(() => setAnim(null), 280);
    return () => clearTimeout(timer);
  }, [value]);

  if (!anim) {
    return <span className="app-kpi-num-wrap"><span>{value}</span></span>;
  }

  return (
    <span key={anim.seq} className="app-kpi-num-wrap" data-roll={anim.dir}>
      <span className="app-kpi-num-out" aria-hidden="true">{anim.from}</span>
      <span className="app-kpi-num-in">{anim.to}</span>
    </span>
  );
}

export function ProgressSection({
  resumes,
  tailoredDocs,
  coverDocs,
  primaryResume,
  primaryAnalysis,
  analysisLoading,
  tracker,
  interviews,
  onCreateResume,
  onAskSage,
  userKey = "guest",
  embedded = false,
}: {
  resumes: Doc[];
  tailoredDocs: Doc[];
  coverDocs: Doc[];
  primaryResume: Doc | null;
  primaryAnalysis: ResumeAnalysisReport | null;
  analysisLoading: boolean;
  tracker: TrackItem[];
  interviews: Interview[];
  onCreateResume: () => void;
  onAskSage: (prompt: string) => void;
  userKey?: string;
  embedded?: boolean;
}) {
  const router = useRouter();

  const [tab, setTab] = useState<ProgressTab>("resume");
  const [rangeKey, setRangeKey] = useState<RangeKey>("this-week");
  const [rangeOpen, setRangeOpen] = useState(false);
  const [weeklyGoal, setWeeklyGoal] = useState<number | null>(5);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [nowDate, setNowDate] = useState<Date | null>(null);
  const [ctxState, setCtxState] = useState<{
    cell: KpiCellModel;
    x: number;
    y: number;
  } | null>(null);
  const [goalPickerOpen, setGoalPickerOpen] = useState(false);
  const [activeTipId, setActiveTipId] = useState<string | null>(null);
  const tipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleTip = useCallback((id: string) => {
    if (tipTimerRef.current) clearTimeout(tipTimerRef.current);
    tipTimerRef.current = setTimeout(() => {
      setActiveTipId(id);
    }, 500);
  }, []);

  const clearTip = useCallback(() => {
    if (tipTimerRef.current) {
      clearTimeout(tipTimerRef.current);
      tipTimerRef.current = null;
    }
    setActiveTipId(null);
  }, []);

  useEffect(() => {
    return () => {
      if (tipTimerRef.current) clearTimeout(tipTimerRef.current);
    };
  }, []);

  // Sliding thumb measurement for segmented tabs
  const tabListRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Record<ProgressTab, HTMLButtonElement | null>>({
    resume: null,
    jobs: null,
    interviews: null,
  });
  const [thumbStyle, setThumbStyle] = useState<{ left: number; width: number } | null>(null);
  const swipeStartRef = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    setNowDate(new Date());
    try {
      const savedTab = window.localStorage.getItem(`${TAB_STORAGE_KEY}.${userKey}`);
      if (savedTab === "resume" || savedTab === "jobs" || savedTab === "interviews") {
        setTab(savedTab);
      } else {
        setTab("resume");
      }
      const savedRange = window.localStorage.getItem(RANGE_STORAGE_KEY);
      if (savedRange === "this-week" || savedRange === "last-week" || savedRange === "last-30") {
        setRangeKey(savedRange);
      }
      const savedGoal = window.localStorage.getItem(GOAL_STORAGE_KEY);
      if (savedGoal === "none") {
        setWeeklyGoal(null);
      } else if (savedGoal) {
        const n = Number(savedGoal);
        if (Number.isFinite(n) && n > 0) setWeeklyGoal(n);
      }
      const savedHidden = window.localStorage.getItem(HIDDEN_STORAGE_KEY);
      if (savedHidden) {
        const parsed = JSON.parse(savedHidden);
        if (Array.isArray(parsed)) {
          setHiddenIds(parsed.filter((x): x is string => typeof x === "string"));
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, [userKey]);

  const updateThumb = useCallback(() => {
    const activeBtn = tabRefs.current[tab];
    const container = tabListRef.current;
    if (!activeBtn || !container) return;
    setThumbStyle({
      left: activeBtn.offsetLeft,
      width: activeBtn.offsetWidth,
    });
  }, [tab]);

  useLayoutEffect(() => {
    updateThumb();
  }, [updateThumb]);

  useEffect(() => {
    window.addEventListener("resize", updateThumb);
    return () => window.removeEventListener("resize", updateThumb);
  }, [updateThumb]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setRangeOpen(false);
        setCtxState(null);
        setGoalPickerOpen(false);
      }
    };
    window.addEventListener("keydown", onEsc);
    return () => window.removeEventListener("keydown", onEsc);
  }, []);

  const selectTab = useCallback((next: ProgressTab) => {
    setTab(next);
    try {
      window.localStorage.setItem(`${TAB_STORAGE_KEY}.${userKey}`, next);
    } catch {
      // Ignore storage errors
    }
  }, [userKey]);

  const selectRange = useCallback((next: RangeKey) => {
    setRangeKey(next);
    setRangeOpen(false);
    try {
      window.localStorage.setItem(RANGE_STORAGE_KEY, next);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const saveGoal = useCallback((next: number | null) => {
    setWeeklyGoal(next);
    setGoalPickerOpen(false);
    setCtxState(null);
    try {
      window.localStorage.setItem(GOAL_STORAGE_KEY, next === null ? "none" : String(next));
    } catch {
      // Ignore storage errors
    }
  }, []);

  const hideCell = useCallback((id: string) => {
    setHiddenIds((prev) => {
      const next = prev.includes(id) ? prev : [...prev, id];
      try {
        window.localStorage.setItem(HIDDEN_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
    setCtxState(null);
  }, []);

  const resetHidden = useCallback(() => {
    setHiddenIds([]);
    try {
      window.localStorage.removeItem(HIDDEN_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }, []);

  const windows = useMemo(() => buildRangeWindows(nowDate ?? new Date(2026, 11, 12)), [nowDate]);
  const activeWin = windows[rangeKey];

  const primaryDocTitle = primaryResume ? cleanDocTitle(primaryResume.title) : "Resume";
  const checkTotal = primaryAnalysis?.stats?.totalChecks ?? 0;
  const checkPassed = primaryAnalysis?.stats?.passedChecks ?? 0;
  const checkToFix =
    (primaryAnalysis?.stats?.warningCount ?? 0) + (primaryAnalysis?.stats?.errorCount ?? 0);

  const editedResumesInRange = useMemo(
    () => resumes.filter((d) => isInWindow(d.updatedAt, activeWin)).length,
    [resumes, activeWin]
  );

  const tailoredInRange = useMemo(
    () =>
      tailoredDocs.filter(
        (d) => isInWindow(d.updatedAt, activeWin) || isInWindow(d.createdAt, activeWin)
      ).length,
    [tailoredDocs, activeWin]
  );

  const coverInRange = useMemo(
    () =>
      coverDocs.filter(
        (d) => isInWindow(d.updatedAt, activeWin) || isInWindow(d.createdAt, activeWin)
      ).length,
    [coverDocs, activeWin]
  );

  // Job search real metrics
  const appliedItems = useMemo(
    () => tracker.filter((t) => ["applied", "interviewing", "offer"].includes(t.status)),
    [tracker]
  );
  const appliedInRange = useMemo(() => {
    const dated = appliedItems.filter((t) => isInWindow(t.date, activeWin));
    if (dated.length > 0) return dated.length;
    return rangeKey === "this-week" ? appliedItems.length : 0;
  }, [appliedItems, activeWin, rangeKey]);

  const readyToApplyCount = useMemo(
    () => tracker.filter((t) => t.status === "auto" || t.status === "shortlist").length,
    [tracker]
  );

  const repliesItems = useMemo(
    () => tracker.filter((t) => t.status === "interviewing" || t.status === "offer"),
    [tracker]
  );

  const periodPhrase =
    rangeKey === "this-week"
      ? "this week"
      : rangeKey === "last-week"
        ? "last week"
        : "in 30 days";

  const cellsByTab = useMemo<Record<ProgressTab, KpiCellModel[]>>(() => {
    const resumeCells: KpiCellModel[] = [
      {
        id: "resume-checks",
        label: primaryResume ? `Checks passed \u00B7 ${primaryDocTitle}` : "Checks passed",
        info: "Automated ATS, impact, language, and recruiter checks on your latest resume.",
        value: checkPassed,
        totalSuffix: checkTotal > 0 ? ` of ${checkTotal}` : undefined,
        complete: checkTotal > 0 && checkToFix === 0,
        progressPct: checkTotal > 0 ? Math.min(100, Math.round((checkPassed / checkTotal) * 100)) : null,
        subText: !primaryResume ? "None yet" : undefined,
        inlineActionLabel: !primaryResume ? "Create one" : undefined,
        onInlineAction: !primaryResume ? onCreateResume : undefined,
        destLabel: primaryResume ? "Studio" : "Checker",
        onOpen: () =>
          router.push(primaryResume ? `/editor/${primaryResume.id}?tab=review` : "/checker"),
        loading: Boolean(primaryResume && analysisLoading && checkTotal === 0),
      },
      {
        id: "resume-count",
        label: "Resumes",
        info: `Total base resumes in your workspace, plus edits between ${activeWin.rangeLabel}.`,
        value: resumes.length,
        subText:
          resumes.length === 0
            ? "None yet"
            : `${editedResumesInRange} edited ${periodPhrase}`,
        inlineActionLabel: resumes.length === 0 ? "New resume" : undefined,
        onInlineAction: resumes.length === 0 ? onCreateResume : undefined,
        destLabel: "Documents",
        onOpen: () => router.push("/documents"),
      },
      {
        id: "resume-tailored",
        label:
          rangeKey === "this-week"
            ? "Tailored this week"
            : rangeKey === "last-week"
              ? "Tailored last week"
              : "Tailored (30 days)",
        info: `Job-specific tailored resumes created or updated during ${activeWin.rangeLabel}.`,
        value: tailoredInRange,
        subText:
          tailoredInRange === 0
            ? "None yet"
            : tailoredDocs[0]?.tailoredCompany || cleanDocTitle(tailoredDocs[0]?.title || "Tailored"),
        inlineActionLabel: tailoredInRange === 0 ? "Tailor one" : undefined,
        onInlineAction:
          tailoredInRange === 0
            ? () =>
                router.push(
                  primaryResume ? `/editor/${primaryResume.id}?tab=tailor` : "/checker"
                )
            : undefined,
        destLabel: "Tailor",
        onOpen: () =>
          router.push(
            primaryResume ? `/editor/${primaryResume.id}?tab=tailor` : "/documents"
          ),
      },
      {
        id: "resume-covers",
        label: "Cover letters",
        info: `Cover letters saved in your workspace, including letters written during ${activeWin.rangeLabel}.`,
        value: coverDocs.length,
        subText:
          coverDocs.length === 0
            ? "None yet"
            : coverInRange > 0
              ? `${coverInRange} edited ${periodPhrase}`
              : coverDocs[0]?.content?.letter?.company || cleanDocTitle(coverDocs[0]?.title || "Cover letter"),
        inlineActionLabel: coverDocs.length === 0 ? "Write one" : undefined,
        onInlineAction:
          coverDocs.length === 0 ? () => router.push("/documents?tab=cover") : undefined,
        destLabel: "Documents",
        onOpen: () => router.push("/documents?tab=cover"),
      },
    ];

    const weekMs = 7 * 24 * 60 * 60 * 1000;
    const prevWeekStart = activeWin.startMs - weekMs;
    const prevWeekEnd = activeWin.startMs;
    const extractTrackMs = (item: TrackItem): number => {
      const rec = item as unknown as Record<string, unknown>;
      const raw = rec.updatedAt ?? rec.createdAt ?? rec.appliedAt ?? rec.savedAt ?? rec.date ?? 0;
      if (typeof raw === "number" && Number.isFinite(raw)) return raw;
      if (typeof raw === "string") {
        const s = raw.trim();
        const agoDays = s.match(/^(\d+)\s*d(?:ays?)?\s*ago$/i);
        if (agoDays) return Date.now() - Number(agoDays[1]) * 86400000;
        const agoHours = s.match(/^(\d+)\s*h(?:ours?)?\s*ago$/i);
        if (agoHours) return Date.now() - Number(agoHours[1]) * 3600000;
        if (/^today$/i.test(s)) return Date.now();
        if (/^yesterday$/i.test(s)) return Date.now() - 86400000;
        const direct = Date.parse(s);
        if (Number.isFinite(direct)) return direct;
        const withYear = Date.parse(`${s}, ${new Date().getFullYear()}`);
        if (Number.isFinite(withYear)) return withYear;
      }
      return 0;
    };
    const appliedPrevWeek = tracker.filter((t) => {
      if (!/applied|interview|offer/i.test(t.status || "")) return false;
      const ms = extractTrackMs(t);
      return Number.isFinite(ms) && ms >= prevWeekStart && ms < prevWeekEnd;
    }).length;
    const prevWeekFmt = (d: Date) =>
      d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const prevWeekSpan = `${prevWeekFmt(new Date(prevWeekStart))} – ${prevWeekFmt(new Date(prevWeekEnd - 1))}`;
    const appliedDelta = appliedInRange - appliedPrevWeek;
    const appliedDeltaText =
      rangeKey === "this-week"
        ? `${appliedDelta > 0 ? `+${appliedDelta}` : appliedDelta} vs last week (${appliedPrevWeek}, ${prevWeekSpan})`
        : undefined;

    const goalReached = weeklyGoal !== null && appliedInRange >= weeklyGoal;
    const jobCells: KpiCellModel[] = [
      {
        id: "jobs-applied",
        label: "Applications sent",
        info: `Jobs you marked Applied between ${activeWin.rangeLabel}. Weekly goal is optional and yours to change.`,
        value: appliedInRange,
        totalSuffix: weeklyGoal !== null ? ` of ${weeklyGoal} goal` : undefined,
        complete: goalReached,
        progressPct:
          weeklyGoal !== null
            ? Math.min(100, Math.round((appliedInRange / weeklyGoal) * 100))
            : null,
        subText: weeklyGoal === null ? undefined : appliedDeltaText,
        inlineActionLabel: weeklyGoal === null ? "Set a weekly goal" : undefined,
        onInlineAction:
          weeklyGoal === null
            ? () => {
                setGoalPickerOpen(true);
              }
            : undefined,
        destLabel: "Tracker",
        onOpen: () => router.push("/tracker"),
        supportsGoal: true,
      },
      {
        id: "jobs-saved",
        label: "Saved jobs",
        info: "Active jobs currently saved in your Job Tracker.",
        value: tracker.length,
        subText:
          tracker.length === 0
            ? "None yet"
            : readyToApplyCount > 0
              ? `${readyToApplyCount} ready to apply`
              : "In your Job Tracker",
        inlineActionLabel: tracker.length === 0 ? "Find jobs" : undefined,
        onInlineAction: tracker.length === 0 ? () => router.push("/jobs") : undefined,
        destLabel: "Tracker",
        onOpen: () => router.push("/tracker"),
      },
      {
        id: "jobs-replies",
        label: "Replies",
        info: "Tracked applications that moved to Interviewing or Offer stage.",
        value: repliesItems.length,
        totalSuffix: appliedItems.length > 0 ? ` of ${appliedItems.length} sent` : undefined,
        subText: repliesItems[0]
          ? `${repliesItems[0].company} \u00B7 ${repliesItems[0].status}`
          : "Updates when you log replies",
        destLabel: "Tracker",
        onOpen: () => router.push("/tracker"),
      },
      {
        id: "jobs-interviews",
        label: "Interviews booked",
        info: "Interviews scheduled or added to your Interview Prep workspace.",
        value: interviews.length,
        subText: interviews[0] ? interviews[0].company : "None yet",
        inlineActionLabel: interviews[0] ? "Prepare" : "Practice",
        onInlineAction: () => router.push("/interviews"),
        destLabel: "Interviews",
        onOpen: () => router.push("/interviews"),
      },
    ];

    const interviewCells: KpiCellModel[] = [
      {
        id: "iv-upcoming",
        label: "Upcoming",
        info: "Interviews currently listed in your Interviews workspace.",
        value: interviews.length,
        subText: interviews[0]
          ? `${interviews[0].company} \u00B7 ${interviews[0].title}`
          : "None scheduled",
        inlineActionLabel: interviews.length === 0 ? "Add one" : undefined,
        onInlineAction: interviews.length === 0 ? () => router.push("/interviews") : undefined,
        destLabel: "Interviews",
        onOpen: () => router.push("/interviews"),
      },
      {
        id: "iv-questions",
        label: "Questions prepared",
        info: "Interview questions you have drafted answers for across your upcoming interviews.",
        value: interviews.reduce((acc, iv: any) => {
          const qs = Array.isArray(iv?.questions) ? iv.questions : [];
          return acc + qs.filter((q: any) => Boolean(q?.answer || q?.prepared)).length;
        }, 0),
        totalSuffix: ` of ${Math.max(
          10,
          interviews.reduce((acc, iv: any) => acc + (Array.isArray(iv?.questions) ? iv.questions.length : 0), 0)
        )}`,
        progressPct: (() => {
          const total = Math.max(
            10,
            interviews.reduce((acc, iv: any) => acc + (Array.isArray(iv?.questions) ? iv.questions.length : 0), 0)
          );
          const done = interviews.reduce((acc, iv: any) => {
            const qs = Array.isArray(iv?.questions) ? iv.questions : [];
            return acc + qs.filter((q: any) => Boolean(q?.answer || q?.prepared)).length;
          }, 0);
          return Math.min(100, Math.round((done / total) * 100));
        })(),
        complete: (() => {
          const total = Math.max(
            10,
            interviews.reduce((acc, iv: any) => acc + (Array.isArray(iv?.questions) ? iv.questions.length : 0), 0)
          );
          const done = interviews.reduce((acc, iv: any) => {
            const qs = Array.isArray(iv?.questions) ? iv.questions : [];
            return acc + qs.filter((q: any) => Boolean(q?.answer || q?.prepared)).length;
          }, 0);
          return done >= total && total > 0;
        })(),
        destLabel: "Interviews",
        onOpen: () => router.push("/interviews"),
      },
      {
        id: "iv-practice",
        label: "Practice sessions",
        info: "Mock interview sessions completed with Sage.",
        value: interviews.filter((iv) => /mock|practice/i.test(iv.mode || "")).length,
        subText: "None yet",
        inlineActionLabel: "Practise with Sage",
        onInlineAction: () =>
          onAskSage(
            interviews[0]
              ? `Help me prepare interview questions for ${interviews[0].title} at ${interviews[0].company}`
              : "Give me 5 tailored interview questions based on my resume"
          ),
        destLabel: "Interviews",
        onOpen: () => router.push("/interviews"),
      },
      {
        id: "iv-past",
        label: "Past interviews",
        info: "Completed interviews and follow-up notes recorded after your sessions.",
        value: 0,
        subText: "Notes show here after",
        destLabel: "Interviews",
        onOpen: () => router.push("/interviews"),
      },
    ];

    return {
      resume: resumeCells,
      jobs: jobCells,
      interviews: interviewCells,
    };
  }, [
    primaryResume,
    primaryDocTitle,
    checkPassed,
    checkTotal,
    checkToFix,
    analysisLoading,
    resumes.length,
    editedResumesInRange,
    periodPhrase,
    rangeKey,
    tailoredInRange,
    tailoredDocs,
    coverDocs,
    coverInRange,
    activeWin.rangeLabel,
    weeklyGoal,
    appliedInRange,
    tracker.length,
    readyToApplyCount,
    repliesItems,
    appliedItems.length,
    interviews,
    onCreateResume,
    onAskSage,
    router,
  ]);

  const currentCells = cellsByTab[tab];
  const visibleCells = currentCells.filter((c) => !hiddenIds.includes(c.id));
  const hiddenInCurrentTab = currentCells.length - visibleCells.length;

  const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    const curIdx = TABS.findIndex((t) => t.id === tab);
    const nextIdx =
      e.key === "ArrowRight"
        ? (curIdx + 1) % TABS.length
        : (curIdx - 1 + TABS.length) % TABS.length;
    const nextTab = TABS[nextIdx].id;
    selectTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const t = e.touches[0];
    if (t) swipeStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    const t = e.changedTouches[0];
    if (!start || !t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 56 || Math.abs(dx) < Math.abs(dy) * 1.3) return;
    const curIdx = TABS.findIndex((x) => x.id === tab);
    if (dx < 0 && curIdx < TABS.length - 1) {
      selectTab(TABS[curIdx + 1].id);
    } else if (dx > 0 && curIdx > 0) {
      selectTab(TABS[curIdx - 1].id);
    }
  };

  const content = (
    <>
      {/* Header: Title + Quiet Time-Range Dropdown + Sliding Segmented Tabs */}
      <div className="app-sec-head">
        <h2 className="app-sec-title">Your progress</h2>

        {/* Time range selector */}
        <div className="relative">
          <button
            type="button"
            data-open={rangeOpen ? "true" : "false"}
            aria-expanded={rangeOpen}
            aria-haspopup="menu"
            onClick={() => setRangeOpen((v) => !v)}
            className="app-range-btn app-focus cursor-pointer"
          >
            <span>
              {activeWin.inlinePrefix} &middot; {activeWin.rangeLabel}
            </span>
            <ChevronDown strokeWidth={1.7} className="h-3.5 w-3.5 opacity-75" />
          </button>

          {rangeOpen && (
            <>
              <div
                className="fixed inset-0 z-30"
                onClick={() => setRangeOpen(false)}
              />
              <div
                role="menu"
                className="app-ask-menu absolute left-0 top-[32px] z-40 w-[264px]"
              >
                {(["this-week", "last-week", "last-30"] as RangeKey[]).map((rk) => {
                  const win = windows[rk];
                  const active = rk === rangeKey;
                  return (
                    <button
                      key={rk}
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      data-active={active ? "true" : "false"}
                      onClick={() => selectRange(rk)}
                      className="app-ask-menu-item cursor-pointer"
                    >
                      <span className="font-medium text-[var(--app-ink)]">{win.title}</span>
                      <span className="app-tnum ml-auto text-[12px] text-[var(--app-ink-3)]">
                        {win.shortRange}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {hiddenInCurrentTab > 0 && (
          <button
            type="button"
            onClick={resetHidden}
            className="app-range-btn app-focus cursor-pointer text-[var(--app-forest)]"
          >
            <RotateCcw strokeWidth={1.7} className="h-3 w-3" />
            <span>Show hidden ({hiddenInCurrentTab})</span>
          </button>
        )}

        {/* Segmented Tabs (right-aligned) */}
        <div
          ref={tabListRef}
          role="tablist"
          aria-label="Progress category"
          onKeyDown={handleTabKeyDown}
          className="app-seg ml-auto"
        >
          {thumbStyle && (
            <span
              aria-hidden="true"
              className="app-seg-thumb"
              style={{
                width: `${thumbStyle.width}px`,
                transform: `translateX(${thumbStyle.left}px)`,
              }}
            />
          )}
          {TABS.map((t) => {
            const active = tab === t.id;
            const hasActivityDot =
              !active && t.id === "interviews" && interviews.length > 0;
            return (
              <button
                key={t.id}
                ref={(el) => {
                  tabRefs.current[t.id] = el;
                }}
                type="button"
                role="tab"
                aria-selected={active}
                data-active={active ? "true" : "false"}
                onClick={() => selectTab(t.id)}
                className="app-seg-tab app-focus cursor-pointer"
              >
                <span>{t.label}</span>
                {hasActivityDot && <span className="app-seg-dot" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* 4-column KPI strip */}
      <div
        role="tabpanel"
        aria-label={`${TABS.find((t) => t.id === tab)?.label} progress`}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="app-kpi-strip"
      >
        {(visibleCells.length > 0 ? visibleCells : currentCells).map((cell, idx, arr) => {
          const isLifted = ctxState?.cell.id === cell.id;
          return (
            <div
              key={cell.id}
              role="button"
              tabIndex={0}
              data-lifted={isLifted ? "true" : "false"}
              onClick={cell.onOpen}
              onMouseLeave={clearTip}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  cell.onOpen();
                }
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                clearTip();
                setCtxState({ cell, x: e.clientX, y: e.clientY });
              }}
              className="app-kpi-cell app-focus cursor-pointer"
            >
              {/* Hover destination hint */}
              <span className="app-kpi-go" aria-hidden="true">
                <span>{cell.destLabel}</span>
                <ArrowRight strokeWidth={1.7} className="h-3 w-3" />
              </span>

              {/* Label with 500ms native frosted-glass tooltip (zero arrow, inside .app-v5) */}
              <div
                className="app-kpi-label"
                onMouseEnter={() => scheduleTip(cell.id)}
                onMouseLeave={clearTip}
              >
                <span className="app-kpi-label-tip truncate">{cell.label}</span>
              </div>

              {activeTipId === cell.id && !ctxState && (
                <div
                  role="tooltip"
                  data-align={idx === arr.length - 1 ? "end" : "start"}
                  className="app-kpi-tip-pop"
                >
                  {cell.info}
                </div>
              )}

              {/* Value or loading shimmer */}
              {cell.loading ? (
                <>
                  <div className="app-kpi-shimmer mt-3 h-[24px] w-[62px]" />
                  <div className="app-kpi-shimmer mt-2.5 h-[4px] w-full" />
                </>
              ) : (
                <>
                  <div className="app-kpi-val">
                    <RollingNumber value={cell.value} />
                    {cell.totalSuffix && <small>{cell.totalSuffix}</small>}
                    {cell.complete && (
                      <span className="app-kpi-check" aria-label="Complete">
                        <Check strokeWidth={2.5} className="h-2.5 w-2.5" />
                      </span>
                    )}
                  </div>

                  {typeof cell.progressPct === "number" && (
                    <div
                      className="app-kpi-bar"
                      data-complete={cell.complete ? "true" : "false"}
                    >
                      <i style={{ width: `${Math.min(100, Math.max(0, cell.progressPct))}%` }} />
                    </div>
                  )}

                  {(cell.subText || cell.inlineActionLabel) && (
                    <div className="app-kpi-sub mt-1.5 truncate">
                      {cell.subText && <span>{cell.subText}</span>}
                      {cell.subText && cell.inlineActionLabel && <span> &middot; </span>}
                      {cell.inlineActionLabel && cell.onInlineAction && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            cell.onInlineAction?.();
                          }}
                          className="app-kpi-action app-focus rounded-[4px]"
                        >
                          {cell.inlineActionLabel}
                        </button>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Inline weekly goal popover when user clicks "Set a weekly goal" or "Change weekly goal..." */}
      {goalPickerOpen && (
        <>
          <div className="app-kpi-dim" onClick={() => setGoalPickerOpen(false)} />
          <div
            role="dialog"
            aria-label="Weekly application goal"
            className="app-ask-menu fixed left-1/2 top-1/2 z-50 w-[280px] -translate-x-1/2 -translate-y-1/2 p-3"
          >
            <div className="app-ask-menu-label">Weekly application goal</div>
            <div className="mt-1 space-y-1">
              {[
                { label: "3 applications / week", val: 3 },
                { label: "5 applications / week", val: 5 },
                { label: "10 applications / week", val: 10 },
                { label: "No goal (hide bar)", val: null },
              ].map((opt) => (
                <button
                  key={String(opt.val)}
                  type="button"
                  data-active={weeklyGoal === opt.val ? "true" : "false"}
                  onClick={() => saveGoal(opt.val)}
                  className="app-ask-menu-item cursor-pointer"
                >
                  <Target strokeWidth={1.7} className="h-3.5 w-3.5 text-[var(--app-ink-3)]" />
                  <span>{opt.label}</span>
                  {weeklyGoal === opt.val && (
                    <Check strokeWidth={2.2} className="ml-auto h-3.5 w-3.5 text-[var(--app-forest)]" />
                  )}
                </button>
              ))}
            </div>
          </div>
        </>
      )}

      {/* Right-click glass context menu with Telegram-style lift */}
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
            role="menu"
            style={{
              left: Math.min(ctxState.x, typeof window !== "undefined" ? window.innerWidth - 260 : ctxState.x),
              top: Math.min(ctxState.y, typeof window !== "undefined" ? window.innerHeight - 180 : ctxState.y),
            }}
            className="app-ask-menu fixed z-50 w-[240px]"
          >
            {ctxState.cell.supportsGoal && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setCtxState(null);
                  setGoalPickerOpen(true);
                }}
                className="app-ask-menu-item cursor-pointer"
              >
                <Target strokeWidth={1.7} className="h-4 w-4 text-[var(--app-ink-3)]" />
                <span>Change weekly goal&hellip;</span>
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                const fn = ctxState.cell.onOpen;
                setCtxState(null);
                fn();
              }}
              className="app-ask-menu-item cursor-pointer"
            >
              <ExternalLink strokeWidth={1.7} className="h-4 w-4 text-[var(--app-ink-3)]" />
              <span>Open in {ctxState.cell.destLabel}</span>
            </button>
            {visibleCells.length > 1 && (
              <button
                type="button"
                role="menuitem"
                onClick={() => hideCell(ctxState.cell.id)}
                className="app-ask-menu-item cursor-pointer"
              >
                <EyeOff strokeWidth={1.7} className="h-4 w-4 text-[var(--app-ink-3)]" />
                <span>Hide this number</span>
              </button>
            )}
          </div>
        </>
      )}
    </>
  );

  if (embedded) {
    return <div>{content}</div>;
  }

  return (
    <section aria-label="Your progress" className="app-sec">
      {content}
    </section>
  );
}