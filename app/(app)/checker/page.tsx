"use client";
import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useStore } from "@/lib/store";
import { FREE_CHECKS, LOCKED_CHECKS } from "@/lib/catalog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageCanvas, PageHeader, ScoreRing, Field, DangerConfirm } from "@/components/shared";
import {
  Upload,
  Lock,
  CheckCircle2,
  Sparkles,
  FileSearch,
  AlertCircle,
  Plus,
  FileText,
  Trash2,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

const STOP_WORDS = new Set([
  "with", "from", "that", "this", "your", "have", "will", "work", "team", "role",
  "experience", "years", "looking", "strong", "skills", "about", "their", "what",
  "when", "where", "which", "while", "within", "would", "could", "should", "into",
  "more", "most", "other", "some", "such", "than", "then", "them", "these", "they",
  "through", "under", "until", "very", "were", "been", "being", "both", "each",
  "even", "make", "made", "many", "must", "need", "only", "over", "same", "take",
  "well", "also", "back", "good", "high", "just", "know", "like", "long", "next",
  "open", "part", "plus", "join", "help", "able",
]);

function scoreTone(score: number): { bar: string; text: string; chipBg: string } {
  if (score >= 70) {
    return { bar: "#22704C", text: "text-[#22704C]", chipBg: "bg-[#EDF4EF]" };
  }
  if (score >= 40) {
    return { bar: "#4A4F4C", text: "text-[#4A4F4C]", chipBg: "bg-[#EFEFEE]" };
  }
  return { bar: "#A34E62", text: "text-[#A34E62]", chipBg: "bg-[#F8EFF1]" };
}

export default function Checker() {
  const router = useRouter();
  const { docs, updateDoc, addDoc, removeDoc } = useStore();
  const resumes = useMemo(() => docs.filter((d) => d.type === "resume" || d.type === "tailored"), [docs]);
  const [selectedId, setSelectedId] = useState(resumes[0]?.id ?? "");
  const [uploadedFile, setUploadedFile] = useState<{ name: string; size: string; docId: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [analyzed, setAnalyzed] = useState(true);
  const [jd, setJd] = useState(
    "We are looking for a Senior Product Designer with strong Figma, Design Systems, Prototyping, User Research, SaaS, B2B, and Accessibility experience to partner with engineering."
  );
  const [checks, setChecks] = useState(FREE_CHECKS.map(() => true));
  const [reports, setReports] = useState<{ id: string; docId?: string; title: string; date: string; score: number }[]>([
    { id: "r1", docId: "d1", title: "Product Designer Resume", date: "Nov 10, 2026", score: 84 },
    { id: "r2", docId: "d2", title: "Telgorithm — Marketing Manager", date: "Nov 11, 2026", score: 82 },
  ]);

  const activeDoc = resumes.find((d) => d.id === selectedId) ?? resumes[0];
  const isUploadedDoc =
    !!activeDoc &&
    (activeDoc.label === "Uploaded" ||
      activeDoc.title.includes("(Uploaded)") ||
      uploadedFile?.docId === activeDoc.id);

  const analysis = useMemo(() => {
    if (!activeDoc) {
      return {
        total: 75,
        design: 85,
        structure: 88,
        contentScore: 60,
        matched: [] as string[],
        missing: [] as string[],
        hasMetrics: false,
      };
    }
    const c = activeDoc.content;
    const resumeText = `${c.role} ${c.summary} ${c.skills.join(" ")} ${c.experience
      .map((e) => `${e.role} ${e.description}`)
      .join(" ")}`.toLowerCase();

    const rawTokens = jd.match(/\b[A-Za-z][A-Za-z0-9+#/-]{2,16}\b/g) ?? [];
    const uniqueKeywords = Array.from(
      new Set(
        rawTokens
          .map((w) => w.trim())
          .filter((w) => w.length >= 4 && !STOP_WORDS.has(w.toLowerCase()))
      )
    ).slice(0, 14);

    const matched = uniqueKeywords.filter((k) => resumeText.includes(k.toLowerCase()));
    const missing = uniqueKeywords.filter((k) => !resumeText.includes(k.toLowerCase())).slice(0, 8);

    const hasMetrics = /\d+%|\$\d+|\+\d+|\d+\+/.test(resumeText);
    const design = activeDoc.template.includes("ats") || activeDoc.template === "classic" ? 92 : 84;
    const structure = Math.min(
      100,
      40 + (c.experience.length ? 25 : 0) + (c.education.length ? 15 : 0) + (c.skills.length >= 4 ? 20 : 10)
    );
    const kwRatio = uniqueKeywords.length ? matched.length / uniqueKeywords.length : 0.7;
    const contentScore = Math.min(98, Math.round(35 + kwRatio * 45 + (hasMetrics ? 18 : 0)));
    const total = Math.round(design * 0.25 + structure * 0.3 + contentScore * 0.45);

    return { total, design, structure, contentScore, matched, missing, hasMetrics };
  }, [activeDoc, jd]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const sizeKB = Math.max(1, Math.round(file.size / 1024));
    const cleanTitle = file.name.replace(/\.[^.]+$/, "");

    let extraSkills: string[] = [];
    if (file.name.endsWith(".txt")) {
      try {
        const text = await file.text();
        const found =
          text.match(/\b(Figma|React|TypeScript|Python|SQL|SaaS|B2B|Research|Prototyping|Marketing|Leadership)\b/gi) ??
          [];
        extraSkills = Array.from(new Set(found));
      } catch (err) {
        console.warn("[page]", err);
      }
    }

    const newDoc = addDoc("resume", `${cleanTitle} (Uploaded)`, {
      score: 86,
      label: "Uploaded",
    });
    if (extraSkills.length > 0) {
      updateDoc(newDoc.id, {
        content: { ...newDoc.content, skills: Array.from(new Set([...newDoc.content.skills, ...extraSkills])) },
      });
    }

    setUploadedFile({ name: file.name, size: `${sizeKB} KB`, docId: newDoc.id });
    setSelectedId(newDoc.id);
    setAnalyzed(true);
    setReports((prev) => [
      { id: String(Date.now()), docId: newDoc.id, title: file.name, date: "Uploaded just now", score: 86 },
      ...prev,
    ]);
    toast.success(`"${file.name}" uploaded and analyzed!`);
    e.target.value = "";
  };

  const handleDeleteResume = async (docId: string) => {
    const target = resumes.find((r) => r.id === docId);
    const remaining = resumes.filter((r) => r.id !== docId);
    setConfirmDeleteId(null);
    const ok = await removeDoc(docId);
    if (!ok) {
      toast.error("Failed to delete resume — restored");
      return;
    }
    if (uploadedFile?.docId === docId) setUploadedFile(null);
    setReports((prev) => prev.filter((r) => r.docId !== docId && r.title !== target?.title));
    setSelectedId(remaining[0]?.id ?? "");
    toast.success(`"${target?.title ?? "Resume"}" permanently deleted`);
  };

  const runAnalysis = () => {
    setAnalyzed(true);
    setReports([
      {
        id: String(Date.now()),
        docId: activeDoc?.id,
        title: `${activeDoc?.title ?? "Resume"} (${analysis.matched.length} keywords)`,
        date: "Just now",
        score: analysis.total,
      },
      ...reports,
    ]);
    toast.success(`ATS analysis complete — Score: ${analysis.total}/100`);
  };

  const addMissingToResume = () => {
    if (!activeDoc || !analysis.missing.length) return;
    const updatedSkills = Array.from(new Set([...activeDoc.content.skills, ...analysis.missing.slice(0, 5)]));
    updateDoc(activeDoc.id, {
      content: { ...activeDoc.content, skills: updatedSkills },
      score: Math.min(100, analysis.total + 10),
    });
    toast.success(`Added ${Math.min(5, analysis.missing.length)} missing keywords to ${activeDoc.title}`);
  };

  const subs = [
    ["Design & ATS readability", analysis.design],
    ["Section structure", analysis.structure],
    ["Keyword & impact match", analysis.contentScore],
  ] as const;

  return (
    <PageCanvas>
      <PageHeader
        title="ATS Checker"
        sub="Compare your resume against any job description in real time."
        actions={
          <Button
            className="h-9"
            onClick={() => {
              setAnalyzed(false);
              setJd("");
            }}
          >
            <Upload strokeWidth={1.5} className="h-4 w-4" />
            New check
          </Button>
        }
      />

      {/* 2-Column Layout inside PageCanvas: Left 420px sub-panel + Right results sub-panel (#F7F8F6, radius 16px) */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[420px_minmax(0,1fr)]">
        {/* LEFT SUB-PANEL (420px): Check against a job + My reports */}
        <div className="min-w-0 rounded-[16px] bg-[#F7F8F6] p-5 ring-1 ring-[#EFEFEE]">
          <div>
            <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0E100F]">
              Check against a job
            </h2>
            <p className="mt-1 text-[13px] text-[#878C89]">
              Select a resume or upload a file, then paste the job ad.
            </p>
          </div>

          <div className="mt-4 space-y-4">
            <Field label="Select resume">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <Select
                    value={activeDoc?.id ?? ""}
                    onValueChange={(id) => {
                      setSelectedId(id);
                      if (uploadedFile && uploadedFile.docId !== id) setUploadedFile(null);
                    }}
                  >
                    <SelectTrigger className="h-9 rounded-[10px] border-[#E7E7E6] bg-white text-[13px] text-[#0E100F]">
                      <SelectValue placeholder="Choose a resume" />
                    </SelectTrigger>
                    <SelectContent>
                      {resumes.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.title}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                {activeDoc && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(activeDoc.id)}
                    title="Delete selected resume"
                    aria-label="Delete selected resume"
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-white text-[#A34E62] shadow-[inset_0_0_0_1px_#E7E7E6] transition-colors hover:bg-[#F8EFF1]"
                  >
                    <Trash2 strokeWidth={1.5} className="h-4 w-4" />
                  </button>
                )}
              </div>
            </Field>

            {/* Uploaded Resume Status or Upload Dropzone */}
            {isUploadedDoc && activeDoc ? (
              <div className="space-y-2.5 rounded-[12px] bg-[#EDF4EF] p-3.5 ring-1 ring-[#C3D8CA]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-[#22704C] text-white">
                      <FileText strokeWidth={1.5} className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[12.5px] font-semibold text-[#0E100F]">
                        {uploadedFile?.name ?? activeDoc.title}
                      </div>
                      <div className="flex items-center gap-1 text-[11.5px] text-[#22704C]">
                        <CheckCircle2 strokeWidth={1.5} className="h-3.5 w-3.5 shrink-0" />
                        <span>Uploaded resume{uploadedFile?.size ? ` · ${uploadedFile.size}` : ""}</span>
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(activeDoc.id)}
                    className="inline-flex h-7 shrink-0 items-center gap-1 rounded-[8px] px-2 text-[12px] font-semibold text-[#A34E62] transition-colors hover:bg-[#F8EFF1]"
                  >
                    <Trash2 strokeWidth={1.5} className="h-3.5 w-3.5" />
                    Delete
                  </button>
                </div>
                <label className="flex cursor-pointer items-center justify-center gap-1.5 rounded-[9px] border border-dashed border-[#C3D8CA] bg-white/80 py-1.5 text-[12px] font-medium text-[#4A4F4C] transition-colors hover:bg-white hover:text-[#0E100F]">
                  <Upload strokeWidth={1.5} className="h-3.5 w-3.5 text-[#22704C]" />
                  Upload a different file
                  <input type="file" className="hidden" accept=".pdf,.doc,.docx,.txt" onChange={handleFileUpload} />
                </label>
              </div>
            ) : (
              <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-[12px] border border-dashed border-[#D3D6D2] bg-white/75 p-4 text-center transition-colors hover:border-[#22704C] hover:bg-white">
                <Upload strokeWidth={1.5} className="h-5 w-5 text-[#22704C]" />
                <span className="text-[13px] font-medium text-[#0E100F]">
                  Upload a resume file (PDF / DOCX / TXT)
                </span>
                <span className="text-[12px] text-[#878C89]">Click to browse from your computer</span>
                <input type="file" className="hidden" accept=".pdf,.doc,.docx,.txt" onChange={handleFileUpload} />
              </label>
            )}

            <Field label="Job description">
              <Textarea
                rows={6}
                value={jd}
                onChange={(e) => setJd(e.target.value)}
                placeholder="Paste the job description or requirements…"
                className="rounded-[10px] border-[#E7E7E6] bg-white text-[13px] text-[#0E100F] placeholder:text-[#878C89] focus-visible:border-[#22704C] focus-visible:ring-2 focus-visible:ring-[#22704C]/20"
              />
            </Field>

            <Button className="h-9 w-full" disabled={!jd.trim() || !activeDoc} onClick={runAnalysis}>
              <FileSearch strokeWidth={1.5} className="h-4 w-4" />
              Analyze match
            </Button>
          </div>

          {/* My Reports: Clean list with #EFEFEE lines between rows */}
          <div className="mt-6 border-t border-[#EFEFEE] pt-5">
            <div className="flex items-center justify-between">
              <h2 className="text-[14px] font-semibold text-[#0E100F]">My reports</h2>
              <span className="text-[11.5px] tabular-nums text-[#878C89]">{reports.length}</span>
            </div>

            {reports.length === 0 ? (
              <p className="py-5 text-center text-[12.5px] text-[#878C89]">No saved reports yet.</p>
            ) : (
              <div className="mt-2 divide-y divide-[#EFEFEE]">
                {reports.map((r) => {
                  const tone = scoreTone(r.score);
                  return (
                    <div key={r.id} className="flex items-center justify-between gap-2.5 py-2.5 text-[13px]">
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-[#0E100F]">{r.title}</div>
                        <div className="text-[11.5px] text-[#878C89]">{r.date}</div>
                      </div>
                      <span
                        className={cn(
                          "inline-flex shrink-0 items-center rounded-[6px] px-2 py-0.5 text-[12px] font-semibold tabular-nums",
                          tone.chipBg,
                          tone.text
                        )}
                      >
                        {r.score}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setReports((prev) => prev.filter((x) => x.id !== r.id));
                          toast.success("Report removed");
                        }}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[8px] text-[#878C89] transition-colors hover:bg-[#F8EFF1] hover:text-[#A34E62]"
                        title="Delete report"
                        aria-label="Delete report"
                      >
                        <X strokeWidth={1.5} className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT SUB-PANEL: Analysis Results (#F7F8F6, radius 16px, no white cards on white) */}
        <div className="min-w-0 rounded-[16px] bg-[#F7F8F6] p-5 ring-1 ring-[#EFEFEE]">
          {analyzed && activeDoc ? (
            <div className="divide-y divide-[#EFEFEE]">
              {/* 1. Active Resume + Score Ring (Fraunces + sage ring) & Sub-bars */}
              <div className="pb-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEFEE] pb-3">
                  <div className="flex min-w-0 items-center gap-2 text-[13px]">
                    <FileText strokeWidth={1.5} className="h-4 w-4 shrink-0 text-[#22704C]" />
                    <span className="shrink-0 text-[#878C89]">Active resume:</span>
                    <span className="truncate font-semibold text-[#0E100F]">{activeDoc.title}</span>
                  </div>
                  {isUploadedDoc && (
                    <div className="flex items-center gap-1.5">
                      <span className="inline-flex items-center gap-1 rounded-[6px] bg-[#EDF4EF] px-2 py-0.5 text-[11px] font-medium text-[#22704C]">
                        <CheckCircle2 strokeWidth={1.5} className="h-3 w-3" />
                        Uploaded file
                      </span>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(activeDoc.id)}
                        title="Delete uploaded file"
                        aria-label="Delete uploaded file"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-[8px] text-[#A34E62] transition-colors hover:bg-[#F8EFF1]"
                      >
                        <Trash2 strokeWidth={1.5} className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-6">
                  <ScoreRing value={analysis.total} size={116} label="ATS score" ringColor="#22704C" />
                  <div className="min-w-[200px] flex-1 space-y-3.5">
                    {subs.map(([label, v]) => {
                      const tone = scoreTone(v);
                      return (
                        <div key={label}>
                          <div className="mb-1.5 flex items-center justify-between text-[13px]">
                            <span className="text-[#4A4F4C]">{label}</span>
                            <span className={cn("font-semibold tabular-nums", tone.text)}>
                              {v}/100
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-[#E7E7E6]">
                            <div
                              className="h-full rounded-full transition-all duration-300"
                              style={{
                                width: `${Math.min(100, Math.max(0, v))}%`,
                                backgroundColor: tone.bar,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <p className="mt-4 rounded-[10px] bg-[#EDF4EF] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#4A4F4C]">
                  {analysis.missing.length > 0 ? (
                    <>
                      Adding{" "}
                      <strong className="font-semibold text-[#0E100F]">
                        {analysis.missing.slice(0, 3).join(", ")}
                      </strong>{" "}
                      to your skills or summary can boost your ATS match by ~10 points.
                    </>
                  ) : (
                    <>
                      Great keyword alignment. Your resume mirrors the core terminology in this job description.
                    </>
                  )}
                </p>
              </div>

              {/* 2. Keyword Gap Analysis: Matched = sage outline, Missing = rose outline #A34E62 */}
              <div className="py-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0E100F]">
                    Keyword gap analysis
                  </h2>
                  {analysis.missing.length > 0 && (
                    <Button size="sm" variant="outline" className="h-8" onClick={addMissingToResume}>
                      <Plus strokeWidth={1.5} className="h-3.5 w-3.5" />
                      Add missing keywords to resume
                    </Button>
                  )}
                </div>

                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div className="rounded-[12px] border border-[#E7E7E6] p-3.5">
                    <div className="mb-2.5 flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#22704C]">
                      <CheckCircle2 strokeWidth={1.5} className="h-3.5 w-3.5" />
                      Matched ({analysis.matched.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {analysis.matched.length ? (
                        analysis.matched.map((k) => (
                          <span
                            key={k}
                            className="inline-flex items-center rounded-[7px] border border-[#22704C]/45 bg-[#EDF4EF]/40 px-2.5 py-0.5 text-[12px] font-medium text-[#22704C]"
                          >
                            {k}
                          </span>
                        ))
                      ) : (
                        <span className="text-[12px] text-[#878C89]">No matches found yet</span>
                      )}
                    </div>
                  </div>

                  <div className="rounded-[12px] border border-[#E7E7E6] p-3.5">
                    <div className="mb-2.5 flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#A34E62]">
                      <AlertCircle strokeWidth={1.5} className="h-3.5 w-3.5" />
                      Missing ({analysis.missing.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {analysis.missing.length ? (
                        analysis.missing.map((k) => (
                          <span
                            key={k}
                            className="inline-flex items-center rounded-[7px] border border-[#A34E62]/50 bg-[#F8EFF1]/60 px-2.5 py-0.5 text-[12px] font-medium text-[#A34E62]"
                          >
                            {k}
                          </span>
                        ))
                      ) : (
                        <span className="text-[12px] text-[#878C89]">All key terms covered.</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* 3. Recruiter Checks */}
              <div className="py-5">
                <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0E100F]">
                  Recruiter checks
                </h2>
                <div className="mt-3 divide-y divide-[#EFEFEE]">
                  {FREE_CHECKS.map((c, i) => (
                    <div key={c} className="flex items-center justify-between gap-3 py-2.5 text-[13px] text-[#0E100F]">
                      <span className="flex items-center gap-2">
                        <CheckCircle2 strokeWidth={1.5} className="h-4 w-4 shrink-0 text-[#22704C]" />
                        <span>{c}</span>
                      </span>
                      <Switch
                        checked={checks[i]}
                        onCheckedChange={(b) => setChecks(checks.map((x, j) => (j === i ? b : x)))}
                      />
                    </div>
                  ))}
                  {LOCKED_CHECKS.map((c) => (
                    <div
                      key={c}
                      className="flex items-center justify-between gap-3 py-2.5 text-[13px] text-[#878C89]"
                    >
                      <span className="flex items-center gap-2">
                        <Lock strokeWidth={1.5} className="h-4 w-4 shrink-0" />
                        <span>{c}</span>
                      </span>
                      <span className="inline-flex items-center rounded-[6px] bg-[#EFEFEE] px-2 py-0.5 text-[11px] font-medium text-[#4A4F4C]">
                        Pro
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* 4. Deep Analysis Upgrade Row */}
              <div className="flex flex-col items-start gap-3 pt-5 md:flex-row md:items-center">
                <Sparkles strokeWidth={1.5} className="h-5 w-5 shrink-0 text-[#22704C]" />
                <div className="flex-1 text-[13px] text-[#4A4F4C]">
                  <strong className="font-semibold text-[#0E100F]">Deep analysis:</strong> repetitive
                  verbs, credibility signals, interview risks &amp; employment gaps.
                </div>
                <Button size="sm" className="h-9 shrink-0" onClick={() => router.push("/pricing")}>
                  Unlock full report
                </Button>
              </div>
            </div>
          ) : (
            <div className="flex min-h-[340px] flex-col items-center justify-center rounded-[12px] border border-dashed border-[#D3D6D2] p-10 text-center">
              <FileSearch strokeWidth={1.5} className="h-7 w-7 text-[#22704C]" />
              <h3 className="mt-3 text-[16px] font-semibold text-[#0E100F]">Ready when you are</h3>
              <p className="mt-1 max-w-xs text-[13px] text-[#878C89]">
                Paste a job description or upload your resume to get your ATS score.
              </p>
            </div>
          )}
        </div>
      </div>

      <DangerConfirm
        open={!!confirmDeleteId}
        onOpenChange={(b) => !b && setConfirmDeleteId(null)}
        title="Delete this resume?"
        desc={`"${resumes.find((r) => r.id === confirmDeleteId)?.title ?? "This file"}" will be permanently removed from your ATS Checker and Documents.`}
        onConfirm={() => {
          if (confirmDeleteId) handleDeleteResume(confirmDeleteId);
        }}
      />
    </PageCanvas>
  );
}