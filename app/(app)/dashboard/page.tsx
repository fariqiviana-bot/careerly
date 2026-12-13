"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useStore, baseContent, calculateDocScore } from "@/lib/store";
import { CreateResumeModal } from "@/components/studio/create-resume-modal";
import { AiAssistantDrawer } from "@/components/studio/ai-assistant-drawer";
import {
  JobClipperDrawer,
  type ClippedJobPayload,
} from "@/components/studio/job-clipper-drawer";
import { HeroIsland } from "@/components/dashboard/hero-island";
import { ProgressSection } from "@/components/dashboard/progress-section";
import { RecentDocsSection } from "@/components/dashboard/recent-docs-section";
import {
  JobMatchesSection,
  type ClippedDashboardJob,
} from "@/components/dashboard/job-matches-section";
import { ComingUpSection } from "@/components/dashboard/coming-up-section";
import {
  apiAnalyzeResume,
  type ResumeAnalysisReport,
} from "@/lib/api/analyze-client";
import { analyzeResume } from "@/lib/server/resume-analyzer";

export default function Dashboard() {
  const router = useRouter();
  const {
    user,
    docs,
    jobs,
    savedJobs,
    toggleSaveJob,
    tracker,
    addTrack,
    interviews,
    updateDoc,
    renameDoc,
    duplicateDoc,
    removeDoc,
  } = useStore();

  const [createOpen, setCreateOpen] = useState(false);
  const [createInitialMode, setCreateInitialMode] = useState<
    "hub" | "upload" | undefined
  >(undefined);
  const [droppedFile, setDroppedFile] = useState<File | null>(null);
  const [sageOpen, setSageOpen] = useState(false);
  const [sagePrompt, setSagePrompt] = useState<string | null>(null);
  const [clipperOpen, setClipperOpen] = useState(false);
  const [clippedJobs, setClippedJobs] = useState<ClippedDashboardJob[]>([]);
  const [primaryAnalysis, setPrimaryAnalysis] =
    useState<ResumeAnalysisReport | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);

  const firstName = useMemo(() => {
    const n = (user.name || "").trim();
    return n ? n.split(/\s+/)[0] : "there";
  }, [user.name]);

  const targetRole = (user.target || "").trim() || "Product Designer";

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
    if (Number.isFinite(stored) && stored > 0)
      return Math.min(100, Math.round(stored));
    return calculateDocScore(primaryResume.content).score;
  }, [primaryResume]);

  useEffect(() => {
    if (!primaryResume) {
      setPrimaryAnalysis(null);
      setAnalysisLoading(false);
      return;
    }
    let cancelled = false;
    setAnalysisLoading(true);
    apiAnalyzeResume({
      content: primaryResume.content as Record<string, any>,
      seriesId: primaryResume.series || primaryResume.template || "11",
      settings: primaryResume.settings as Record<string, any> | undefined,
    })
      .then((rep) => {
        if (!cancelled) setPrimaryAnalysis(rep);
      })
      .catch(() => {
        if (!cancelled) {
          try {
            const localRep = analyzeResume({
              content: primaryResume.content as Record<string, any>,
              seriesId: primaryResume.series || primaryResume.template || "11",
              settings: primaryResume.settings as Record<string, any> | undefined,
            });
            setPrimaryAnalysis(localRep);
          } catch {
            setPrimaryAnalysis(null);
          }
        }
      })
      .finally(() => {
        if (!cancelled) setAnalysisLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [primaryResume?.id, primaryResume?.updatedAt]);

  const appliedCount = useMemo(
    () =>
      tracker.filter((t) =>
        ["applied", "interviewing", "offer"].includes(t.status)
      ).length,
    [tracker]
  );

  const combinedJobs = useMemo<ClippedDashboardJob[]>(() => {
    return [...clippedJobs, ...jobs];
  }, [clippedJobs, jobs]);

  const handleToggleSaveJob = useCallback(
    (job: ClippedDashboardJob) => {
      const alreadySaved = savedJobs.includes(job.id);
      toggleSaveJob(job.id);
      if (!alreadySaved) {
        const existsInTracker = tracker.some(
          (t) =>
            t.title.toLowerCase() === job.title.toLowerCase() &&
            t.company.toLowerCase() === job.company.toLowerCase()
        );
        if (!existsInTracker) {
          addTrack({
            title: job.title,
            company: job.company,
            url: job.sourceUrl || "",
            status: "shortlist",
            location: job.location || job.mode,
            salary: job.salary || "",
            notes: job.summary || "",
          });
        }
        toast.success(`Saved "${job.title}" to Job tracker`);
      } else {
        toast.success("Removed from saved jobs");
      }
    },
    [savedJobs, toggleSaveJob, tracker, addTrack]
  );

  const handleClippedJob = useCallback(
    (payload: ClippedJobPayload) => {
      const { job, sourceUrl } = payload;
      const meta = job as unknown as Record<string, unknown>;
      const reqs = [
        ...(Array.isArray(job.requiredSkills) ? job.requiredSkills : []),
        ...(Array.isArray(job.preferredSkills) ? job.preferredSkills : []),
      ];
      const rawLoc = typeof meta.location === "string" ? meta.location : "";
      const rawSalary = typeof meta.salary === "string" ? meta.salary : "";
      const rawCompany = typeof meta.company === "string" ? meta.company : "";
      const modeHint = `${typeof meta.workMode === "string" ? meta.workMode : ""} ${rawLoc} ${payload.rawText}`.toLowerCase();
      const detectedMode: "Remote" | "Hybrid" | "On-site" = modeHint.includes("hybrid")
        ? "Hybrid"
        : modeHint.includes("on-site") || modeHint.includes("onsite")
          ? "On-site"
          : "Remote";

      const nextJob: ClippedDashboardJob = {
        id: `clip_${Date.now().toString(36)}`,
        title: job.title || "Untitled role",
        company: rawCompany || "Company",
        location: rawLoc || detectedMode,
        mode: detectedMode,
        salary: rawSalary || "salary not listed",
        tags: reqs.slice(0, 4),
        posted: "Today",
        risk: "Low",
        applicants: 0,
        rating: 0,
        reviews: 0,
        summary: job.summary || payload.rawText.slice(0, 220),
        requirements: reqs.slice(0, 9),
        sourceUrl: sourceUrl || null,
      };
      setClippedJobs((prev) => [nextJob, ...prev]);
      addTrack({
        title: nextJob.title,
        company: nextJob.company,
        url: sourceUrl || "",
        status: "shortlist",
        location: nextJob.location,
        salary: nextJob.salary,
        notes: nextJob.summary,
      });
      toast.success(`Added "${nextJob.title}" to Job matches & Saved`);
    },
    [addTrack]
  );

  return (
    <div className="flex flex-col gap-[var(--app-gap)]">
      {/* TASK 3: HERO ISLAND */}
      <HeroIsland
        firstName={firstName}
        primaryResume={primaryResume}
        secondaryDoc={secondaryDoc}
        primaryScore={primaryScore}
        docsCount={docs.length}
        tailoredCount={tailoredDocs.length}
        appliedCount={appliedCount}
        interviews={interviews}
        analysis={primaryAnalysis}
        analysisLoading={analysisLoading}
        onAskSage={(prompt) => {
          setSagePrompt(prompt);
          setSageOpen(true);
        }}
        onCreateResume={() => {
          setCreateInitialMode("hub");
          setDroppedFile(null);
          setCreateOpen(true);
        }}
        onImportPdf={() => {
          setCreateInitialMode("upload");
          setDroppedFile(null);
          setCreateOpen(true);
        }}
        onDropResumeFile={(file) => {
          setCreateInitialMode("upload");
          setDroppedFile(file);
          setCreateOpen(true);
        }}
      />

      {/* TASK 4 + TASK 5: SHARED ISLAND (Your progress + Recent documents) */}
      <section aria-label="Progress and recent documents" className="app-sec">
        <ProgressSection
          embedded
          userKey={user?.email || "guest"}
          resumes={resumes}
          tailoredDocs={tailoredDocs}
          coverDocs={coverDocs}
          primaryResume={primaryResume}
          primaryAnalysis={primaryAnalysis}
          analysisLoading={analysisLoading}
          tracker={tracker}
          interviews={interviews}
          onCreateResume={() => {
            setCreateInitialMode("hub");
            setDroppedFile(null);
            setCreateOpen(true);
          }}
          onAskSage={(prompt) => {
            setSagePrompt(prompt);
            setSageOpen(true);
          }}
        />

        <RecentDocsSection
          embedded
          atDocLimit={
            (user?.plan || "free").trim().toLowerCase() === "free" &&
            docs.length >= 3
          }
          docLimit={3}
          docs={sortedDocs}
          onCreateResume={() => {
            setCreateInitialMode("hub");
            setDroppedFile(null);
            setCreateOpen(true);
          }}
          onAskSage={(prompt) => {
            setSagePrompt(prompt);
            setSageOpen(true);
          }}
          onRenameDoc={renameDoc}
          onDuplicateDoc={duplicateDoc}
          onRemoveDoc={removeDoc}
        />
      </section>

      {/* TASK 6: BOTTOM ROW — 2 ISLANDS (1.1fr Job matches | 1fr Coming up + Job tracker) */}
      <div className="app-duo">
        <JobMatchesSection
          targetRole={targetRole}
          jobs={combinedJobs}
          savedJobs={savedJobs}
          tracker={tracker}
          primaryResume={primaryResume}
          onToggleSaveJob={handleToggleSaveJob}
          onOpenClipper={() => setClipperOpen(true)}
          onAskSage={(prompt) => {
            setSagePrompt(prompt);
            setSageOpen(true);
          }}
        />

        <ComingUpSection
          interviews={interviews}
          tracker={tracker}
          onAskSage={(prompt) => {
            setSagePrompt(prompt);
            setSageOpen(true);
          }}
        />
      </div>

      {/* Modals & Drawers */}
      <CreateResumeModal
        open={createOpen}
        onOpenChange={(v) => {
          setCreateOpen(v);
          if (!v) {
            setCreateInitialMode(undefined);
            setDroppedFile(null);
          }
        }}
        initialMode={createInitialMode}
        initialFile={droppedFile}
        onInitialFileConsumed={() => setDroppedFile(null)}
      />

      <JobClipperDrawer
        open={clipperOpen}
        onOpenChange={setClipperOpen}
        onApplyJob={handleClippedJob}
        primaryActionLabel="Add to matches"
      />

      <AiAssistantDrawer
        open={sageOpen}
        onClose={() => setSageOpen(false)}
        content={primaryResume?.content ?? baseContent()}
        seriesId={primaryResume?.series || primaryResume?.template || "11"}
        initialPrompt={sagePrompt}
        onInitialPromptConsumed={() => setSagePrompt(null)}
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