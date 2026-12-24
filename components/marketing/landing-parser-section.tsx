"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  FileText,
  FileUp,
  Loader2,
  ScanSearch,
  ShieldCheck,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { AnimatedTabIndicator, ScrollReveal } from "@/components/magicui";
import { ICON_STROKE_WIDTH, UiIcon, UiMicroToken } from "@/components/ds/primitives";
import type { AtsXrayReport } from "@/lib/server/ats-xray";

const MAX_FILE_BYTES = 4 * 1024 * 1024;
const MIN_TEXT_CHARS = 40;
const MAX_TEXT_CHARS = 30_000;
const ALLOWED_EXTENSIONS = new Set(["pdf", "docx", "txt"]);

const SAMPLE_RESUME_TEXT = [
  "Maya Lindholm",
  "Senior Product Engineer",
  "maya.lindholm@example.com | (415) 555-0184 | Seattle, WA | linkedin.com/in/mayalindholm",
  "",
  "SUMMARY",
  "Full-stack product engineer with 7 years building TypeScript, React, Next.js, and PostgreSQL web applications for B2B SaaS teams. Focused on checkout reliability, search latency, and deterministic CI pipelines.",
  "",
  "EXPERIENCE",
  "Senior Software Engineer — Northstar Billing (2022 – Present)",
  "- Rebuilt subscription webhook processor in TypeScript and PostgreSQL, cutting failed renewal retries by 41% across 180K monthly invoices.",
  "- Led Next.js App Router migration for 12 customer-facing workflows, reducing median TTFB from 620ms to 210ms.",
  "- Partnered with Design to ship an accessible checkout drawer that lifted self-serve conversion by 14%.",
  "",
  "Software Engineer — Harbor Logistics (2019 – 2022)",
  "- Built real-time shipment tracking dashboard in React and Node.js serving 9,500 daily dispatchers.",
  "- Automated Playwright regression suite in GitHub Actions, lowering post-release hotfixes by 58%.",
  "",
  "EDUCATION",
  "B.S. in Computer Science — University of Washington (2019)",
  "",
  "SKILLS",
  "TypeScript, React, Next.js, Node.js, PostgreSQL, Prisma, Playwright, Docker, REST APIs, CI/CD",
].join("\n");

const PREVIEW_LINES = [
  "Maya Lindholm",
  "maya.lindholm@example.com | Seattle, WA",
  "EXPERIENCE",
  "Senior Software Engineer — Northstar Billing",
  "- Cut failed renewal retries by 41% across 180K invoices",
];

interface CoreSectionSpec {
  key: string;
  label: string;
  critical: boolean;
  sectionPattern: RegExp;
  fieldPattern?: RegExp;
}

const CORE_SECTIONS: CoreSectionSpec[] = [
  {
    key: "contact",
    label: "Contact",
    critical: true,
    sectionPattern: /contact|header|personal/i,
    fieldPattern: /email|phone|name|location|linkedin|contact/i,
  },
  {
    key: "summary",
    label: "Summary",
    critical: false,
    sectionPattern: /summary|objective|profile|about/i,
  },
  {
    key: "experience",
    label: "Experience",
    critical: true,
    sectionPattern: /experience|employment|work|career|history/i,
  },
  {
    key: "education",
    label: "Education",
    critical: false,
    sectionPattern: /education|academic|degree/i,
  },
  {
    key: "skills",
    label: "Skills",
    critical: true,
    sectionPattern: /skill|competenc|technolog|stack|tool/i,
  },
];

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(2) + " MB";
  return Math.max(1, Math.round(bytes / 1024)) + " KB";
}

function getFileExtension(name: string): string {
  const match = name.toLowerCase().match(/\.([^.]+)$/);
  return match ? match[1] : "";
}

function getHealthMeta(health: AtsXrayReport["parseHealth"]) {
  if (health === "healthy") {
    return { label: "Healthy", dotClass: "bg-[var(--ui-status-pass-dot)]", textClass: "text-[var(--ui-status-pass)]" };
  }
  if (health === "degraded") {
    return { label: "Degraded", dotClass: "bg-[var(--ui-status-warn-dot)]", textClass: "text-[var(--ui-status-warn)]" };
  }
  return { label: "Unreadable", dotClass: "bg-[var(--ui-status-fail-dot)]", textClass: "text-[var(--ui-status-fail)]" };
}

function evaluateCoreSections(report: AtsXrayReport) {
  const sections = report.detectedSections || [];
  const fields = report.detectedFields || [];
  return CORE_SECTIONS.map((spec) => {
    const matchedSection = sections.some((s) => spec.sectionPattern.test(s));
    const matchedField = spec.fieldPattern
      ? fields.some((f) => f.ok && spec.fieldPattern!.test(f.label))
      : false;
    return { ...spec, parsed: matchedSection || matchedField };
  });
}

export function LandingParserSection() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestIdRef = useRef(0);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [inputTab, setInputTab] = useState<"upload" | "paste">("upload");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [resumeText, setResumeText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<AtsXrayReport | null>(null);
  const [copiedRaw, setCopiedRaw] = useState(false);

  const cancelInFlight = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    requestIdRef.current += 1;
  }, []);

  useEffect(() => {
    return () => {
      cancelInFlight();
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, [cancelInFlight]);

  const handleTabChange = (nextTab: "upload" | "paste") => {
    if (nextTab === inputTab) return;
    cancelInFlight();
    setLoading(false);
    setError(null);
    setInputTab(nextTab);
  };

  const validateFile = (file: File | null): string | null => {
    if (!file) return "Please attach a PDF, DOCX, or TXT resume file.";
    if (file.size <= 0) return "Selected file is empty. Please choose a non-empty PDF, DOCX, or TXT file.";
    if (file.size > MAX_FILE_BYTES) {
      return "File exceeds the 4 MB limit. Please upload a PDF, DOCX, or TXT under 4 MB.";
    }
    const ext = getFileExtension(file.name);
    if (ext && !ALLOWED_EXTENSIONS.has(ext)) {
      return "Unsupported file format. Please upload a PDF, DOCX, or TXT resume.";
    }
    return null;
  };

  const handlePickFile = (file: File | null) => {
    if (!file) return;
    const msg = validateFile(file);
    if (msg) {
      setSelectedFile(null);
      setReport(null);
      setError(msg);
      return;
    }
    setError(null);
    setSelectedFile(file);
  };

  const beginRequest = () => {
    cancelInFlight();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const reqId = requestIdRef.current;
    setLoading(true);
    setError(null);
    setCopiedRaw(false);
    return { controller, reqId };
  };

  const runJsonScan = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (trimmed.length < MIN_TEXT_CHARS) {
      setReport(null);
      setError("Please paste at least 40 characters of resume text before running the parser.");
      return;
    }
    if (trimmed.length > MAX_TEXT_CHARS) {
      setReport(null);
      setError("Resume text exceeds the 30,000-character limit. Please shorten it and try again.");
      return;
    }

    const { controller, reqId } = beginRequest();
    try {
      const res = await fetch("/api/public/ats-xray", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: trimmed }),
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (reqId !== requestIdRef.current || controller.signal.aborted) return;
      if (!res.ok || !data?.report) {
        setReport(null);
        setError(typeof data?.error === "string" ? data.error : "Parser request failed (HTTP " + res.status + ").");
        return;
      }
      setReport(data.report as AtsXrayReport);
    } catch (err) {
      if (reqId !== requestIdRef.current || controller.signal.aborted) return;
      if (err instanceof Error && err.name === "AbortError") return;
      setReport(null);
      setError("Network error while contacting the parser. Please try again.");
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  };

  const runFileScan = async (file: File | null) => {
    const msg = validateFile(file);
    if (msg || !file) {
      setReport(null);
      setError(msg || "Please attach a PDF, DOCX, or TXT resume file.");
      return;
    }

    const { controller, reqId } = beginRequest();
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await fetch("/api/public/ats-xray", {
        method: "POST",
        body: form,
        signal: controller.signal,
      });
      const data = await res.json().catch(() => ({}));
      if (reqId !== requestIdRef.current || controller.signal.aborted) return;
      if (!res.ok || !data?.report) {
        setReport(null);
        setError(typeof data?.error === "string" ? data.error : "Parser request failed (HTTP " + res.status + ").");
        return;
      }
      setReport(data.report as AtsXrayReport);
    } catch (err) {
      if (reqId !== requestIdRef.current || controller.signal.aborted) return;
      if (err instanceof Error && err.name === "AbortError") return;
      setReport(null);
      setError("Network error while uploading your resume. Please try again.");
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  };

  const handleRunParser = () => {
    if (loading) return;
    if (inputTab === "upload") {
      void runFileScan(selectedFile);
    } else {
      void runJsonScan(resumeText);
    }
  };

  const handleTrySample = () => {
    if (loading) return;
    setInputTab("paste");
    setResumeText(SAMPLE_RESUME_TEXT);
    void runJsonScan(SAMPLE_RESUME_TEXT);
  };

  const handleReset = () => {
    cancelInFlight();
    setLoading(false);
    setError(null);
    setReport(null);
    setCopiedRaw(false);
  };

  const handleCopyRaw = async () => {
    if (!report?.rawExtractedText) return;
    try {
      await navigator.clipboard.writeText(report.rawExtractedText);
      setCopiedRaw(true);
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => setCopiedRaw(false), 2000);
    } catch {
      setCopiedRaw(false);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0] || null;
    handlePickFile(file);
  };

  const handleDropzoneKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      fileInputRef.current?.click();
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    handlePickFile(file);
    e.target.value = "";
  };

  const trimmedLength = resumeText.trim().length;
  const healthMeta = report ? getHealthMeta(report.parseHealth) : null;
  const sectionResults = report ? evaluateCoreSections(report) : [];
  const parsedCount = sectionResults.filter((s) => s.parsed).length;
  const rawLines = report ? report.rawExtractedText.split(/\r?\n/) : [];
  const linePadWidth = Math.max(2, String(rawLines.length).length);
  const topBlockers = report ? (report.topBlockers || []).slice(0, 3) : [];
  const detectedFields = report ? report.detectedFields || [] : [];

  return (
    <section
      id="parser-view"
      className="relative overflow-hidden py-16 sm:py-20 fnv-grain border-y border-[var(--fnv-hairline)]"
      style={{
        backgroundColor: "var(--fnv-ivory)",
        backgroundImage: [
          "radial-gradient(circle, rgba(29, 42, 34, 0.055) 1px, transparent 1.25px)",
          "radial-gradient(ellipse 68% 58% at 10% 12%, rgba(201, 215, 194, 0.62), transparent 68%)",
          "radial-gradient(ellipse 64% 56% at 92% 88%, rgba(247, 210, 188, 0.46), transparent 68%)",
          "radial-gradient(ellipse 60% 52% at 88% 14%, rgba(220, 230, 231, 0.55), transparent 66%)",
        ].join(", "),
        backgroundSize: "22px 22px, auto, auto, auto",
      }}
    >
      <div className="relative z-10 mx-auto max-w-[1160px] px-5">
        <div className="mx-auto max-w-[720px] text-center">
          <div className="fnv-mono text-[var(--fnv-sage600)]">ATS Parser View</div>
          <h2 className="mt-4 fnv-serif text-[34px] sm:text-5xl md:text-[54px] font-light leading-[1.08] sm:leading-[1.04] tracking-[-0.025em] text-[var(--fnv-ink)]">
            See exactly what an ATS reads — <em className="text-[var(--fnv-forest)]">line by line</em>.
          </h2>
          <p className="mt-4 text-[15px] sm:text-[16px] leading-[1.6] text-[var(--fnv-ink2)]">
            Free · No login required · Zero data stored before signup
          </p>
        </div>

        <ScrollReveal>
          <div
            className="mt-10 sm:mt-12 rounded-[26px] overflow-hidden fnv-glass2 grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[var(--fnv-hairline)]"
            style={{
              boxShadow:
                "inset 0 1px 0 rgba(255, 255, 255, 0.92), " +
                "0 28px 60px -28px rgba(29, 42, 34, 0.34), " +
                "0 8px 24px -12px rgba(29, 42, 34, 0.12)",
            }}
          >
            {/* Left Pane: Input Controls */}
            <div className="lg:col-span-5 min-w-0 bg-[rgba(255,253,248,0.58)] p-5 sm:p-7 flex flex-col justify-between gap-6">
              <div className="min-w-0">
                <div
                  role="tablist"
                  aria-label="Resume input mode"
                  className="flex items-center gap-6 border-b border-[var(--fnv-hairline)]"
                >
                  <button
                    type="button"
                    role="tab"
                    id="parser-tab-upload"
                    aria-selected={inputTab === "upload"}
                    aria-controls="parser-panel-upload"
                    onClick={() => handleTabChange("upload")}
                    className={cn(
                      "relative pb-3 text-[13.5px] font-medium transition-colors whitespace-nowrap",
                      inputTab === "upload"
                        ? "text-[var(--fnv-ink)]"
                        : "text-[var(--fnv-ink3)] hover:text-[var(--fnv-ink2)]"
                    )}
                  >
                    Upload PDF/DOCX/TXT
                    {inputTab === "upload" && (
                      <AnimatedTabIndicator className="absolute inset-x-0 -bottom-px bg-[var(--fnv-forest)]" />
                    )}
                  </button>
                  <button
                    type="button"
                    role="tab"
                    id="parser-tab-paste"
                    aria-selected={inputTab === "paste"}
                    aria-controls="parser-panel-paste"
                    onClick={() => handleTabChange("paste")}
                    className={cn(
                      "relative pb-3 text-[13.5px] font-medium transition-colors whitespace-nowrap",
                      inputTab === "paste"
                        ? "text-[var(--fnv-ink)]"
                        : "text-[var(--fnv-ink3)] hover:text-[var(--fnv-ink2)]"
                    )}
                  >
                    Paste Resume Text
                    {inputTab === "paste" && (
                      <AnimatedTabIndicator className="absolute inset-x-0 -bottom-px bg-[var(--fnv-forest)]" />
                    )}
                  </button>
                </div>

                {inputTab === "upload" ? (
                  <div
                    role="tabpanel"
                    id="parser-panel-upload"
                    aria-labelledby="parser-tab-upload"
                    className="mt-5"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,.docx,.txt"
                      className="sr-only"
                      aria-label="Choose a PDF, DOCX, or TXT resume file"
                      onChange={handleFileChange}
                    />
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => fileInputRef.current?.click()}
                      onKeyDown={handleDropzoneKeyDown}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragActive(true);
                      }}
                      onDragLeave={() => setDragActive(false)}
                      onDrop={handleDrop}
                      className={cn(
                        "rounded-2xl border border-dashed px-5 py-9 text-center cursor-pointer transition-colors shadow-[inset_0_2px_8px_rgba(29,42,34,0.04)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--fnv-forest)]/40",
                        dragActive
                          ? "border-[var(--fnv-forest)] bg-[rgba(224,232,218,0.8)]"
                          : "border-[var(--fnv-sage400)]/70 bg-[rgba(238,242,234,0.62)] hover:bg-[rgba(224,232,218,0.65)] hover:border-[var(--fnv-forest)]/60"
                      )}
                    >
                      <div className="mx-auto grid h-11 w-11 place-items-center rounded-xl border border-white/80 bg-white/85 shadow-sm">
                        <UiIcon icon={FileUp} className="h-5 w-5 text-[var(--fnv-forest)]" />
                      </div>
                      <p className="mt-3.5 text-[14px] font-medium text-[var(--fnv-ink)]">
                        Drop your resume here, or click to browse
                      </p>
                      <p className="mt-1 text-[12.5px] text-[var(--fnv-ink3)]">
                        PDF, DOCX, or TXT · Up to 4 MB
                      </p>
                    </div>

                    {selectedFile && (
                      <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-white/80 bg-white/80 px-3.5 py-2.5 shadow-sm min-w-0">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <UiIcon icon={FileText} className="h-4 w-4 shrink-0 text-[var(--fnv-forest)]" />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-medium text-[var(--fnv-ink)]">
                              {selectedFile.name}
                            </p>
                            <p className="ui-tnum text-[11.5px] text-[var(--fnv-ink3)]">
                              {formatFileSize(selectedFile.size)}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          aria-label="Remove selected file"
                          onClick={() => {
                            setSelectedFile(null);
                            setError(null);
                          }}
                          className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-[var(--fnv-ink3)] hover:bg-[var(--fnv-linen)] hover:text-[var(--fnv-ink)] transition-colors"
                        >
                          <UiIcon icon={X} className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    role="tabpanel"
                    id="parser-panel-paste"
                    aria-labelledby="parser-tab-paste"
                    className="mt-5"
                  >
                    <label htmlFor="landing-parser-textarea" className="sr-only">
                      Paste resume text
                    </label>
                    <textarea
                      id="landing-parser-textarea"
                      rows={8}
                      maxLength={MAX_TEXT_CHARS}
                      value={resumeText}
                      onChange={(e) => {
                        setResumeText(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder="Paste your plain resume text here (minimum 40 characters)..."
                      className="w-full resize-y rounded-2xl border border-[var(--fnv-sage400)]/55 bg-[rgba(238,242,234,0.48)] p-3.5 text-[13.5px] leading-[1.55] text-[var(--fnv-ink)] placeholder:text-[var(--fnv-ink3)] shadow-[inset_0_2px_8px_rgba(29,42,34,0.03)] focus:border-[var(--fnv-forest)] focus:bg-[var(--fnv-paper)] focus:outline-none focus:ring-2 focus:ring-[var(--fnv-forest)]/15"
                    />
                    <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px] text-[var(--fnv-ink3)]">
                      <span>Minimum 40 characters</span>
                      <span className="ui-tnum">
                        {trimmedLength.toLocaleString()} / {MAX_TEXT_CHARS.toLocaleString()}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleRunParser}
                    className="inline-flex items-center justify-center gap-2 rounded-full fnv-btn-primary px-5 py-2.5 text-[13.5px] font-medium disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {loading ? (
                      <Loader2
                        className="h-4 w-4 animate-spin motion-reduce:animate-none"
                        strokeWidth={ICON_STROKE_WIDTH}
                        aria-hidden="true"
                      />
                    ) : (
                      <UiIcon icon={ScanSearch} className="h-4 w-4" />
                    )}
                    <span>{loading ? "Parsing..." : "Run Live Parser"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={handleTrySample}
                    className="inline-flex items-center justify-center rounded-full fnv-btn-ghost px-4 py-2.5 text-[13.5px] font-medium disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    Try Sample Resume
                  </button>
                </div>

                <div className="flex items-start gap-2 pt-3 border-t border-[var(--fnv-hairline)] text-[12px] leading-[1.45] text-[var(--fnv-ink3)]">
                  <UiIcon icon={ShieldCheck} className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                  <span>Processed in memory only. Nothing is saved unless you create an account.</span>
                </div>
              </div>
            </div>

            {/* Right Pane: Live ATS Output */}
            <div className="lg:col-span-7 min-w-0 bg-[rgba(238,242,234,0.44)] flex flex-col justify-between">
              {loading ? (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center"
                >
                  <Loader2
                    className="h-6 w-6 animate-spin motion-reduce:animate-none text-[var(--fnv-forest)]"
                    strokeWidth={ICON_STROKE_WIDTH}
                    aria-hidden="true"
                  />
                  <p className="mt-3.5 text-[14px] font-medium text-[var(--fnv-ink)]">
                    Parsing resume stream line-by-line...
                  </p>
                  <p className="mt-1 text-[12.5px] text-[var(--fnv-ink3)]">
                    Checking extracted text, core sections, and column layout in memory.
                  </p>
                </div>
              ) : error ? (
                <div className="flex flex-1 flex-col justify-center p-5 sm:p-7">
                  <div
                    role="alert"
                    className="rounded-2xl border border-[var(--ui-status-fail)]/25 bg-[var(--ui-status-fail-soft)] p-5"
                  >
                    <div className="flex items-start gap-3">
                      <UiIcon
                        icon={AlertTriangle}
                        className="mt-0.5 h-4 w-4 shrink-0 text-[var(--ui-status-fail)]"
                      />
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-semibold text-[var(--ui-status-fail)]">
                          Could not run parser
                        </p>
                        <p className="mt-1 text-[13px] leading-[1.5] text-[var(--fnv-ink)]">{error}</p>
                        <div className="mt-4 flex flex-wrap items-center gap-2.5">
                          <button
                            type="button"
                            onClick={handleTrySample}
                            className="inline-flex items-center rounded-full fnv-btn-ghost px-3.5 py-1.5 text-[12.5px] font-medium"
                          >
                            Try Sample Resume
                          </button>
                          <button
                            type="button"
                            onClick={() => setError(null)}
                            className="text-[12.5px] font-medium text-[var(--fnv-ink2)] underline underline-offset-4 hover:text-[var(--fnv-ink)]"
                          >
                            Dismiss
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              ) : report && healthMeta ? (
                <div className="flex flex-1 flex-col min-w-0">
                  {/* Top metadata strip */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 border-b border-[var(--fnv-hairline)] bg-[rgba(255,253,248,0.68)] px-5 py-4 sm:px-6">
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--fnv-ink3)]">
                        Parse Health
                      </div>
                      <div className={cn("mt-1 inline-flex items-center gap-1.5 text-[14px] font-semibold", healthMeta.textClass)}>
                        <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", healthMeta.dotClass)} aria-hidden="true" />
                        <span>{healthMeta.label}</span>
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--fnv-ink3)]">
                        Parse Rate
                      </div>
                      <div className="ui-tnum mt-1 text-[14px] font-semibold text-[var(--fnv-ink)]">
                        {Math.round(report.parseRate)}%
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--fnv-ink3)]">
                        Words
                      </div>
                      <div className="ui-tnum mt-1 text-[14px] font-semibold text-[var(--fnv-ink)]">
                        {report.wordCount.toLocaleString()}
                      </div>
                    </div>
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--fnv-ink3)]">
                        Est. Pages
                      </div>
                      <div className="ui-tnum mt-1 text-[14px] font-semibold text-[var(--fnv-ink)]">
                        {report.estimatedPages}
                      </div>
                    </div>
                  </div>

                  {/* Structural risk flags */}
                  {(report.scannedPdfLikely || report.multiColumnRisk) && (
                    <div className="border-b border-[var(--fnv-hairline)] divide-y divide-[var(--fnv-hairline)]">
                      {report.scannedPdfLikely && (
                        <div className="flex items-start gap-2.5 bg-[var(--ui-status-fail-soft)]/70 px-5 py-2.5 sm:px-6 text-[12.5px] text-[var(--fnv-ink)]">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--ui-status-fail-dot)]" aria-hidden="true" />
                          <span>
                            <strong className="font-semibold text-[var(--ui-status-fail)]">Scanned PDF likely:</strong>{" "}
                            Very little selectable text was found. Export a vector PDF or DOCX with live text.
                          </span>
                        </div>
                      )}
                      {report.multiColumnRisk && (
                        <div className="flex items-start gap-2.5 bg-[var(--ui-status-warn-soft)]/80 px-5 py-2.5 sm:px-6 text-[12.5px] text-[var(--fnv-ink)]">
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--ui-status-warn-dot)]" aria-hidden="true" />
                          <span>
                            <strong className="font-semibold text-[var(--ui-status-warn)]">Multi-column reading risk:</strong>{" "}
                            Wide horizontal spacing may scramble line order in older parsers.
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Parsed vs. Missing/Lost Sections Strip */}
                  <div className="border-b border-[var(--fnv-hairline)] px-5 py-3.5 sm:px-6">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11.5px] font-medium uppercase tracking-[0.04em] text-[var(--fnv-ink3)]">
                        Parsed vs. Missing Sections
                      </span>
                      <span className="ui-tnum text-[12px] text-[var(--fnv-ink2)]">
                        {parsedCount} of {CORE_SECTIONS.length} detected
                      </span>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-[12.5px]">
                      {sectionResults.map((sec) => {
                        const dotClass = sec.parsed
                          ? "bg-[var(--ui-status-pass-dot)]"
                          : sec.critical
                            ? "bg-[var(--ui-status-fail-dot)]"
                            : "bg-[var(--ui-status-warn-dot)]";
                        const statusLabel = sec.parsed ? "Parsed" : "Not detected";
                        return (
                          <div key={sec.key} className="inline-flex items-center gap-1.5">
                            <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", dotClass)} aria-hidden="true" />
                            <span className="font-medium text-[var(--fnv-ink)]">{sec.label}</span>
                            <span className="text-[var(--fnv-ink3)]">{statusLabel}</span>
                          </div>
                        );
                      })}
                    </div>
                    {detectedFields.length > 0 && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        {detectedFields.slice(0, 6).map((field) => (
                          <UiMicroToken key={field.label} className="gap-1.5 text-[var(--fnv-ink2)]">
                            <span
                              className={cn(
                                "h-1.5 w-1.5 shrink-0 rounded-full",
                                field.ok ? "bg-[var(--ui-status-pass-dot)]" : "bg-[var(--ui-status-warn-dot)]"
                              )}
                              aria-hidden="true"
                            />
                            <span>{field.label}</span>
                          </UiMicroToken>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Line-by-Line ATS Stream */}
                  <div className="border-b border-[var(--fnv-hairline)] p-4 sm:p-5 min-w-0">
                    <div className="mb-2 flex items-center justify-between gap-2 px-0.5">
                      <span className="ui-tnum text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--fnv-ink3)]">
                        Extracted Line Stream ({rawLines.length})
                      </span>
                      <button
                        type="button"
                        onClick={handleReset}
                        className="text-[12px] font-medium text-[var(--fnv-ink3)] hover:text-[var(--fnv-ink)] transition-colors"
                      >
                        Reset
                      </button>
                    </div>
                    <div className="bg-[#16221b] text-[#e7eee9] rounded-[18px] shadow-[0_18px_36px_-18px_rgba(22,34,27,0.55)] border border-white/10 overflow-hidden">
                      <div className="bg-[#1d2c23] border-b border-white/10 px-3.5 py-2 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="inline-flex items-center gap-1.5 shrink-0" aria-hidden="true">
                            <span className="h-2 w-2 rounded-full bg-[#5b7163]" />
                            <span className="h-2 w-2 rounded-full bg-[#738c7c]" />
                            <span className="h-2 w-2 rounded-full bg-[#92ab9b]" />
                          </span>
                          <span className="truncate font-mono text-[10.5px] tracking-[0.04em] text-[#a9bdb0]">
                            ATS_PLAIN_TEXT_STREAM · UTF-8
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleCopyRaw()}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-0.5 text-[11.5px] font-medium text-[#d4e1d8] hover:bg-white/10 hover:text-white transition-colors"
                        >
                          <UiIcon icon={copiedRaw ? Check : Copy} className="h-3.5 w-3.5" />
                          <span>{copiedRaw ? "Copied" : "Copy Raw Text"}</span>
                        </button>
                      </div>
                      <div className="max-h-[300px] overflow-auto">
                        {report.rawExtractedText.trim().length === 0 ? (
                          <p className="px-5 py-6 text-[13px] italic text-[#93aa9b]">
                            No readable text could be extracted from this file.
                          </p>
                        ) : (
                          <div className="py-2.5 font-mono text-[12px] leading-[1.65]">
                            {rawLines.map((line, idx) => (
                              <div key={idx} className="flex items-start gap-3 px-4 py-0.5 hover:bg-white/[0.04]">
                                <span
                                  aria-hidden="true"
                                  className="ui-tnum w-7 shrink-0 select-none text-right text-[11px] text-[#7c9484]"
                                >
                                  {String(idx + 1).padStart(linePadWidth, "0")}
                                </span>
                                <span className="min-w-0 flex-1 whitespace-pre-wrap break-words text-[#edf2ee]">
                                  {line.length > 0 ? line : " "}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Top Parse Blockers */}
                  {topBlockers.length > 0 && (
                    <div className="border-b border-[var(--fnv-hairline)] px-5 py-3 sm:px-6">
                      <div className="text-[11.5px] font-medium uppercase tracking-[0.04em] text-[var(--fnv-ink3)]">
                        Top Parse Blockers
                      </div>
                      <ul className="mt-1.5 divide-y divide-[var(--fnv-hairline)]">
                        {topBlockers.map((blocker) => (
                          <li key={blocker.code} className="flex items-start gap-2.5 py-2 text-[12.5px]">
                            <span
                              className={cn(
                                "mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full",
                                blocker.severity === "error"
                                  ? "bg-[var(--ui-status-fail-dot)]"
                                  : "bg-[var(--ui-status-warn-dot)]"
                              )}
                              aria-hidden="true"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-medium text-[var(--fnv-ink)]">{blocker.title}</span>
                                {blocker.section && <UiMicroToken>{blocker.section}</UiMicroToken>}
                              </div>
                              <p className="mt-0.5 text-[12px] leading-[1.45] text-[var(--fnv-ink2)]">
                                {blocker.message}
                              </p>
                            </div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Action Footer */}
                  <div className="mt-auto flex flex-wrap items-center justify-between gap-3 bg-[rgba(255,253,248,0.68)] px-5 py-3.5 sm:px-6 text-[13px]">
                    <Link
                      href="/ats-xray"
                      className="inline-flex items-center gap-1.5 font-medium text-[var(--fnv-forest)] hover:text-[var(--fnv-forest2)] transition-colors"
                    >
                      <span>Open full ATS X-Ray + Job Match</span>
                      <UiIcon icon={ArrowRight} className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                      href="/try"
                      className="inline-flex items-center gap-1.5 font-medium text-[var(--fnv-ink2)] hover:text-[var(--fnv-ink)] transition-colors"
                    >
                      <span>Fix in Resume Studio</span>
                      <UiIcon icon={ArrowRight} className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              ) : (
                /* Empty State: Alive Preview */
                <div className="flex flex-1 flex-col justify-between min-w-0">
                  <div className="border-b border-[var(--fnv-hairline)] bg-[rgba(255,253,248,0.68)] px-5 py-3.5 sm:px-6 flex flex-wrap items-center justify-between gap-2">
                    <span className="fnv-mono text-[11px] text-[var(--fnv-sage600)]">
                      Preview · What the ATS parser checks
                    </span>
                    <button
                      type="button"
                      onClick={handleTrySample}
                      className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[var(--fnv-forest)] hover:text-[var(--fnv-forest2)] transition-colors"
                    >
                      <span>Run Sample Resume</span>
                      <UiIcon icon={ArrowRight} className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="p-5 sm:p-6 space-y-5 min-w-0">
                    <div>
                      <p className="text-[12px] font-medium text-[var(--fnv-ink2)]">
                        Sample extracted stream
                      </p>
                      <div className="mt-2.5 bg-[#16221b] text-[#e7eee9] rounded-[18px] shadow-[0_18px_36px_-18px_rgba(22,34,27,0.55)] border border-white/10 overflow-hidden">
                        <div className="bg-[#1d2c23] border-b border-white/10 px-3.5 py-2 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="inline-flex items-center gap-1.5 shrink-0" aria-hidden="true">
                              <span className="h-2 w-2 rounded-full bg-[#5b7163]" />
                              <span className="h-2 w-2 rounded-full bg-[#738c7c]" />
                              <span className="h-2 w-2 rounded-full bg-[#92ab9b]" />
                            </span>
                            <span className="truncate font-mono text-[10.5px] tracking-[0.04em] text-[#a9bdb0]">
                              ATS_PLAIN_TEXT_STREAM · UTF-8
                            </span>
                          </div>
                          <span className="shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.05em] text-[#a9bdb0] bg-white/[0.07]">
                            Preview
                          </span>
                        </div>
                        <div className="overflow-x-auto py-2.5 font-mono text-[12px] leading-[1.65]">
                          {PREVIEW_LINES.map((line, idx) => (
                            <div key={idx} className="flex items-start gap-3 px-3.5 py-0.5">
                              <span
                                aria-hidden="true"
                                className="ui-tnum w-5 shrink-0 select-none text-right text-[11px] text-[#7c9484]"
                              >
                                {String(idx + 1).padStart(2, "0")}
                              </span>
                              <span className="min-w-0 break-words text-[#edf2ee]">{line}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <p className="text-[12px] font-medium text-[var(--fnv-ink2)]">
                        Core sections &amp; structure checked on every run
                      </p>
                      <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-2 text-[12.5px] text-[var(--fnv-ink2)]">
                        {CORE_SECTIONS.map((sec) => (
                          <div key={sec.key} className="inline-flex items-center gap-1.5">
                            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fnv-sage400)]" aria-hidden="true" />
                            <span>{sec.label}</span>
                          </div>
                        ))}
                        <div className="inline-flex items-center gap-1.5">
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--fnv-sage400)]" aria-hidden="true" />
                          <span>Scanned PDF &amp; multi-column risk</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-[var(--fnv-hairline)] bg-[rgba(255,253,248,0.68)] px-5 py-3.5 sm:px-6 text-[12.5px] text-[var(--fnv-ink3)]">
                    No fake scores, no blurred locks — upload a file or paste text on the left to inspect your real parser output.
                  </div>
                </div>
              )}
            </div>
          </div>
        </ScrollReveal>
      </div>
    </section>
  );
}
