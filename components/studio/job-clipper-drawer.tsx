"use client";

import React, { useRef, useState } from "react";
import { toast } from "sonner";
import {
  apiClipJob,
  apiParseJobText,
  JobClipFallbackError,
  type ParsedJobPosting,
} from "@/lib/api/ai-client";
import { ResponsiveModal, Field } from "@/components/shared";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Link2,
  FileText,
  Loader2,
  CheckCircle2,
  Info,
  Sparkles,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import { cn, pluralize } from "@/lib/utils";

export interface ClippedJobPayload {
  job: ParsedJobPosting;
  sourceUrl: string | null;
  rawText: string;
}

export const SAMPLE_EXAMPLE_JOB = {
  title: "Senior Product Designer",
  company: "Northstar Labs",
  description: [
    "Lead end-to-end UX and UI design for our B2B workflow platform across web and mobile.",
    "Partner with product managers and engineers to ship accessible, responsive design systems in Figma.",
    "Run user research interviews, usability testing, and turn findings into measurable roadmap improvements.",
    "Define core metrics for activation and retention, improving onboarding completion through iterative testing.",
    "Requirements: 5+ years in product design, shipped SaaS portfolio, Figma expertise, and clear stakeholder communication.",
  ].join("\n"),
};

export function JobClipperDrawer({
  open,
  onOpenChange,
  onApplyJob,
  defaultTab = "paste",
  primaryActionLabel = "Use this job",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApplyJob: (payload: ClippedJobPayload) => void;
  primaryActionLabel?: string;
  defaultTab?: "url" | "paste";
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [tab, setTab] = useState<"url" | "paste">(defaultTab);
  const [url, setUrl] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [titleHint, setTitleHint] = useState("");
  const [companyHint, setCompanyHint] = useState("");
  const [busy, setBusy] = useState(false);

  // Calm guidance banner when an unsupported/closed board (e.g., LinkedIn/Indeed) returns 422 CLOSED_BOARD
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);
  const [parsedResult, setParsedResult] = useState<ClippedJobPayload | null>(null);

  const resetAll = () => {
    setBusy(false);
    setFallbackNotice(null);
    setParsedResult(null);
    setTab(defaultTab);
  };

  const handleOpenChange = (next: boolean) => {
    if (!next) resetAll();
    onOpenChange(next);
  };

  const buildStructuredRawText = (job: ParsedJobPosting, fallbackRaw: string): string => {
    if (fallbackRaw.trim().length >= 40) return fallbackRaw.trim();
    const parts = [
      job.title && `Role: ${job.title}`,
      job.company && `Company: ${job.company}`,
      job.location && `Location: ${job.location}`,
      job.summary && job.summary,
      job.requiredSkills.length > 0 && `Required Skills: ${job.requiredSkills.join(", ")}`,
      job.preferredSkills.length > 0 && `Preferred Skills: ${job.preferredSkills.join(", ")}`,
      job.responsibilities.length > 0 && `Responsibilities:\n- ${job.responsibilities.join("\n- ")}`,
      job.qualifications.length > 0 && `Qualifications:\n- ${job.qualifications.join("\n- ")}`,
    ].filter(Boolean);
    return parts.join("\n\n");
  };

  const handleClipUrl = async () => {
    const cleanUrl = url.trim();
    if (!cleanUrl) {
      toast.info("Enter an open ATS job URL (Greenhouse, Lever, Ashby, Workable, or SmartRecruiters).");
      return;
    }
    setBusy(true);
    setFallbackNotice(null);
    try {
      const res = await apiClipJob({
        url: cleanUrl,
        title: titleHint.trim() || undefined,
        company: companyHint.trim() || undefined,
        source: "web",
      });
      setParsedResult({
        job: res.job,
        sourceUrl: res.sourceUrl || cleanUrl,
        rawText: buildStructuredRawText(res.job, ""),
      });
      toast.success(`Clipped "${res.job.title || "Job posting"}"`);
    } catch (err: any) {
      if (err instanceof JobClipFallbackError && err.fallbackToText) {
        // Calm, non-error transition to Paste Text tab (never show raw red error for CLOSED_BOARD)
        setFallbackNotice(
          "This site blocks automated link reading (like LinkedIn or Indeed). Copy the job posting text (Ctrl+A → Ctrl+C) and paste it below — we kept your URL attached."
        );
        setTab("paste");
        setTimeout(() => textareaRef.current?.focus(), 60);
      } else {
        setFallbackNotice(
          "We couldn't fetch that link automatically. Paste the job description text below and we'll extract every requirement cleanly."
        );
        setTab("paste");
        setTimeout(() => textareaRef.current?.focus(), 60);
      }
    } finally {
      setBusy(false);
    }
  };

  const handleParseText = async () => {
    const clean = pasteText.trim();
    if (clean.length < 20) {
      toast.info("Paste at least a few sentences of the job description first.");
      return;
    }
    setBusy(true);
    try {
      const res = await apiParseJobText({
        text: clean,
        sourceUrl: url.trim() || undefined,
        jobTitle: titleHint.trim() || undefined,
        company: companyHint.trim() || undefined,
      });
      setParsedResult({
        job: res.job,
        sourceUrl: res.sourceUrl || (url.trim() || null),
        rawText: clean,
      });
      toast.success(`Extracted ${pluralize(res.job.requiredSkills.length, "key skill")}`);
    } catch (err: any) {
      toast.error(err?.message || "Could not parse the pasted job description");
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = () => {
    if (!parsedResult) return;
    onApplyJob(parsedResult);
    handleOpenChange(false);
  };

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={handleOpenChange}
      wide
      title={parsedResult ? "Review Extracted Job Details" : "Clip or Paste Job Posting"}
      description={
        parsedResult
          ? "Verify the structured role details and skills extracted from the posting."
          : "Paste an open ATS link (Greenhouse, Lever, Ashby, Workable, SmartRecruiters) or paste raw job text from any board."
      }
      footer={
        parsedResult ? (
          <div className="flex w-full flex-wrap items-center justify-between gap-2">
            <Button
              type="button"
              variant="outline"
              className="rounded-full"
              onClick={() => setParsedResult(null)}
            >
              <RotateCcw className="mr-1.5 h-3.5 w-3.5" /> Parse another
            </Button>
            <Button type="button" onClick={handleConfirm}>
              {primaryActionLabel} <ArrowRight className="ml-1.5 h-4 w-4" />
            </Button>
          </div>
        ) : undefined
      }
    >
      {!parsedResult ? (
        <div className="space-y-4">
          {/* Mode Toggle */}
          <div className="grid grid-cols-2 gap-1 rounded-full bg-muted p-1 text-xs">
            <button
              type="button"
              data-testid="job-clipper-tab-paste"
              onClick={() => setTab("paste")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-full py-2 font-medium transition-all cursor-pointer",
                tab === "paste" ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <FileText className="h-3.5 w-3.5" /> Paste Job Text
            </button>
            <button
              type="button"
              data-testid="job-clipper-tab-url"
              onClick={() => setTab("url")}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-full py-2 font-medium transition-all cursor-pointer",
                tab === "url" ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground"
              )}
            >
              <Link2 className="h-3.5 w-3.5" /> Open ATS Link
            </button>
          </div>

          {/* Calm guidance banner on 422 CLOSED_BOARD */}
          {fallbackNotice && (
            <div
              data-testid="job-clipper-fallback-notice"
              role="status"
              className="flex items-start gap-2.5 rounded-2xl border border-[#c9d7c2] bg-[#eef2ea] px-3.5 py-3 text-xs leading-relaxed text-[#2e4636]"
            >
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#56705a]" />
              <span>{fallbackNotice}</span>
            </div>
          )}

          {tab === "url" ? (
            <div className="space-y-3.5">
              <Field
                label="Job Posting URL"
                hint="Direct support for Greenhouse, Lever, Ashby, Workable & SmartRecruiters. LinkedIn/Indeed links smoothly switch to Paste."
              >
                <Input
                  type="url"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://boards.greenhouse.io/company/jobs/123456"
                  className="rounded-xl"
                />
              </Field>

              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Role title (optional)">
                  <Input
                    value={titleHint}
                    onChange={(e) => setTitleHint(e.target.value)}
                    placeholder="e.g. Senior Product Designer"
                    className="rounded-xl"
                  />
                </Field>
                <Field label="Company (optional)">
                  <Input
                    value={companyHint}
                    onChange={(e) => setCompanyHint(e.target.value)}
                    placeholder="e.g. Spotify"
                    className="rounded-xl"
                  />
                </Field>
              </div>

              <Button
                type="button"
                disabled={busy || !url.trim()}
                onClick={handleClipUrl}
                className="w-full rounded-full"
              >
                {busy ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Reading open ATS posting...
                  </>
                ) : (
                  <>
                    <Sparkles className="mr-2 h-4 w-4" /> Clip Job Posting
                  </>
                )}
              </Button>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Role title (optional)">
                  <Input
                    value={titleHint}
                    onChange={(e) => setTitleHint(e.target.value)}
                    placeholder="e.g. Senior Product Designer"
                    className="rounded-xl"
                  />
                </Field>
                <Field label="Company (optional)">
                  <Input
                    value={companyHint}
                    onChange={(e) => setCompanyHint(e.target.value)}
                    placeholder="e.g. Spotify"
                    className="rounded-xl"
                  />
                </Field>
              </div>

              <Field
                label="Job Description Text"
                hint="Paste directly from LinkedIn, Indeed, Glassdoor, or any company careers page."
              >
                <Textarea
                  ref={textareaRef}
                  rows={7}
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  placeholder="Paste the full job description, responsibilities, and qualifications here..."
                  className="rounded-xl text-xs leading-relaxed"
                />
              </Field>

              <div className="flex justify-end">
                <button
                  type="button"
                  data-testid="job-clipper-sample-btn"
                  onClick={() => {
                    setTitleHint(SAMPLE_EXAMPLE_JOB.title);
                    setCompanyHint(SAMPLE_EXAMPLE_JOB.company);
                    setPasteText(SAMPLE_EXAMPLE_JOB.description);
                  }}
                  className="text-[11px] font-medium text-[#2e4636] underline underline-offset-2 hover:opacity-75 cursor-pointer"
                >
                  Load example JD
                </button>
              </div>

              <Button
                type="button"
                disabled={busy || pasteText.trim().length < 20}
                onClick={handleParseText}
                className="w-full rounded-full"
              >
                {busy ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Extracting skills &amp; requirements...
                  </>
                ) : (
                  <>
                    <Sparkles className="mr-2 h-4 w-4" /> Parse Job Description
                  </>
                )}
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-2xl border border-sage-line bg-sage-mist/30 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                  <CheckCircle2 className="h-4 w-4" /> Structured posting ready
                </div>
                <h3 className="mt-1 font-serif text-xl text-foreground">
                  {parsedResult.job.title || "Untitled Role"}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {[
                    parsedResult.job.company,
                    parsedResult.job.location,
                    parsedResult.job.employmentType,
                    parsedResult.job.seniority,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "Extracted from job posting"}
                </p>
              </div>
              {parsedResult.sourceUrl && (
                <Badge variant="outline" className="max-w-[200px] truncate rounded-full text-[10px]">
                  {parsedResult.sourceUrl}
                </Badge>
              )}
            </div>
            {parsedResult.job.summary && (
              <p className="mt-3 text-xs leading-relaxed text-foreground/85">
                {parsedResult.job.summary}
              </p>
            )}
          </div>

          {parsedResult.job.requiredSkills.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-foreground">
                Required Skills ({parsedResult.job.requiredSkills.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {parsedResult.job.requiredSkills.map((sk) => (
                  <Badge
                    key={sk}
                    variant="secondary"
                    className="rounded-full bg-[#e0e8da] text-[11px] text-[#2e4636]"
                  >
                    {sk}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {parsedResult.job.preferredSkills.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-muted-foreground">
                Preferred / Nice-to-Have ({parsedResult.job.preferredSkills.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {parsedResult.job.preferredSkills.map((sk) => (
                  <Badge key={sk} variant="outline" className="rounded-full text-[11px]">
                    {sk}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {parsedResult.job.responsibilities.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-foreground">Key Responsibilities</div>
              <ul className="list-disc space-y-1 pl-4 text-xs text-muted-foreground">
                {parsedResult.job.responsibilities.slice(0, 5).map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </ResponsiveModal>
  );
}