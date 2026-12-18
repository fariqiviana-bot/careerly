"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileText,
  FileUp,
  Loader2,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  XCircle,
} from "lucide-react";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { MarketingFooter } from "@/components/marketing/footer";
import { FarnaviTag } from "@/components/ds/primitives";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import type { AtsXrayReport } from "@/lib/server/ats-xray";
import { XRAY_HANDOFF_STORAGE_KEY } from "@/components/marketing/ats-xray-view";

const SAMPLE_CHECKER_RESUME = `Jordan Patel
Senior Product Designer
jordan.patel@example.com | (646) 555-0148 | New York, NY

SUMMARY
Product designer with 6 years building B2B SaaS design systems, Figma component libraries, and accessible checkout flows.

EXPERIENCE
Senior Product Designer — Cedar Analytics (2022 - Present)
- Led design system unification across 18 enterprise views in Figma, cutting engineering handoff revisions by 38%.
- Ran 34 moderated user research interviews to redesign onboarding, lifting activation by 19%.

Product Designer — Latticework Studio (2020 - 2022)
- Shipped interactive prototypes and WCAG AA accessibility audits across 4 customer-facing web apps.

SKILLS
Figma, Design Systems, Prototyping, User Research, SaaS, B2B, Accessibility, Design Tokens`;

const DEFAULT_JD =
  "We are looking for a Senior Product Designer with strong Figma, Design Systems, Prototyping, User Research, SaaS, B2B, and Accessibility experience to partner with engineering.";

export function PublicCheckerView() {
  const router = useRouter();
  const { docs, authenticated } = useStore();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const studioResumes = useMemo(
    () => docs.filter((d) => d.type === "resume" || d.type === "tailored"),
    [docs]
  );

  const [resumeText, setResumeText] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [jobDescription, setJobDescription] = useState(DEFAULT_JD);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<AtsXrayReport | null>(null);

  const runCheckWithText = async (text: string, jd: string) => {
    const cleaned = text.trim();
    if (cleaned.length < 40) {
      setError("Paste at least 40 characters of resume text, upload a file, or try the sample.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/public/ats-xray", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: cleaned,
          ...(jd.trim().length > 0 ? { jobDescription: jd.trim() } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.report) {
        setError(data?.error || `ATS check failed (HTTP ${res.status}).`);
        return;
      }
      setReport(data.report as AtsXrayReport);
    } catch {
      setError("Network error while checking resume. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (selectedFile) {
      setBusy(true);
      setError(null);
      try {
        const form = new FormData();
        form.append("file", selectedFile);
        if (jobDescription.trim()) form.append("jobDescription", jobDescription.trim());
        const res = await fetch("/api/public/ats-xray", { method: "POST", body: form });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.report) {
          setError(data?.error || `ATS check failed (HTTP ${res.status}).`);
          return;
        }
        setReport(data.report as AtsXrayReport);
      } catch {
        setError("Network error while uploading resume file.");
      } finally {
        setBusy(false);
      }
      return;
    }
    await runCheckWithText(resumeText, jobDescription);
  };

  const handleUseSample = async () => {
    setSelectedFile(null);
    setResumeText(SAMPLE_CHECKER_RESUME);
    await runCheckWithText(SAMPLE_CHECKER_RESUME, jobDescription);
  };

  const handleCheckStudioDoc = async (docId: string) => {
    const doc = studioResumes.find((d) => d.id === docId);
    if (!doc) return;
    const c = doc.content;
    const composed = [
      c.name,
      c.role,
      [c.email, c.phone, c.location].filter(Boolean).join(" | "),
      c.summary ? `SUMMARY\n${c.summary}` : "",
      (c.experience || []).length > 0
        ? "EXPERIENCE\n" +
          c.experience
            .map((e) => `${e.role} - ${e.company} (${e.period || ""})\n${e.description || ""}`)
            .join("\n\n")
        : "",
      (c.skills || []).length > 0 ? `SKILLS\n${c.skills.join(", ")}` : "",
    ]
      .filter(Boolean)
      .join("\n\n");
    setSelectedFile(null);
    setResumeText(composed);
    await runCheckWithText(composed, jobDescription);
  };

  const handleOpenInStudio = () => {
    if (report?.rawExtractedText) {
      try {
        sessionStorage.setItem(
          XRAY_HANDOFF_STORAGE_KEY,
          JSON.stringify({
            rawText: report.rawExtractedText.slice(0, 30_000),
            fileName: report.fileName || "ATS Checked Resume",
            jobDescription: jobDescription.trim().slice(0, 15_000),
            savedAt: Date.now(),
          })
        );
      } catch {
        // ignore storage errors
      }
      if (authenticated) {
        router.push("/documents?from=xray");
      } else {
        router.push("/login?next=%2Fdocuments%3Ffrom%3Dxray");
      }
      return;
    }
    router.push(authenticated ? "/documents" : "/login?next=%2Fdocuments");
  };

  return (
    <div className="min-h-screen bg-[#f1efe9] text-[#202124]">
      <MarketingNavbar variant="page" />

      <main className="mx-auto max-w-[1160px] px-4 pt-24 pb-20 sm:px-6 sm:pt-28">
        <section className="mx-auto max-w-[780px] text-center">
          <FarnaviTag>Honest Unblurred ATS Resume Checker</FarnaviTag>
          <h1 className="fnv-serif mt-4 text-[34px] leading-[1.12] tracking-[-0.02em] text-[#1d2a22] sm:text-[48px]">
            Audit your resume against any job description — with zero blurred locks.
          </h1>
          <p className="mx-auto mt-4 max-w-[640px] text-[15px] leading-[1.6] text-[#4a5a4f] sm:text-[16.5px]">
            No fear-based paywall locks, no fake 100% vanity scores. Run a real deterministic ATS
            parse and keyword audit right here, or inspect the full raw reading-order stream in ATS
            X-Ray.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/ats-xray"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-[#2e4636] bg-white px-5 text-[13px] font-medium text-[#2e4636] transition-colors hover:bg-[#e9f0ea]"
            >
              <ScanSearch className="h-4 w-4" />
              <span>Open Full Raw-Text ATS X-Ray</span>
            </Link>
            <button
              type="button"
              data-testid="checker-sample-btn"
              disabled={busy}
              onClick={handleUseSample}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-[#2e4636] px-5 text-[13px] font-medium text-[#f7f4ee] transition-colors hover:bg-[#23362a] cursor-pointer disabled:opacity-60"
            >
              <Sparkles className="h-4 w-4" />
              <span>Run Instant Sample Audit</span>
            </button>
          </div>
        </section>

        <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left: Checker Input Card */}
          <form
            onSubmit={handleSubmit}
            className="rounded-[24px] border border-[#dad5cb] bg-white p-5 sm:p-6 lg:col-span-5 space-y-4"
          >
            {authenticated && studioResumes.length > 0 && (
              <div>
                <label
                  htmlFor="checker-studio-select"
                  className="mb-1.5 block text-[12px] font-semibold text-[#1d2a22]"
                >
                  Or check a resume from your Studio workspace
                </label>
                <select
                  id="checker-studio-select"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) void handleCheckStudioDoc(e.target.value);
                  }}
                  className="h-10 w-full rounded-[12px] border border-[#dad5cb] bg-[#f7f4ee] px-3 text-[13px] text-[#1d2a22]"
                >
                  <option value="">Select a saved Studio resume...</option>
                  {studioResumes.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="checker-resume-text" className="text-[12.5px] font-semibold text-[#1d2a22]">
                  Paste Resume Text or Upload PDF/DOCX/TXT
                </label>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[#2e4636] hover:underline cursor-pointer"
                >
                  <FileUp className="h-3.5 w-3.5" />
                  <span>Upload file</span>
                </button>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  if (f) {
                    setSelectedFile(f);
                    setError(null);
                  }
                }}
              />
              {selectedFile ? (
                <div className="flex items-center justify-between gap-2 rounded-[14px] border border-[#c3cfc4] bg-[#eef3ee] px-3.5 py-2.5 text-[12.5px] text-[#1d2a22]">
                  <span className="flex min-w-0 items-center gap-2">
                    <FileText className="h-4 w-4 shrink-0 text-[#2e4636]" />
                    <span className="truncate font-medium">{selectedFile.name}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedFile(null);
                      if (fileInputRef.current) fileInputRef.current.value = "";
                    }}
                    className="text-[11.5px] font-semibold text-[#2e4636] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              ) : (
                <textarea
                  id="checker-resume-text"
                  rows={8}
                  value={resumeText}
                  onChange={(e) => setResumeText(e.target.value)}
                  placeholder="Paste your resume text here (or click Run Instant Sample Audit above)..."
                  className="w-full rounded-[16px] border border-[#dad5cb] bg-[#f7f4ee]/60 p-3.5 text-[13px] leading-relaxed text-[#1d2a22] placeholder:text-[#6f7d73] focus:border-[#2e4636] focus:bg-white focus:outline-none"
                />
              )}
            </div>

            <div>
              <label htmlFor="checker-jd-text" className="mb-1.5 block text-[12.5px] font-semibold text-[#1d2a22]">
                Target Job Description
              </label>
              <textarea
                id="checker-jd-text"
                rows={4}
                value={jobDescription}
                onChange={(e) => setJobDescription(e.target.value)}
                placeholder="Paste the target job description to check matched vs. missing skills..."
                className="w-full rounded-[16px] border border-[#dad5cb] bg-[#f7f4ee]/60 p-3.5 text-[12.5px] leading-relaxed text-[#1d2a22] placeholder:text-[#6f7d73] focus:border-[#2e4636] focus:bg-white focus:outline-none"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-[14px] border border-[#d9aba1] bg-[#fdf1ee] px-3.5 py-2.5 text-[12.5px] text-[#8f3d22]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#2e4636] px-5 text-[14px] font-medium text-[#f7f4ee] transition-colors hover:bg-[#23362a] cursor-pointer disabled:opacity-60"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Auditing Resume…</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  <span>Run Unblurred ATS Audit</span>
                </>
              )}
            </button>
          </form>

          {/* Right: Unblurred Diagnostic Output */}
          <section className="rounded-[24px] border border-[#dad5cb] bg-white p-5 sm:p-6 lg:col-span-7">
            {!report ? (
              <div className="space-y-5">
                <div>
                  <h2 className="fnv-serif text-[24px] text-[#1d2a22]">
                    Every ATS check shown in full — never hidden behind blurred locks
                  </h2>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#5c6b60]">
                    Unlike legacy checkers that hide diagnostics behind blurred paywalls, Farnavi
                    runs real parse-rate, structure, impact, language, and job-keyword checks up
                    front.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {[
                    {
                      title: "ATS Parse Health & Scanned-PDF Guard",
                      desc: "Flags image-only PDFs and multi-column reading-order risks before you apply.",
                    },
                    {
                      title: "4 Real Subscores (Zero Fake 100s)",
                      desc: "Honest scoring across ATS Parse, Quantified Impact, Language, and Recruiter Scan.",
                    },
                    {
                      title: "Matched vs. Missing JD Keywords",
                      desc: "Exact hard-skill comparison against your target role with zero invented skills.",
                    },
                    {
                      title: "1-Click Handoff to Studio",
                      desc: "Carry your scanned resume directly into Farnavi Studio to fix blockers fast.",
                    },
                  ].map((item) => (
                    <div
                      key={item.title}
                      className="rounded-[16px] border border-[#dad5cb] bg-[#f7f4ee]/70 p-4"
                    >
                      <div className="flex items-center gap-2 text-[13.5px] font-semibold text-[#1d2a22]">
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2e4636]" />
                        <span>{item.title}</span>
                      </div>
                      <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#5c6b60]">
                        {item.desc}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div data-testid="checker-results" className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#ece7de] pb-4">
                  <div>
                    <div className="text-[12px] font-semibold uppercase tracking-wide text-[#5c6b60]">
                      Overall Honest ATS Score
                    </div>
                    <div className="mt-1 flex items-baseline gap-2.5">
                      <span className="fnv-serif text-[42px] leading-none text-[#1d2a22]">
                        {report.overallScore}
                      </span>
                      <span className="text-[14px] text-[#5c6b60]">
                        / 100 · <strong className="text-[#1d2a22]">{report.grade}</strong> ·{" "}
                        {report.parseRate}% parse rate
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleOpenInStudio}
                    className="inline-flex h-10 items-center gap-2 rounded-full bg-[#2e4636] px-4 text-[13px] font-medium text-[#f7f4ee] hover:bg-[#23362a] cursor-pointer"
                  >
                    <span>Fix in Studio</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {[
                    { label: "ATS Parse", val: report.subscores.ats },
                    { label: "Impact", val: report.subscores.impact },
                    { label: "Language", val: report.subscores.language },
                    { label: "Recruiter", val: report.subscores.recruiter },
                  ].map((s) => (
                    <div key={s.label} className="rounded-[14px] border border-[#dad5cb] bg-[#f7f4ee]/70 p-3">
                      <div className="text-[11.5px] text-[#5c6b60]">{s.label}</div>
                      <div className="fnv-serif mt-0.5 text-[24px] text-[#1d2a22]">{s.val}</div>
                    </div>
                  ))}
                </div>

                {report.jobMatch && (
                  <div className="rounded-[16px] border border-[#c3cfc4] bg-[#f7f4ee]/70 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[#1d2a22]">
                        Job Description Match
                      </span>
                      <span className="rounded-full bg-[#2e4636] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#f7f4ee]">
                        {report.jobMatch.matchScore}%
                      </span>
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div>
                        <div className="text-[11.5px] font-semibold text-[#2e4636]">
                          Matched ({report.jobMatch.matchedHard.length})
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {report.jobMatch.matchedHard.slice(0, 10).map((kw) => (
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
                          Missing ({report.jobMatch.missingHard.length})
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1.5">
                          {report.jobMatch.missingHard.slice(0, 10).map((kw) => (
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

                <div>
                  <h3 className="text-[13.5px] font-semibold text-[#1d2a22]">
                    Unblurred Blockers ({report.topBlockers.length})
                  </h3>
                  {report.topBlockers.length === 0 ? (
                    <div className="mt-2 rounded-[14px] border border-[#c3cfc4] bg-[#eef3ee] p-3 text-[12.5px] text-[#2e4636]">
                      No major ATS blockers detected.
                    </div>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {report.topBlockers.map((b) => (
                        <li
                          key={b.code}
                          className="rounded-[14px] border border-[#dad5cb] bg-[#f7f4ee]/60 p-3 text-[12.5px]"
                        >
                          <div className="flex items-center justify-between gap-2 font-semibold text-[#1d2a22]">
                            <span className="inline-flex items-center gap-1.5">
                              {b.severity === "error" ? (
                                <XCircle className="h-3.5 w-3.5 text-[#8f3d22]" />
                              ) : (
                                <AlertTriangle className="h-3.5 w-3.5 text-[#7a5414]" />
                              )}
                              <span>{b.title}</span>
                            </span>
                            <span className="text-[11px] text-[#5c6b60]">-{b.impactPoints} pts</span>
                          </div>
                          <p className="mt-1 text-[#4a5a4f]">{b.message}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ece7de] pt-3 text-[12.5px]">
                  <span className="text-[#5c6b60]">
                    Want to inspect the raw reading-order text stream?
                  </span>
                  <Link
                    href="/ats-xray"
                    className={cn(
                      "inline-flex items-center gap-1 font-semibold text-[#2e4636] hover:underline"
                    )}
                  >
                    <span>Open ATS X-Ray</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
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
