"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  FileUp,
  Loader2,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { MarketingFooter } from "@/components/marketing/footer";
import { FarnaviTag } from "@/components/ds/primitives";
import { useStore } from "@/lib/store";
import { cn, pluralize } from "@/lib/utils";
import type { AtsXrayReport } from "@/lib/server/ats-xray";

export const XRAY_HANDOFF_STORAGE_KEY = "farnavi.xray.pendingHandoff";
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const MAX_HANDOFF_TEXT_CHARS = 30_000;

const SAMPLE_RESUME_TEXT = `Maya Lindholm
Senior Product Engineer
maya.lindholm@example.com | (415) 555-0184 | Seattle, WA | linkedin.com/in/mayalindholm

SUMMARY
Full-stack product engineer with 7 years building TypeScript, React, Next.js, and PostgreSQL web applications for B2B SaaS teams. Focused on checkout reliability, search latency, and deterministic CI pipelines.

EXPERIENCE
Senior Software Engineer — Northstar Billing (2022 – Present)
- Rebuilt subscription webhook processor in TypeScript and PostgreSQL, cutting failed renewal retries by 41% across 180K monthly invoices.
- Led Next.js App Router migration for 12 customer-facing workflows, reducing median TTFB from 620ms to 210ms.
- Partnered with Design to ship an accessible checkout drawer that lifted self-serve conversion by 14%.

Software Engineer — Harbor Logistics (2019 – 2022)
- Built real-time shipment tracking dashboard in React and Node.js serving 9,500 daily dispatchers.
- Automated Playwright regression suite in GitHub Actions, lowering post-release hotfixes by 58%.

EDUCATION
B.S. in Computer Science — University of Washington (2019)

SKILLS
TypeScript, React, Next.js, Node.js, PostgreSQL, Prisma, Playwright, Docker, REST APIs, CI/CD`;

const SAMPLE_JD_TEXT = `Senior Full-Stack Engineer
Requirements:
- 5+ years of production experience with TypeScript, React, Next.js, and PostgreSQL
- Experience designing reliable billing or webhook pipelines and automated CI/CD testing
- Familiarity with Docker, Redis, and Kubernetes is a plus`;

export function AtsXrayView() {
  const router = useRouter();
  const { authenticated } = useStore();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [inputTab, setInputTab] = useState<"upload" | "paste">("upload");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [resumeText, setResumeText] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [loading, setLoading] = useState(false);
  const [handoffBusy, setHandoffBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<AtsXrayReport | null>(null);
  const [copiedRaw, setCopiedRaw] = useState(false);

  const validateAndPickFile = (file: File | null) => {
    if (!file) return;
    if (file.size <= 0) {
      setError("Selected file is empty.");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError("File exceeds the 4 MB limit. Please upload a PDF, DOCX, or TXT under 4 MB.");
      return;
    }
    setError(null);
    setSelectedFile(file);
  };

  const runJsonScan = async (textToScan: string, jdToScan: string) => {
    const trimmed = textToScan.trim();
    if (trimmed.length < 40) {
      setError("Please paste at least 40 characters of resume text.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/public/ats-xray", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: trimmed,
          ...(jdToScan.trim().length > 0 ? { jobDescription: jdToScan.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.report) {
        setError(data?.error || `ATS X-Ray failed (HTTP ${res.status}).`);
        return;
      }
      setReport(data.report as AtsXrayReport);
    } catch {
      setError("Network error while running ATS X-Ray. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const runFileScan = async (file: File, jdToScan: string) => {
    setLoading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      if (jdToScan.trim().length > 0) {
        form.append("jobDescription", jdToScan.trim());
      }
      const res = await fetch("/api/public/ats-xray", {
        method: "POST",
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.report) {
        setError(data?.error || `ATS X-Ray failed (HTTP ${res.status}).`);
        return;
      }
      setReport(data.report as AtsXrayReport);
    } catch {
      setError("Network error while uploading file. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleRunScan = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (loading) return;
    if (inputTab === "upload") {
      if (!selectedFile) {
        setError("Attach a PDF, DOCX, or TXT resume — or try the One-Click Sample Resume.");
        return;
      }
      await runFileScan(selectedFile, jobDescription);
    } else {
      await runJsonScan(resumeText, jobDescription);
    }
  };

  const handleSampleScan = async () => {
    if (loading) return;
    setInputTab("paste");
    setSelectedFile(null);
    setResumeText(SAMPLE_RESUME_TEXT);
    setJobDescription(SAMPLE_JD_TEXT);
    await runJsonScan(SAMPLE_RESUME_TEXT, SAMPLE_JD_TEXT);
  };

  const handleCopyRawText = async () => {
    if (!report?.rawExtractedText) return;
    try {
      await navigator.clipboard.writeText(report.rawExtractedText);
      setCopiedRaw(true);
      toast.success("Copied raw ATS text");
      setTimeout(() => setCopiedRaw(false), 1800);
    } catch {
      toast.error("Could not copy to clipboard");
    }
  };

  const handleFixInStudio = async () => {
    if (!report || handoffBusy) return;
    setHandoffBusy(true);
    try {
      const rawToCarry = (
        inputTab === "paste" && resumeText.trim().length >= 40
          ? resumeText.trim()
          : report.rawExtractedText || resumeText.trim()
      ).slice(0, MAX_HANDOFF_TEXT_CHARS);

      const payload = {
        rawText: rawToCarry,
        fileName: report.fileName || selectedFile?.name || "ATS X-Ray Resume",
        jobDescription: jobDescription.trim().slice(0, 15_000),
        savedAt: Date.now(),
      };
      sessionStorage.setItem(XRAY_HANDOFF_STORAGE_KEY, JSON.stringify(payload));

      let isSignedIn = authenticated;
      if (!isSignedIn) {
        try {
          const meRes = await fetch("/api/auth/me", { credentials: "same-origin" });
          if (meRes.ok) {
            const meData = await meRes.json().catch(() => ({}));
            isSignedIn = Boolean(meData?.authenticated || meData?.user?.id);
          }
        } catch {
          isSignedIn = false;
        }
      }

      if (isSignedIn) {
        router.push("/documents?from=xray");
      } else {
        router.push("/login?next=%2Fdocuments%3Ffrom%3Dxray");
      }
    } catch {
      toast.error("Could not prepare Studio handoff. Please try again.");
      setHandoffBusy(false);
    }
  };

  const healthMeta =
    report?.parseHealth === "healthy"
      ? {
          label: "Healthy Parse",
          pillClass: "border-[#a1aba0] bg-[#e9f0ea] text-[#2e4636]",
          icon: CheckCircle2,
        }
      : report?.parseHealth === "degraded"
        ? {
            label: "Degraded Parse",
            pillClass: "border-[#d8c49b] bg-[#fbf5e6] text-[#7a5414]",
            icon: AlertTriangle,
          }
        : {
            label: "Unreadable by ATS",
            pillClass: "border-[#d9aba1] bg-[#fdf1ee] text-[#8f3d22]",
            icon: XCircle,
          };

  return (
    <div className="min-h-screen bg-[#f1efe9] text-[#202124]">
      <MarketingNavbar variant="page" />

      <main className="mx-auto max-w-[1160px] px-4 pt-24 pb-20 sm:px-6 sm:pt-28">
        {/* Hero Header */}
        <section className="mx-auto max-w-[780px] text-center">
          <div className="inline-flex items-center gap-2">
            <FarnaviTag>Zero-Login ATS Raw-Text X-Ray</FarnaviTag>
          </div>
          <h1 className="fnv-serif mt-4 text-[34px] leading-[1.12] tracking-[-0.02em] text-[#1d2a22] sm:text-[48px]">
            See the exact raw text ATS parsers read from your resume.
          </h1>
          <p className="mx-auto mt-4 max-w-[640px] text-[15px] leading-[1.6] text-[#4a5a4f] sm:text-[16.5px]">
            Upload a PDF, DOCX, or TXT — or click once to test a real sample. No account required,
            zero blurred blockers, zero fake 100% scores.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[12.5px] font-medium text-[#4a5a4f]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#2e4636]" />
              Zero login &amp; never stored on disk
            </span>
            <span className="inline-flex items-center gap-1.5">
              <ScanSearch className="h-4 w-4 text-[#2e4636]" />
              Detects scanned PDFs &amp; column scrambles
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-4 w-4 text-[#2e4636]" />
              100% unblurred diagnostics
            </span>
          </div>
        </section>

        {/* Main Workspace Grid */}
        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left: Input Island Card */}
          <form
            onSubmit={handleRunScan}
            className="rounded-[24px] border border-[#dad5cb] bg-white p-5 sm:p-6 lg:col-span-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-full border border-[#dad5cb] bg-[#f7f4ee] p-1">
                <button
                  type="button"
                  data-testid="xray-tab-upload"
                  onClick={() => {
                    setInputTab("upload");
                    setError(null);
                  }}
                  className={cn(
                    "rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors cursor-pointer",
                    inputTab === "upload"
                      ? "bg-[#2e4636] text-[#f7f4ee]"
                      : "text-[#4a5a4f] hover:text-[#1d2a22]"
                  )}
                >
                  Upload File
                </button>
                <button
                  type="button"
                  data-testid="xray-tab-paste"
                  onClick={() => {
                    setInputTab("paste");
                    setError(null);
                  }}
                  className={cn(
                    "rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors cursor-pointer",
                    inputTab === "paste"
                      ? "bg-[#2e4636] text-[#f7f4ee]"
                      : "text-[#4a5a4f] hover:text-[#1d2a22]"
                  )}
                >
                  Paste Text
                </button>
              </div>

              <button
                type="button"
                data-testid="xray-sample-btn"
                disabled={loading}
                onClick={handleSampleScan}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#c3cfc4] bg-[#f7f4ee] px-3.5 py-1.5 text-[12.5px] font-medium text-[#2e4636] transition-colors hover:bg-[#e9f0ea] cursor-pointer disabled:opacity-60"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>One-Click Sample Resume</span>
              </button>
            </div>

            {inputTab === "upload" ? (
              <div className="mt-4">
                <input
                  ref={fileInputRef}
                  data-testid="xray-file-input"
                  type="file"
                  accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                  className="hidden"
                  onChange={(e) => validateAndPickFile(e.target.files?.[0] || null)}
                />
                <div
                  role="button"
                  tabIndex={0}
                  onClick={() => fileInputRef.current?.click()}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    validateAndPickFile(e.dataTransfer.files?.[0] || null);
                  }}
                  className={cn(
                    "flex flex-col items-center justify-center rounded-[18px] border-2 border-dashed px-4 py-8 text-center transition-colors cursor-pointer",
                    dragActive
                      ? "border-[#2e4636] bg-[#eef3ee]"
                      : "border-[#c3cfc4] bg-[#f7f4ee]/70 hover:border-[#2e4636]/60"
                  )}
                >
                  <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#c3cfc4] bg-white text-[#2e4636]">
                    <FileUp className="h-5 w-5" />
                  </div>
                  <p className="mt-3 text-[14px] font-medium text-[#1d2a22]">
                    Drop your PDF, DOCX, or TXT resume here
                  </p>
                  <p className="mt-1 text-[12px] text-[#5c6b60]">
                    or click to browse · Max 4 MB · Magic-byte verified
                  </p>
                </div>

                {selectedFile && (
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-[14px] border border-[#c3cfc4] bg-[#f7f4ee] px-3.5 py-2.5 text-[12.5px] text-[#1d2a22]">
                    <div className="flex min-w-0 items-center gap-2">
                      <FileText className="h-4 w-4 shrink-0 text-[#2e4636]" />
                      <span className="truncate font-medium">{selectedFile.name}</span>
                      <span className="shrink-0 text-[#5c6b60]">
                        ({Math.max(1, Math.round(selectedFile.size / 1024))} KB)
                      </span>
                    </div>
                    <button
                      type="button"
                      aria-label="Remove selected file"
                      onClick={() => {
                        setSelectedFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                      className="rounded-full p-1 text-[#5c6b60] hover:bg-white hover:text-[#1d2a22] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4">
                <label
                  htmlFor="xray-text-input"
                  className="mb-1.5 block text-[12.5px] font-semibold text-[#1d2a22]"
                >
                  Resume Text
                </label>
                <textarea
                  id="xray-text-input"
                  data-testid="xray-text-input"
                  rows={10}
                  value={resumeText}
                  onChange={(e) => setResumeText(e.target.value)}
                  placeholder="Paste your plain resume text here (at least 40 characters)..."
                  className="w-full rounded-[16px] border border-[#dad5cb] bg-[#f7f4ee]/60 p-3.5 text-[13px] leading-relaxed text-[#1d2a22] placeholder:text-[#6f7d73] focus:border-[#2e4636] focus:bg-white focus:outline-none"
                />
              </div>
            )}

            <div className="mt-4">
              <label
                htmlFor="xray-jd-input"
                className="mb-1.5 flex items-center justify-between text-[12.5px] font-semibold text-[#1d2a22]"
              >
                <span>Target Job Description</span>
                <span className="font-normal text-[#6f7d73]">Optional</span>
              </label>
              <textarea
                id="xray-jd-input"
                data-testid="xray-jd-input"
                rows={4}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste a job description to compare matched vs. missing technical skills..."
                className="w-full rounded-[16px] border border-[#dad5cb] bg-[#f7f4ee]/60 p-3.5 text-[12.5px] leading-relaxed text-[#1d2a22] placeholder:text-[#6f7d73] focus:border-[#2e4636] focus:bg-white focus:outline-none"
              />
            </div>

            {error && (
              <div
                role="alert"
                data-testid="xray-error"
                className="mt-4 rounded-[14px] border border-[#d9aba1] bg-[#fdf1ee] px-3.5 py-2.5 text-[12.5px] text-[#8f3d22]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              data-testid="xray-run-btn"
              disabled={loading}
              className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#2e4636] px-5 text-[14px] font-medium text-[#f7f4ee] transition-colors hover:bg-[#23362a] cursor-pointer disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Running ATS X-Ray…</span>
                </>
              ) : (
                <>
                  <ScanSearch className="h-4 w-4" />
                  <span>Run Free ATS X-Ray</span>
                </>
              )}
            </button>

            <p className="mt-3 text-center text-[11.5px] text-[#5c6b60]">
              Want to compare plans?{" "}
              <Link href="/pricing" className="font-medium text-[#2e4636] underline underline-offset-2">
                See transparent pricing
              </Link>
              .
            </p>
          </form>

          {/* Right: Results Island Card */}
          <section className="rounded-[24px] border border-[#dad5cb] bg-white p-5 sm:p-6 lg:col-span-7">
            {!report ? (
              <div className="flex min-h-[420px] flex-col items-center justify-center text-center px-4 py-10">
                <div className="flex h-12 w-12 items-center justify-center rounded-full border border-[#c3cfc4] bg-[#f7f4ee] text-[#2e4636]">
                  <ScanSearch className="h-5 w-5" />
                </div>
                <h2 className="fnv-serif mt-4 text-[24px] text-[#1d2a22]">
                  Your unblurred ATS X-Ray appears here
                </h2>
                <p className="mt-2 max-w-[440px] text-[14px] leading-relaxed text-[#5c6b60]">
                  We parse your file exactly like a recruiter&apos;s ATS, flag scanned PDFs or
                  column scrambles, and display every single blocker in plain sight.
                </p>
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleSampleScan}
                  className="mt-5 inline-flex items-center gap-2 rounded-full border border-[#2e4636] bg-white px-5 py-2.5 text-[13px] font-medium text-[#2e4636] transition-colors hover:bg-[#f7f4ee] cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Try One-Click Sample Resume</span>
                </button>
              </div>
            ) : (
              <div data-testid="xray-results" className="space-y-6">
                {/* Top Status & Primary Studio Handoff */}
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#ece7de] pb-5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        data-testid="xray-parse-health"
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-semibold",
                          healthMeta.pillClass
                        )}
                      >
                        <healthMeta.icon className="h-3.5 w-3.5" />
                        <span>{healthMeta.label}</span>
                      </span>
                      <span className="fnv-mono rounded-full border border-[#dad5cb] bg-[#f7f4ee] px-2.5 py-1 text-[11px] text-[#4a5a4f]">
                        {report.sourceType.toUpperCase()} · {pluralize(report.wordCount, "word")} · ~{report.estimatedPages}p
                      </span>
                    </div>
                    <div className="mt-3 flex items-baseline gap-3">
                      <span
                        data-testid="xray-overall-score"
                        className="fnv-serif text-[42px] leading-none text-[#1d2a22]"
                      >
                        {report.overallScore}
                      </span>
                      <span className="text-[14px] text-[#5c6b60]">
                        / 100 · <strong className="font-semibold text-[#1d2a22]">{report.grade}</strong> ·{" "}
                        {report.parseRate}% ATS parse rate
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    data-testid="xray-fix-in-studio-btn"
                    disabled={handoffBusy}
                    onClick={handleFixInStudio}
                    className="inline-flex h-11 items-center gap-2 rounded-full bg-[#2e4636] px-5 text-[13.5px] font-medium text-[#f7f4ee] transition-colors hover:bg-[#23362a] cursor-pointer disabled:opacity-60"
                  >
                    {handoffBusy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Opening Studio…</span>
                      </>
                    ) : (
                      <>
                        <span>Fix Automatically in Studio</span>
                        <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </div>

                {/* Explicit Scanned PDF / Multi-Column Warnings */}
                {(report.scannedPdfLikely || report.multiColumnRisk) && (
                  <div className="space-y-2.5">
                    {report.scannedPdfLikely && (
                      <div
                        data-testid="xray-scanned-warning"
                        className="flex items-start gap-2.5 rounded-[16px] border border-[#d9aba1] bg-[#fdf1ee] p-3.5 text-[13px] text-[#8f3d22]"
                      >
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <div>
                          <div className="font-semibold">Scanned / Image-Only PDF Detected</div>
                          <p className="mt-0.5 text-[12.5px]">
                            Standard ATS parsers extracted almost no selectable text from this PDF.
                            Export a real text-layer PDF or rebuild in Farnavi Studio.
                          </p>
                        </div>
                      </div>
                    )}
                    {report.multiColumnRisk && (
                      <div
                        data-testid="xray-multicolumn-warning"
                        className="flex items-start gap-2.5 rounded-[16px] border border-[#d8c49b] bg-[#fbf5e6] p-3.5 text-[13px] text-[#7a5414]"
                      >
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        <div>
                          <div className="font-semibold">Multi-Column Reading-Order Risk</div>
                          <p className="mt-0.5 text-[12.5px]">
                            Wide horizontal spacing was detected without clean experience blocks.
                            Legacy ATS parsers may merge side-by-side columns into one line.
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 4 Real Subscores */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" data-testid="xray-subscores">
                  {[
                    { label: "ATS Parse", value: report.subscores.ats },
                    { label: "Impact", value: report.subscores.impact },
                    { label: "Language", value: report.subscores.language },
                    { label: "Recruiter", value: report.subscores.recruiter },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className="rounded-[16px] border border-[#dad5cb] bg-[#f7f4ee]/70 p-3.5"
                    >
                      <div className="text-[11.5px] font-medium text-[#5c6b60]">{item.label}</div>
                      <div className="fnv-serif mt-1 text-[26px] leading-none text-[#1d2a22]">
                        {item.value}
                        <span className="fnv-sans text-[12px] text-[#6f7d73]">/100</span>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Detected Fields & Sections */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-[18px] border border-[#dad5cb] bg-[#f7f4ee]/50 p-4">
                    <h3 className="text-[12.5px] font-semibold text-[#1d2a22]">
                      Detected Contact &amp; Structure
                    </h3>
                    <ul className="mt-2.5 space-y-2 text-[12.5px]">
                      {report.detectedFields.map((f) => (
                        <li key={f.label} className="flex items-start justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[#4a5a4f]">
                            {f.ok ? (
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#2e4636]" />
                            ) : (
                              <XCircle className="h-3.5 w-3.5 shrink-0 text-[#9c4c33]" />
                            )}
                            <span>{f.label}</span>
                          </span>
                          <span className="max-w-[180px] truncate text-right font-medium text-[#1d2a22]">
                            {f.value}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-[18px] border border-[#dad5cb] bg-[#f7f4ee]/50 p-4">
                    <h3 className="text-[12.5px] font-semibold text-[#1d2a22]">
                      Detected Sections ({report.detectedSections.length})
                    </h3>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      {report.detectedSections.length > 0 ? (
                        report.detectedSections.map((sec) => (
                          <span
                            key={sec}
                            className="rounded-full border border-[#c3cfc4] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#2e4636]"
                          >
                            {sec}
                          </span>
                        ))
                      ) : (
                        <span className="text-[12.5px] text-[#8f3d22]">
                          No standard ATS section headings detected.
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Unblurred Top Blockers */}
                <div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-[14px] font-semibold text-[#1d2a22]">
                      Top ATS &amp; Recruiter Blockers ({report.topBlockers.length})
                    </h3>
                    <span className="text-[11.5px] font-medium text-[#2e4636]">
                      100% unblurred
                    </span>
                  </div>
                  {report.topBlockers.length === 0 ? (
                    <div className="mt-2.5 rounded-[16px] border border-[#c3cfc4] bg-[#eef3ee] p-3.5 text-[13px] text-[#2e4636]">
                      No major ATS or formatting blockers found in this scan.
                    </div>
                  ) : (
                    <ul className="mt-2.5 space-y-2.5" data-testid="xray-blockers">
                      {report.topBlockers.map((b) => (
                        <li
                          key={b.code}
                          className="rounded-[16px] border border-[#dad5cb] bg-[#f7f4ee]/60 p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[13px] font-semibold text-[#1d2a22]">
                              {b.title}
                            </span>
                            <span
                              className={cn(
                                "rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
                                b.severity === "error"
                                  ? "bg-[#fdf1ee] text-[#8f3d22]"
                                  : "bg-[#fbf5e6] text-[#7a5414]"
                              )}
                            >
                              {b.severity === "error" ? "Blocker" : "Warning"} · -{b.impactPoints} pts
                            </span>
                          </div>
                          <p className="mt-1 text-[12.5px] leading-relaxed text-[#4a5a4f]">
                            {b.message}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Optional Job Description Match */}
                {report.jobMatch && (
                  <div
                    data-testid="xray-job-match"
                    className="rounded-[18px] border border-[#c3cfc4] bg-[#f7f4ee]/70 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-[13.5px] font-semibold text-[#1d2a22]">
                        Job Description Keyword Match
                      </h3>
                      <span className="fnv-mono rounded-full bg-[#2e4636] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#f7f4ee]">
                        {report.jobMatch.matchScore}% match
                      </span>
                    </div>
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <div className="text-[11.5px] font-semibold text-[#2e4636]">
                          Matched Skills ({report.jobMatch.matchedHard.length})
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {report.jobMatch.matchedHard.slice(0, 12).map((kw) => (
                            <span
                              key={kw}
                              className="rounded-full border border-[#c3cfc4] bg-white px-2.5 py-0.5 text-[11.5px] text-[#2e4636]"
                            >
                              {kw}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11.5px] font-semibold text-[#8f3d22]">
                          Missing from Resume ({report.jobMatch.missingHard.length})
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {report.jobMatch.missingHard.slice(0, 12).map((kw) => (
                            <span
                              key={kw}
                              className="rounded-full border border-[#d9aba1] bg-[#fdf1ee] px-2.5 py-0.5 text-[11.5px] text-[#8f3d22]"
                            >
                              {kw}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Raw Extracted ATS Reading-Order Text (Strictly Escaped Plain Text) */}
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-[14px] font-semibold text-[#1d2a22]">
                        Raw Extracted ATS Reading-Order Text
                      </h3>
                      <p className="text-[12px] text-[#5c6b60]">
                        Exact plain-text stream parsed top-to-bottom (strictly escaped).
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleCopyRawText}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#dad5cb] bg-[#f7f4ee] px-3 py-1.5 text-[12px] font-medium text-[#1d2a22] hover:bg-[#ece7de] cursor-pointer"
                    >
                      {copiedRaw ? <Check className="h-3.5 w-3.5 text-[#2e4636]" /> : <Copy className="h-3.5 w-3.5" />}
                      <span>{copiedRaw ? "Copied" : "Copy Raw Text"}</span>
                    </button>
                  </div>
                  <pre
                    data-testid="xray-raw-text"
                    className="font-mono mt-2.5 max-h-[320px] overflow-auto whitespace-pre-wrap break-words rounded-[16px] border border-[#dad5cb] bg-[#f7f4ee] p-4 text-[12px] leading-[1.6] text-[#1d2a22]"
                  >
                    {report.rawExtractedText}
                  </pre>
                </div>
              </div>
            )}
          </section>
        </div>
      </main>

      <MarketingFooter variant="compact" />
    </div>
  );
}
