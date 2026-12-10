"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useStore, baseContent, calculateDocScore, type Doc } from "@/lib/store";
import { LiveDocThumb } from "@/components/render/live-thumb";
import { CreateResumeModal } from "@/components/studio/create-resume-modal";
import { AiAssistantDrawer } from "@/components/studio/ai-assistant-drawer";
import {
  FileText,
  Sparkles,
  Mail,
  Search,
  Check,
  Plus,
  ChevronRight,
  ArrowRight,
  Calendar,
  Command,
  Briefcase,
} from "lucide-react";
import { cn } from "@/lib/utils";

type FocusTab = "resume" | "jobs" | "interview";

const FOCUS_TABS: { id: FocusTab; label: string }[] = [
  { id: "resume", label: "Resume Building" },
  { id: "jobs", label: "Job Search" },
  { id: "interview", label: "Interview Prep" },
];

function getTimeGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}

function getCurrentWeekRangeLabel(): string {
  const now = new Date();
  const day = now.getDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  const mon = new Date(now);
  mon.setDate(now.getDate() + diffToMon);
  const sun = new Date(mon);
  sun.setDate(mon.getDate() + 6);

  const monDay = mon.getDate();
  const sunDay = sun.getDate();
  const monMonth = mon.toLocaleString("en-US", { month: "short" });
  const sunMonth = sun.toLocaleString("en-US", { month: "short" });
  if (monMonth === sunMonth) {
    return `Mon ${monDay} – Sun ${sunDay} ${sunMonth}`;
  }
  return `Mon ${monDay} ${monMonth} – Sun ${sunDay} ${sunMonth}`;
}

function formatRelativeDate(raw?: string): string {
  if (!raw) return "recently";
  const ts = Date.parse(raw);
  if (Number.isNaN(ts)) return raw;
  const diffMs = Date.now() - ts;
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return mins <= 1 ? "just now" : `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return "yesterday";
  if (days < 7) return `${days}d ago`;
  return new Date(ts).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function cleanDocTitle(title: string): string {
  return (title || "Untitled").replace(/^Series\s+\d+\s*[—\-·]\s*/i, "");
}

function docTypeLabel(doc: Doc): string {
  if (doc.type === "tailored") return "Tailored";
  if (doc.type === "cover") return "Cover letter";
  if (doc.type === "website") return "Website";
  return "Resume";
}

function docTopTag(doc: Doc): string | null {
  if (doc.type === "tailored") return "Tailored";
  if (doc.type === "cover") return "Cover letter";
  const s = Number.isFinite(Number(doc.score)) ? Number(doc.score) : 0;
  if (s > 0) return `${s}%`;
  return null;
}

export default function Dashboard() {
  const router = useRouter();
  const { user, docs, tracker, interviews, updateDoc } = useStore();

  const [focus, setFocus] = useState<FocusTab>("resume");
  const [createOpen, setCreateOpen] = useState(false);
  const [sageOpen, setSageOpen] = useState(false);
  const [greeting, setGreeting] = useState("Good evening");
  const [weekLabel, setWeekLabel] = useState("");

  useEffect(() => {
    setGreeting(getTimeGreeting());
    setWeekLabel(getCurrentWeekRangeLabel());
  }, []);

  // Cmd/Ctrl + J opens Sage assistant
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setSageOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const firstName = useMemo(() => {
    const n = (user.name || "").trim();
    return n ? n.split(/\s+/)[0] : "there";
  }, [user.name]);

  const targetRole = (user.target || "").trim() || "your target role";

  const sortedDocs = useMemo(
    () =>
      [...docs].sort((a, b) =>
        (b.updatedAt || "").localeCompare(a.updatedAt || "")
      ),
    [docs]
  );

  const resumes = useMemo(
    () => sortedDocs.filter((d) => d.type === "resume"),
    [sortedDocs]
  );
  const tailoredDocs = useMemo(
    () => sortedDocs.filter((d) => d.type === "tailored"),
    [sortedDocs]
  );
  const coverDocs = useMemo(
    () => sortedDocs.filter((d) => d.type === "cover"),
    [sortedDocs]
  );

  const primaryResume = resumes[0] || tailoredDocs[0] || sortedDocs[0] || null;
  const secondaryDoc =
    sortedDocs.find((d) => d.id !== primaryResume?.id) || null;

  const primaryScore = useMemo(() => {
    if (!primaryResume) return 0;
    const stored = Number(primaryResume.score);
    if (Number.isFinite(stored) && stored > 0) return Math.min(100, Math.round(stored));
    return calculateDocScore(primaryResume.content).score;
  }, [primaryResume]);

  const nextActionHint = useMemo(() => {
    if (!primaryResume) return "Create or import your first resume to get started";
    const audit = calculateDocScore(primaryResume.content);
    return `Next: ${audit.nextStep.label.toLowerCase()}`;
  }, [primaryResume]);

  // Real tracker & interview metrics
  const pipelineCounts = useMemo(() => {
    const c = {
      recommended: 0,
      shortlist: 0,
      auto: 0,
      applied: 0,
      interviewing: 0,
    };
    for (const item of tracker) {
      if (item.status === "recommended") c.recommended += 1;
      else if (item.status === "shortlist") c.shortlist += 1;
      else if (item.status === "auto") c.auto += 1;
      else if (item.status === "applied") c.applied += 1;
      else if (item.status === "interviewing" || item.status === "offer")
        c.interviewing += 1;
    }
    return c;
  }, [tracker]);

  const appliedCount = useMemo(
    () =>
      tracker.filter((t) =>
        ["applied", "interviewing", "offer"].includes(t.status)
      ).length,
    [tracker]
  );

  const savedJobsCount = tracker.length;

  // Onboarding checklist (3 real steps, next incomplete highlighted in sage-50)
  const checklist = useMemo(() => {
    const items = [
      {
        id: "create",
        label: "Import or create a resume",
        done: resumes.length > 0 || tailoredDocs.length > 0,
        onClick: () => setCreateOpen(true),
      },
      {
        id: "check",
        label: "Run your first check",
        done: Boolean(primaryResume && primaryScore >= 60),
        onClick: () =>
          router.push(primaryResume ? `/editor/${primaryResume.id}?tab=review` : "/checker"),
      },
      {
        id: "save-job",
        label: "Save a job you want",
        done: tracker.length > 0,
        onClick: () => router.push("/jobs"),
      },
    ];
    const firstPendingIdx = items.findIndex((x) => !x.done);
    return {
      items,
      doneCount: items.filter((x) => x.done).length,
      nextIdx: firstPendingIdx,
    };
  }, [resumes.length, tailoredDocs.length, primaryResume, primaryScore, tracker.length, router]);

  const pipelineSegments = [
    { key: "recommended", label: "Recommended", count: pipelineCounts.recommended, color: "#17432F" },
    { key: "shortlist", label: "Shortlist", count: pipelineCounts.shortlist, color: "#22704C" },
    { key: "auto", label: "Ready to apply", count: pipelineCounts.auto, color: "#4D8F6F" },
    { key: "applied", label: "Applied", count: pipelineCounts.applied, color: "#8BB8A0" },
    { key: "interviewing", label: "Interviewing", count: pipelineCounts.interviewing, color: "#C3D8CA" },
  ];
  const pipelineTotal = pipelineSegments.reduce((sum, s) => sum + s.count, 0);

  const latestTailoredSub = tailoredDocs[0]
    ? tailoredDocs[0].tailoredCompany || cleanDocTitle(tailoredDocs[0].title)
    : "None yet";
  const latestCoverSub = coverDocs[0]
    ? coverDocs[0].content?.letter?.company || cleanDocTitle(coverDocs[0].title)
    : "None yet";

  const quickStarts = [
    {
      title: "Get a new resume in 20 mins",
      sub: "Start from a template or import.",
      icon: FileText,
      onClick: () => setCreateOpen(true),
    },
    {
      title: "Tailor your resume for every job",
      sub: "AI matches your resume to the job ad.",
      icon: Sparkles,
      onClick: () =>
        router.push(
          primaryResume ? `/editor/${primaryResume.id}?tab=tailor` : "/checker"
        ),
    },
    {
      title: "Craft a cover letter",
      sub: "Generate a tailored letter in seconds.",
      icon: Mail,
      onClick: () => router.push("/documents?tab=cover"),
    },
    {
      title: "Fresh roles that fit you",
      sub: `New postings for ${targetRole}.`,
      icon: Search,
      onClick: () => router.push("/jobs"),
    },
  ];

  return (
    <div className="flex flex-col gap-[10px]">
      {/* PANEL A: Greeting + Sage Command Bar + 4 Quick Starts */}
      <section className="v5-panel p-5 sm:p-6">
        <h1 className="v5-greeting">
          {greeting}, {firstName}
        </h1>
        <p className="mt-1 text-[13.5px] text-[#878C89]">
          What&apos;s your goal today?
        </p>

        {/* Combined Command Bar + 4 Quick Start Cards */}
        <div className="mt-5 overflow-hidden rounded-[14px] border border-[#E7E7E6] bg-white">
          <button
            type="button"
            onClick={() => setSageOpen(true)}
            className="flex w-full items-center gap-3 border-b border-[#EFEFEE] px-3.5 py-3 text-left transition-colors hover:bg-[#F7F8F6]"
          >
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[7px] bg-[#22704C] text-white">
              <Sparkles strokeWidth={1.5} className="h-[15px] w-[15px]" />
            </span>
            <span className="truncate text-[13.5px] text-[#878C89]">
              Ask Sage, or pick a quick start…
            </span>
            <kbd className="ml-auto hidden items-center gap-0.5 rounded-[5px] border border-[#E7E7E6] bg-[#F7F8F6] px-1.5 py-0.5 text-[10.5px] font-medium text-[#878C89] sm:inline-flex">
              <Command strokeWidth={1.5} className="h-2.5 w-2.5" />J
            </kbd>
          </button>

          <div className="grid grid-cols-1 divide-y divide-[#EFEFEE] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
            {quickStarts.map((qs) => (
              <button
                key={qs.title}
                type="button"
                onClick={qs.onClick}
                className="group flex items-start gap-3 p-3.5 text-left transition-colors hover:bg-[#F7F8F6] sm:border-b sm:border-[#EFEFEE] lg:border-b-0"
              >
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-[7px] border border-[#EFEFEE] bg-[#F7F8F6] text-[#4A4F4C] transition-colors group-hover:bg-white group-hover:text-[#0E100F]">
                  <qs.icon strokeWidth={1.5} className="h-[15px] w-[15px]" />
                </span>
                <div className="min-w-0">
                  <div className="text-[12.5px] font-semibold leading-snug text-[#0E100F]">
                    {qs.title}
                  </div>
                  <div className="mt-0.5 text-[11.5px] leading-snug text-[#878C89]">
                    {qs.sub}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* PANEL B: Focus Panel (Two Columns, ~300px Desktop Height) */}
      <section className="v5-panel grid grid-cols-1 overflow-hidden lg:min-h-[300px] lg:grid-cols-[1.45fr_1fr]">
        {/* Left: Segmented Focus Tabs + KPIs + Footer */}
        <div className="flex flex-col justify-between p-5 sm:p-6">
          {/* Header Row */}
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-[10.5px] font-semibold uppercase tracking-[0.11em] text-[#878C89]">
              Focus
            </span>
            <div className="inline-flex flex-wrap items-center gap-1 rounded-[9px] bg-[#F2F3F1] p-0.5">
              {FOCUS_TABS.map((t) => {
                const active = focus === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFocus(t.id)}
                    className={cn(
                      "rounded-[7px] px-2.5 py-1 text-[12px] transition-colors",
                      active
                        ? "bg-white font-medium text-[#0E100F] shadow-[0_1px_2px_rgba(14,16,15,0.06)]"
                        : "text-[#4A4F4C] hover:text-[#0E100F]"
                    )}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* KPI Columns (Real Data Only) */}
          {focus === "resume" && (
            <div className="my-6 grid grid-cols-1 gap-5 sm:grid-cols-[1.4fr_1fr_1fr] sm:gap-0 sm:divide-x sm:divide-[#EFEFEE]">
              <div className="sm:pr-5">
                <div className="text-[12px] text-[#878C89]">Resume score</div>
                <div className="mt-1 flex items-baseline gap-1">
                  <span className="v5-num text-[42px] leading-none">
                    {primaryResume ? primaryScore : 0}
                  </span>
                  <span className="text-[13px] text-[#878C89]">/100</span>
                </div>
                <div className="mt-3 h-[3px] w-full overflow-hidden rounded-full bg-[#EFEFEE]">
                  <div
                    className="h-full rounded-full bg-[#22704C] transition-all duration-300"
                    style={{ width: `${primaryResume ? primaryScore : 0}%` }}
                  />
                </div>
                <div className="mt-2 truncate text-[11.5px] text-[#878C89]">
                  {primaryResume ? cleanDocTitle(primaryResume.title) : "No resume yet"}
                </div>
              </div>

              <div className="sm:px-5">
                <div className="text-[12px] text-[#878C89]">Tailored resumes</div>
                <div className="v5-num mt-2 text-[34px] leading-none">
                  {tailoredDocs.length}
                </div>
                <div className="mt-2 truncate text-[11.5px] text-[#878C89]">
                  {latestTailoredSub}
                </div>
              </div>

              <div className="sm:pl-5">
                <div className="text-[12px] text-[#878C89]">Cover letters</div>
                <div className="v5-num mt-2 text-[34px] leading-none">
                  {coverDocs.length}
                </div>
                <div className="mt-2 truncate text-[11.5px] text-[#878C89]">
                  {latestCoverSub}
                </div>
              </div>
            </div>
          )}

          {focus === "jobs" && (
            <div className="my-6 grid grid-cols-1 gap-5 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-[#EFEFEE]">
              <div className="sm:pr-5">
                <div className="text-[12px] text-[#878C89]">Saved jobs</div>
                <div className="v5-num mt-2 text-[38px] leading-none">
                  {savedJobsCount}
                </div>
                <div className="mt-2 text-[11.5px] text-[#878C89]">
                  In your Job Tracker
                </div>
              </div>
              <div className="sm:px-5">
                <div className="text-[12px] text-[#878C89]">Applications sent</div>
                <div className="v5-num mt-2 text-[38px] leading-none">
                  {appliedCount}
                </div>
                <div className="mt-2 text-[11.5px] text-[#878C89]">
                  Applied &amp; interviewing
                </div>
              </div>
              <div className="sm:pl-5">
                <div className="text-[12px] text-[#878C89]">Ready to apply</div>
                <div className="v5-num mt-2 text-[38px] leading-none">
                  {pipelineCounts.auto}
                </div>
                <div className="mt-2 text-[11.5px] text-[#878C89]">
                  Prepared roles
                </div>
              </div>
            </div>
          )}

          {focus === "interview" && (
            <div className="my-6 grid grid-cols-1 gap-5 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-[#EFEFEE]">
              <div className="sm:pr-5">
                <div className="text-[12px] text-[#878C89]">Interviews</div>
                <div className="v5-num mt-2 text-[38px] leading-none">
                  {interviews.length}
                </div>
                <div className="mt-2 text-[11.5px] text-[#878C89]">
                  Scheduled sessions
                </div>
              </div>
              <div className="sm:px-5">
                <div className="text-[12px] text-[#878C89]">Interviewing</div>
                <div className="v5-num mt-2 text-[38px] leading-none">
                  {pipelineCounts.interviewing}
                </div>
                <div className="mt-2 text-[11.5px] text-[#878C89]">
                  Active pipeline roles
                </div>
              </div>
              <div className="sm:pl-5">
                <div className="text-[12px] text-[#878C89]">Next session</div>
                <div className="mt-2 truncate text-[15px] font-semibold text-[#0E100F]">
                  {interviews[0]?.company || "None scheduled"}
                </div>
                <div className="mt-1 truncate text-[11.5px] text-[#878C89]">
                  {interviews[0]?.title || "Add an interview to prep"}
                </div>
              </div>
            </div>
          )}

          {/* Footer Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EFEFEE] pt-4">
            <div className="flex min-w-0 items-center gap-2 text-[12.5px] text-[#4A4F4C]">
              <span className="h-3.5 w-3.5 shrink-0 rounded-full border border-[#C3D8CA]" />
              <span className="truncate">{nextActionHint}</span>
            </div>
            {primaryResume ? (
              <Link
                href={`/editor/${primaryResume.id}`}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-[9px] bg-[#0E100F] px-3.5 text-[12.5px] font-medium text-white transition-colors hover:bg-[#232725]"
              >
                <span>Open in Studio</span>
                <ChevronRight strokeWidth={1.5} className="h-3.5 w-3.5" />
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => setCreateOpen(true)}
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-[9px] bg-[#0E100F] px-3.5 text-[12.5px] font-medium text-white transition-colors hover:bg-[#232725]"
              >
                <span>Create Resume</span>
                <ChevronRight strokeWidth={1.5} className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Right: Soft Canvas with Tilted Real Resume Preview */}
        <div className="v5-canvas-bg relative flex min-h-[220px] items-end justify-center overflow-hidden border-t border-[#EFEFEE] px-6 pt-6 lg:min-h-[300px] lg:border-l lg:border-t-0">
          {primaryResume ? (
            <Link
              href={`/editor/${primaryResume.id}`}
              aria-label={`Open ${cleanDocTitle(primaryResume.title)} in Studio`}
              className="group relative flex h-[265px] w-[225px] items-start justify-center"
            >
              {secondaryDoc && (
                <div className="v5-resume-paper pointer-events-none absolute -right-7 top-6 aspect-[210/297] w-[190px] rotate-[4deg] overflow-hidden opacity-45 transition-transform duration-300 group-hover:rotate-[6deg]">
                  <LiveDocThumb doc={secondaryDoc} />
                </div>
              )}
              <div className="v5-resume-paper relative z-10 aspect-[210/297] w-[212px] -rotate-[3deg] overflow-hidden transition-transform duration-300 group-hover:-translate-y-1 group-hover:-rotate-[2deg]">
                <LiveDocThumb doc={primaryResume} />
              </div>
            </Link>
          ) : (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="mb-8 flex flex-col items-center justify-center rounded-[14px] border border-dashed border-[#C3D8CA] bg-white/80 px-6 py-7 text-center transition-colors hover:bg-white"
            >
              <span className="grid h-9 w-9 place-items-center rounded-[9px] bg-[#EDF4EF] text-[#22704C]">
                <Plus strokeWidth={1.5} className="h-4 w-4" />
              </span>
              <span className="mt-2.5 text-[13px] font-medium text-[#0E100F]">
                No resume yet
              </span>
              <span className="mt-0.5 text-[11.5px] text-[#878C89]">
                Pick from 8 templates or import
              </span>
            </button>
          )}
        </div>
      </section>

      {/* PANEL C: Recent Documents */}
      <section className="v5-panel p-5 sm:p-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2.5">
            <h2 className="v5-section-title">Recent documents</h2>
            <span className="text-[12px] text-[#878C89]">
              {docs.length} {docs.length === 1 ? "document" : "documents"}
            </span>
          </div>
          <Link
            href="/documents"
            className="inline-flex items-center gap-0.5 text-[12.5px] font-medium text-[#4A4F4C] transition-colors hover:text-[#0E100F]"
          >
            <span>All documents</span>
            <ChevronRight strokeWidth={1.5} className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {sortedDocs.slice(0, 3).map((doc) => {
            const tag = docTopTag(doc);
            const title = cleanDocTitle(doc.title);
            return (
              <Link
                key={doc.id}
                href={`/editor/${doc.id}`}
                className="group flex flex-col"
              >
                <div className="v5-canvas-bg relative flex h-[176px] items-start justify-center overflow-hidden rounded-[12px] border border-[#EFEFEE] px-5 pt-4 transition-all group-hover:border-[#C3D8CA]">
                  {tag && (
                    <span className="absolute left-2.5 top-2.5 z-10 rounded-[6px] bg-white px-2 py-0.5 text-[10.5px] font-medium text-[#0E100F] shadow-[0_0_0_1px_rgba(16,24,20,0.06)]">
                      {tag}
                    </span>
                  )}
                  <div className="v5-resume-paper aspect-[210/297] w-[142px] overflow-hidden transition-transform duration-200 group-hover:-translate-y-1">
                    <LiveDocThumb doc={doc} />
                  </div>
                </div>
                <div className="mt-2.5 truncate text-[13px] font-semibold text-[#0E100F]">
                  {title}
                </div>
                <div className="mt-0.5 truncate text-[11.5px] text-[#878C89]">
                  {docTypeLabel(doc)} · edited {formatRelativeDate(doc.updatedAt)}
                </div>
              </Link>
            );
          })}

          {/* Last Card: Dashed New Document */}
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="flex h-[176px] flex-col items-center justify-center rounded-[12px] border border-dashed border-[#D8DAD7] bg-[#FAFBFA] px-4 text-center transition-colors hover:border-[#22704C] hover:bg-[#EDF4EF]/40"
          >
            <Plus strokeWidth={1.5} className="h-5 w-5 text-[#4A4F4C]" />
            <span className="mt-2 text-[12.5px] font-medium text-[#4A4F4C]">
              New document
            </span>
          </button>
        </div>
      </section>

      {/* PANEL D: Bottom Row — 2 Columns (1.55fr / 1fr) */}
      <div className="grid grid-cols-1 gap-[10px] lg:grid-cols-[1.55fr_1fr]">
        {/* Left: Your job matches (Honest Empty State) + Get started (x of 3 done) */}
        <section className="v5-panel flex flex-col justify-between p-5 sm:p-6">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2">
                <h2 className="v5-section-title">Your job matches</h2>
                <span className="text-[12px] text-[#878C89]">
                  for {targetRole} · last 7 days
                </span>
              </div>
              <Link
                href="/jobs"
                className="inline-flex items-center gap-0.5 text-[12.5px] font-medium text-[#4A4F4C] transition-colors hover:text-[#0E100F]"
              >
                <span>View all</span>
                <ChevronRight strokeWidth={1.5} className="h-3.5 w-3.5" />
              </Link>
            </div>

            {/* Honest empty state instead of hardcoded SEED_JOBS */}
            <div className="mt-4 flex flex-col items-center justify-center rounded-[14px] border border-dashed border-[#E7E7E6] bg-[#FAFBFA] px-5 py-9 text-center">
              <span className="grid h-9 w-9 place-items-center rounded-[9px] border border-[#EFEFEE] bg-white text-[#4A4F4C]">
                <Briefcase strokeWidth={1.5} className="h-4 w-4" />
              </span>
              <p className="mt-3 max-w-sm text-[13px] leading-relaxed text-[#4A4F4C]">
                No matches yet. Save a job or paste a job ad to see your match.
              </p>
              <Link
                href="/jobs"
                className="mt-3.5 inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-[#E7E7E6] bg-white px-3.5 text-[12.5px] font-medium text-[#0E100F] transition-colors hover:bg-[#F1F2F0]"
              >
                <Search strokeWidth={1.5} className="h-3.5 w-3.5 text-[#22704C]" />
                <span>Find jobs</span>
              </Link>
            </div>
          </div>

          {/* Get Started Checklist */}
          <div className="mt-6 border-t border-[#EFEFEE] pt-5">
            <div className="flex items-baseline gap-2">
              <h3 className="text-[13.5px] font-semibold text-[#0E100F]">
                Get started
              </h3>
              <span className="text-[12px] text-[#878C89]">
                {checklist.doneCount} of 3 done
              </span>
            </div>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {checklist.items.map((step, idx) => {
                const isNext = !step.done && idx === checklist.nextIdx;
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={step.onClick}
                    className={cn(
                      "flex flex-col items-start gap-2.5 rounded-[12px] p-3 text-left transition-colors",
                      isNext
                        ? "bg-[#EDF4EF] ring-1 ring-[#C3D8CA] hover:bg-[#E4EFE7]"
                        : "bg-[#F7F8F6] ring-1 ring-[#EFEFEE] hover:bg-[#F1F2F0]"
                    )}
                  >
                    <span
                      className={cn(
                        "grid h-5 w-5 place-items-center rounded-full",
                        step.done
                          ? "bg-[#22704C] text-white"
                          : isNext
                            ? "border-[1.5px] border-[#22704C] bg-white"
                            : "border border-[#C9CEC9] bg-white"
                      )}
                    >
                      {step.done && <Check strokeWidth={2} className="h-3 w-3" />}
                    </span>
                    <span
                      className={cn(
                        "text-[12px] leading-snug",
                        step.done
                          ? "text-[#878C89]"
                          : isNext
                            ? "font-medium text-[#0E100F]"
                            : "text-[#4A4F4C]"
                      )}
                    >
                      {step.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Right Column: This week + Pipeline */}
        <div className="flex flex-col gap-[10px]">
          {/* This week */}
          <section className="v5-panel p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="v5-section-title">This week</h2>
              {weekLabel && (
                <span className="text-[11.5px] text-[#878C89]">{weekLabel}</span>
              )}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-4">
              <div>
                <div className="v5-num text-[34px] leading-none">
                  {appliedCount}
                </div>
                <div className="mt-1.5 text-[11.5px] text-[#878C89]">
                  Applications sent
                </div>
              </div>
              <div>
                <div className="v5-num text-[34px] leading-none">
                  {interviews.length}
                </div>
                <div className="mt-1.5 text-[11.5px] text-[#878C89]">
                  Interviews
                </div>
              </div>
            </div>

            {interviews[0] ? (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-[12px] border border-[#EFEFEE] bg-[#F7F8F6] px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] bg-white text-[#4A4F4C] shadow-[0_0_0_1px_rgba(16,24,20,0.05)]">
                    <Calendar strokeWidth={1.5} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[10.5px] text-[#878C89]">
                      Upcoming interview
                    </div>
                    <div className="truncate text-[12.5px] font-semibold text-[#0E100F]">
                      {interviews[0].title}
                    </div>
                    <div className="truncate text-[11px] text-[#878C89]">
                      {interviews[0].company}
                    </div>
                  </div>
                </div>
                <Link
                  href="/interviews"
                  className="inline-flex h-8 shrink-0 items-center rounded-[8px] bg-[#0E100F] px-3 text-[12px] font-medium text-white transition-colors hover:bg-[#232725]"
                >
                  Prepare now
                </Link>
              </div>
            ) : (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-[12px] border border-[#EFEFEE] bg-[#F7F8F6] px-3 py-2.5">
                <div className="min-w-0">
                  <div className="text-[12px] font-medium text-[#4A4F4C]">
                    No upcoming interviews
                  </div>
                  <div className="text-[11px] text-[#878C89]">
                    Schedule or practice anytime
                  </div>
                </div>
                <Link
                  href="/interviews"
                  className="inline-flex h-7 shrink-0 items-center rounded-[8px] bg-[#0E100F] px-2.5 text-[11.5px] font-medium text-white transition-colors hover:bg-[#232725]"
                >
                  Practice
                </Link>
              </div>
            )}
          </section>

          {/* Pipeline */}
          <section className="v5-panel flex flex-1 flex-col justify-between p-5">
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="v5-section-title">Pipeline</h2>
                <span className="text-[12px] text-[#878C89]">
                  {tracker.length} {tracker.length === 1 ? "job" : "jobs"}
                </span>
              </div>

              {/* Segmented Bar in Sage Shades */}
              <div className="mt-3.5 flex h-2 w-full gap-1 overflow-hidden rounded-full bg-[#EFEFEE]">
                {pipelineTotal > 0 &&
                  pipelineSegments
                    .filter((s) => s.count > 0)
                    .map((s) => (
                      <div
                        key={s.key}
                        title={`${s.label}: ${s.count}`}
                        style={{
                          width: `${(s.count / pipelineTotal) * 100}%`,
                          backgroundColor: s.color,
                        }}
                        className="h-full rounded-full"
                      />
                    ))}
              </div>

              {/* 2-Column Legend */}
              <div className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2">
                {pipelineSegments.map((s) => (
                  <div
                    key={s.key}
                    className="flex items-center justify-between gap-2 text-[12px]"
                  >
                    <span className="flex min-w-0 items-center gap-2 text-[#4A4F4C]">
                      <span
                        className="h-2 w-2 shrink-0 rounded-[2px]"
                        style={{ backgroundColor: s.color }}
                      />
                      <span className="truncate">{s.label}</span>
                    </span>
                    <span className="font-medium tabular-nums text-[#0E100F]">
                      {s.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-4 border-t border-[#EFEFEE] pt-3 text-center">
              <Link
                href="/tracker"
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#0E100F] transition-colors hover:text-[#22704C]"
              >
                <span>Open tracker</span>
                <ArrowRight strokeWidth={1.5} className="h-3.5 w-3.5" />
              </Link>
            </div>
          </section>
        </div>
      </div>

      {/* Modals & Drawers */}
      <CreateResumeModal open={createOpen} onOpenChange={setCreateOpen} />

      <AiAssistantDrawer
        open={sageOpen}
        onClose={() => setSageOpen(false)}
        content={primaryResume?.content ?? baseContent()}
        seriesId={primaryResume?.series || primaryResume?.template || "11"}
        onApplyContent={(next) => {
          if (primaryResume) {
            updateDoc(primaryResume.id, { content: next });
          } else {
            router.push("/documents");
          }
        }}
      />
    </div>
  );
}