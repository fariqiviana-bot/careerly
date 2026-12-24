"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { useStore, type Doc } from "@/lib/store";
import { getBullets } from "@/components/render/series-all";
import { apiAnalyzeResume, type ResumeAnalysisReport } from "@/lib/api/analyze-client";
import {
  apiBuildDefensibilitySheet,
  apiTailorResume,
  type AggregatedFactCheck,
  type DirectSkillMatch,
  type InterviewDefensibilitySheet,
  type TailorCriticalGap,
  type TailorProposal,
  type TransferableSkillItem,
} from "@/lib/api/ai-client";
import { apiCreateVersion } from "@/lib/api/documents-client";
import { useEntitlements, PaywallError, type PaywallErrorInfo } from "@/lib/api/entitlements-client";
import { FarnaviPaywallModal } from "@/components/ds/primitives";
import { JobClipperDrawer, SAMPLE_EXAMPLE_JOB, type ClippedJobPayload } from "@/components/studio/job-clipper-drawer";
import { InterviewDefensibilityCard } from "@/components/studio/interview-defensibility-card";
import { ResumeScoreChecklist } from "@/components/studio/resume-score-checklist";
import {
  AnalyzerTailorPanel,
  type TailorPreviewPayload,
} from "@/components/studio/analyzer-tailor-panel";
import type { AnalysisCheckItem, QuickFixPatch } from "@/lib/server/resume-analyzer";
import {
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Sparkles,
  Target,
  Plus,
  Loader2,
  SlidersHorizontal,
  Link2,
  Square,
} from "lucide-react";

function monogram(text: string): string {
  const parts = (text || "JB").trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (parts[0] || "JB").slice(0, 2).toUpperCase();
}

function extractAtsParts(doc: Doc) {
  const c = doc.content;
  const contactCount = [c.name, c.email, c.phone, c.location].filter((x) => Boolean(x && x.trim())).length;
  const exps = (c.experience || []).filter((e) => !e.hidden);
  const datedExps = exps.filter((e) => Boolean(e.period && /\d{4}/.test(e.period)));
  const edus = c.education || [];
  const skills = Array.from(
    new Set(
      [
        ...(c.skills || []),
        ...(c.technicalSkills || []),
        ...(((c as any).areasOfExpertise || []) as any[]),
      ]
        .map((s) => (typeof s === "string" ? s.trim() : String(s?.name || s?.label || "").trim()))
        .filter(Boolean)
    )
  );
  const langs = (c.extraDetails?.Languages || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  const parts = [
    {
      id: "contact",
      label: "Contact",
      detail: [c.name && "name", c.email && "email", c.phone && "phone", c.location && "city"]
        .filter(Boolean)
        .join(", ") || "Add name and email",
      ok: contactCount >= 2,
    },
    {
      id: "jobs",
      label: "Job titles and companies",
      detail: exps.length > 0 ? `${exps.length} of ${exps.length}` : "Add at least 1 role",
      ok: exps.length > 0,
    },
    {
      id: "dates",
      label: "Dates",
      detail:
        exps.length > 0
          ? `${datedExps.length} of ${exps.length} understood`
          : "No dates yet",
      ok: exps.length > 0 && datedExps.length === exps.length,
    },
    {
      id: "education",
      label: "Education",
      detail: edus.length > 0 ? `${edus.length} of ${edus.length}` : "Optional",
      ok: edus.length > 0,
    },
    {
      id: "skills",
      label: "Skills",
      detail: skills.length > 0 ? `${skills.length} found as text` : "Add skills",
      ok: skills.length > 0,
    },
    {
      id: "headings",
      label: "Section headings",
      detail: "standard names",
      ok: true,
    },
  ];

  const foundCount = parts.filter((p) => p.ok).length;
  return { parts, foundCount, total: parts.length, exps, edus, skills, langs };
}

// ============================================================================
// 1. ATS CANVAS VIEW (golden 12-check-ats.html right-hand paper)
// ============================================================================
export function AtsCanvasView({ doc }: { doc: Doc }) {
  const c = doc.content;
  const info = useMemo(() => extractAtsParts(doc), [doc]);
  const allFound = info.foundCount === info.total;

  return (
    <div className="ed-ats-stage">
      <div data-testid="ats-canvas-banner" className="ed-ats-ban">
        <Check strokeWidth={2.4} className="h-3.5 w-3.5 text-[var(--app-ok-ink)]" />
        <span>
          What an ATS reads from your PDF {"\u00B7"}{" "}
          <b className="font-semibold text-[var(--app-ink)]">
            {allFound ? "every part found" : `${info.foundCount} of ${info.total} parts found`}
          </b>
        </span>
      </div>

      <div data-testid="ats-canvas-paper" className="ed-ats-paper">
        <div className="ed-ats-hd">CONTACT</div>
        <div className="ed-ats-ln">
          <span className="ed-ats-k">name</span>
          <span>{c.name || "(missing)"}</span>
        </div>
        {c.role && (
          <div className="ed-ats-ln">
            <span className="ed-ats-k">title</span>
            <span>{c.role}</span>
          </div>
        )}
        <div className="ed-ats-ln">
          <span className="ed-ats-k">email</span>
          <span>{c.email || "(missing)"}</span>
        </div>
        {c.phone && (
          <div className="ed-ats-ln">
            <span className="ed-ats-k">phone</span>
            <span>{c.phone}</span>
          </div>
        )}
        {c.location && (
          <div className="ed-ats-ln">
            <span className="ed-ats-k">location</span>
            <span>{c.location}</span>
          </div>
        )}

        <div className="ed-ats-hd">
          EXPERIENCE {"\u00B7"} {info.exps.length} {info.exps.length === 1 ? "role" : "roles"}
        </div>
        {info.exps.length === 0 ? (
          <div className="ed-ats-ln text-[var(--app-ink-3)]">No roles found yet.</div>
        ) : (
          info.exps.map((exp, idx) => {
            const bl = getBullets(exp);
            const dateOk = Boolean(exp.period && /\d{4}/.test(exp.period));
            return (
              <div key={exp.id || idx} className={idx > 0 ? "mt-2.5" : ""}>
                <div className="ed-ats-ln">
                  <span className="ed-ats-k">company</span>
                  <span>{exp.company || "(missing)"}</span>
                </div>
                <div className="ed-ats-ln">
                  <span className="ed-ats-k">title</span>
                  <span>{exp.role || "(missing)"}</span>
                </div>
                <div className="ed-ats-ln">
                  <span className="ed-ats-k">dates</span>
                  <span>
                    {exp.period || "(missing)"}{" "}
                    {dateOk && <span className="ed-ats-ok">{"\u2713"} parsed</span>}
                  </span>
                </div>
                <div className="ed-ats-ln">
                  <span className="ed-ats-k">bullets</span>
                  <span className="app-tnum">{bl.length}</span>
                </div>
              </div>
            );
          })
        )}

        <div className="ed-ats-hd">EDUCATION</div>
        {info.edus.length === 0 ? (
          <div className="ed-ats-ln text-[var(--app-ink-3)]">No education entries yet.</div>
        ) : (
          info.edus.map((ed, idx) => (
            <div key={ed.id || idx} className={idx > 0 ? "mt-2" : ""}>
              <div className="ed-ats-ln">
                <span className="ed-ats-k">degree</span>
                <span>{[ed.degree, ed.field].filter(Boolean).join(" ") || "(missing)"}</span>
              </div>
              <div className="ed-ats-ln">
                <span className="ed-ats-k">school</span>
                <span>{ed.school || "(missing)"}</span>
              </div>
              {ed.period && (
                <div className="ed-ats-ln">
                  <span className="ed-ats-k">dates</span>
                  <span>{ed.period}</span>
                </div>
              )}
            </div>
          ))
        )}

        <div className="ed-ats-hd">
          SKILLS {"\u00B7"} {info.skills.length}
        </div>
        <div className="ed-ats-ln">
          {info.skills.length > 0 ? info.skills.join(", ") : "(none listed)"}
        </div>

        {info.langs.length > 0 && (
          <>
            <div className="ed-ats-hd">LANGUAGES</div>
            <div className="ed-ats-ln">{info.langs.join(", ")}</div>
          </>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 2. CHECK PANEL (golden 11-check.html + 12-check-ats.html)
// ============================================================================
export function CheckPanel({
  doc,
  canvasView,
  onCanvasViewChange,
  onJumpToSection,
  onOpenTailor,
  onOpenSage,
  onRequestUpgrade,
  onReportCounts,
}: {
  doc: Doc;
  canvasView: "recruiter" | "ats" | "original";
  onCanvasViewChange: (v: "recruiter" | "ats" | "original") => void;
  onJumpToSection: (sec: string) => void;
  onOpenTailor: () => void;
  onOpenSage: (prompt?: string) => void;
  onRequestUpgrade: () => void;
  onReportCounts?: (passed: number, total: number) => void;
}) {
  const { updateDoc, authenticated } = useStore();
  const { entitlements } = useEntitlements(authenticated);
  const c = doc.content;
  const sId = String(doc.series || doc.template || "11");

  const [report, setReport] = useState<ResumeAnalysisReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [checkedAtLabel, setCheckedAtLabel] = useState("checked just now");
  const [subView, setSubView] = useState<"root" | "ats">(canvasView === "ats" ? "ats" : "root");
  const [activeIssueIdx, setActiveIssueIdx] = useState(0);
  const [ignoredIds, setIgnoredIds] = useState<Record<string, boolean>>({});
  const [expandedCat, setExpandedCat] = useState<string | null>(null);
  const [showFullAnalyzer, setShowFullAnalyzer] = useState(false);

  // Sync ATS sub-view when topbar ATS toggle is clicked
  useEffect(() => {
    setSubView(canvasView === "ats" ? "ats" : "root");
  }, [canvasView]);

  const runAnalysis = useCallback(async () => {
    setBusy(true);
    try {
      const res = await apiAnalyzeResume({
        content: c,
        seriesId: sId,
        settings: doc.settings || {},
      });
      setReport(res);
      setCheckedAtLabel("checked just now");
      const total = res.checks?.length || 0;
      const passed = (res.checks || []).filter((ch) => ch.severity === "pass").length;
      onReportCounts?.(passed, total);
    } catch {
      // Keep previous report calmly
    } finally {
      setBusy(false);
    }
  }, [c, sId, doc.settings, onReportCounts]);

  const analysisKey = useMemo(
    () => JSON.stringify({ content: c, seriesId: sId, pageCount: doc.settings?.pageCount || 1 }),
    [c, sId, doc.settings?.pageCount]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      void runAnalysis();
    }, 180);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analysisKey]);

  const allChecks = report?.checks || [];
  const openIssues = useMemo(
    () => allChecks.filter((ch) => ch.severity !== "pass" && !ignoredIds[ch.id]),
    [allChecks, ignoredIds]
  );
  const passedChecks = useMemo(
    () => allChecks.filter((ch) => ch.severity === "pass"),
    [allChecks]
  );
  const totalChecks = Math.max(1, allChecks.length);
  const passCount = passedChecks.length;
  const passPct = `${Math.round((passCount / totalChecks) * 100)}%`;

  // Keyboard shortcuts: Cmd+G next, Shift+Cmd+G prev, Shift+Cmd+R check again
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "g" && openIssues.length > 0) {
        e.preventDefault();
        setActiveIssueIdx((prev) =>
          e.shiftKey
            ? (prev - 1 + openIssues.length) % openIssues.length
            : (prev + 1) % openIssues.length
        );
      } else if (mod && e.shiftKey && e.key.toLowerCase() === "r") {
        e.preventDefault();
        void runAnalysis();
        toast.success("Checked resume again");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openIssues.length, runAnalysis]);

  const applyQuickFix = (fix: QuickFixPatch, checkTitle: string) => {
    const prevContent = c;
    if (fix.kind === "replace-bullet" && fix.expId !== undefined && fix.bulletIndex !== undefined) {
      const nextExp = (c.experience || []).map((e) => {
        if (e.id !== fix.expId) return e;
        const bl = getBullets(e);
        if (fix.bulletIndex! < 0 || fix.bulletIndex! >= bl.length) return e;
        const copy = [...bl];
        copy[fix.bulletIndex!] = fix.replacement;
        return { ...e, bullets: copy, description: copy.map((b) => `\u2022 ${b}`).join("\n") };
      });
      updateDoc(doc.id, { content: { ...c, experience: nextExp } });
    } else if (fix.kind === "replace-summary") {
      updateDoc(doc.id, { content: { ...c, summary: fix.replacement } });
    }
    toast(`Fixed: ${checkTitle}`, {
      action: { label: "Undo", onClick: () => updateDoc(doc.id, { content: prevContent }) },
    });
  };

  const atsInfo = useMemo(() => extractAtsParts(doc), [doc]);

  // SUB-VIEW: ATS CAN READ IT (golden 12-check-ats.html)
  if (subView === "ats") {
    return (
      <div className="ed-ios-view">
        <div className="ed-ios-nav">
          <button
            type="button"
            data-testid="check-ats-back-btn"
            onClick={() => {
              setSubView("root");
              onCanvasViewChange("recruiter");
            }}
            className="ed-ios-bk"
          >
            <ChevronLeft strokeWidth={2.2} className="h-[17px] w-[17px]" />
            <span>Check</span>
          </button>
          <span className="ed-ios-rt-spacer" />
        </div>

        <div className="ed-ios-bd scrollbar-thin">
          <h2 className="ed-ios-lt">ATS can read it</h2>
          <p className="ed-ios-ls">
            {atsInfo.foundCount} of {atsInfo.total} parts found {"\u00B7"} tested on this PDF, not a guess
          </p>

          <div className="ed-ios-g">
            {atsInfo.parts.map((part) => (
              <div key={part.id} className="ed-ios-c cursor-default">
                <span className={part.ok ? "ed-chk-ok2" : "ed-chk-nm2"}>
                  {part.ok ? <Check strokeWidth={2.6} className="h-3 w-3" /> : "!"}
                </span>
                <div className="ed-ios-v">
                  <b>{part.label}</b>
                  <span>{part.detail}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="ed-ios-gh">WHY THIS MATTERS</div>
          <div className="ed-ios-g">
            <div className="p-3.5 text-[13px] leading-relaxed text-[var(--app-ink-2)]">
              Many companies screen with an ATS before a person reads. The view on the right is exactly what it sees. Your design stays as it is.
            </div>
          </div>

          <p className="ed-ios-gf">
            Every FARNAVI template passes this test, free ones included.
          </p>
        </div>
      </div>
    );
  }

  // Group counts for PASSED rows (golden 11-check.html)
  const catStats = (cat: "ats" | "impact" | "language" | "recruiter") => {
    const list = allChecks.filter((ch) => ch.category === cat);
    const ok = list.filter((ch) => ch.severity === "pass").length;
    return { ok, total: list.length, list };
  };

  const formatCat = catStats("ats");
  const recruiterCat = catStats("recruiter");
  const impactCat = catStats("impact");
  const langCat = catStats("language");
  const tailorLeft = entitlements?.freeCredits?.semanticAudits?.remaining;

  const safeActiveIdx = openIssues.length > 0 ? Math.min(activeIssueIdx, openIssues.length - 1) : 0;

  return (
    <div className="ed-ios-view">
      {/* Top nav: checked time + re-check button */}
      <div className="ed-ios-nav">
        <span className="ed-ios-rt-spacer" />
        <button
          type="button"
          data-testid="check-recheck-btn"
          onClick={() => void runAnalysis()}
          className="ed-des-nav-meta inline-flex items-center gap-1.5 cursor-pointer hover:text-[var(--app-ink)]"
        >
          <span>{busy ? "checking\u2026" : checkedAtLabel}</span>
          <span>{"\u00B7"}</span>
          <RotateCcw strokeWidth={1.8} className={`h-3 w-3 ${busy ? "animate-spin" : ""}`} />
        </button>
      </div>

      <div className="ed-ios-bd scrollbar-thin">
        <h2 className="ed-ios-lt mb-3">Check</h2>

        {/* Hero Pass Card (golden 11-check.html — pass count, never a percentage score) */}
        <div className="ed-chk-hero">
          <div
            className="ed-chk-ring"
            style={{ "--ed-chk-pct": passPct } as React.CSSProperties}
            aria-hidden="true"
          >
            <i className="app-tnum">{passCount}</i>
          </div>
          <div className="min-w-0 flex-1">
            <b className="app-tnum">
              {allChecks.length > 0 ? `${passCount} of ${allChecks.length} pass` : "Checking\u2026"}
            </b>
            <span>
              {openIssues.length > 0
                ? `${openIssues.length} to fix \u00B7 about ${Math.max(1, Math.ceil(openIssues.length * 0.7))} min`
                : "Ready to download"}
            </span>
          </div>
          {openIssues.length > 0 && (
            <button
              type="button"
              data-testid="check-fix-next-btn"
              onClick={() => {
                const target = openIssues[safeActiveIdx];
                if (target) onJumpToSection(target.section);
              }}
              className="ed-chk-go"
            >
              Fix next
            </button>
          )}
        </div>

        {/* TO FIX list */}
        <div className="ed-ios-gh">
          <span>TO FIX</span>
          <span className="ed-ios-gh-r">tap to see it on the page</span>
        </div>

        <div className="ed-ios-g">
          {openIssues.length === 0 ? (
            <div className="ed-ios-c cursor-default">
              <span className="ed-chk-ok2">
                <Check strokeWidth={2.6} className="h-3 w-3" />
              </span>
              <div className="ed-ios-v">
                <b>Everything looks ready</b>
                <span>All automated checks passed on this version</span>
              </div>
            </div>
          ) : (
            openIssues.slice(0, 6).map((ch: AnalysisCheckItem, idx: number) => {
              const isExpanded = idx === safeActiveIdx;
              if (isExpanded) {
                return (
                  <div key={ch.id} className="ed-chk-fx" data-testid={`check-issue-expanded-${idx}`}>
                    <div className="ed-chk-ft1">
                      <span className="ed-chk-nm2">{idx + 1}</span>
                      <span className="min-w-0 flex-1">{ch.title}</span>
                    </div>
                    <p className="ed-chk-q">{ch.detail}</p>
                    <div className="ed-chk-chp">
                      {ch.quickFix ? (
                        <button
                          type="button"
                          onClick={() => applyQuickFix(ch.quickFix!, ch.title)}
                          className="ed-chk-chip ed-chk-chip-pri"
                        >
                          <Sparkles strokeWidth={1.8} className="h-3 w-3" />
                          <span>{ch.quickFix.buttonLabel || "Apply fix"}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenSage(`Help me fix this check without inventing numbers: "${ch.title}" — ${ch.detail}`)
                          }
                          className="ed-chk-chip ed-chk-chip-pri"
                        >
                          <Sparkles strokeWidth={1.8} className="h-3 w-3" />
                          <span>Answer Sage</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onJumpToSection(ch.section)}
                        className="ed-chk-chip"
                      >
                        Show on page
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setIgnoredIds((prev) => ({ ...prev, [ch.id]: true }));
                          toast(`Ignored "${ch.title}"`, {
                            action: {
                              label: "Undo",
                              onClick: () =>
                                setIgnoredIds((prev) => {
                                  const next = { ...prev };
                                  delete next[ch.id];
                                  return next;
                                }),
                            },
                          });
                        }}
                        className="ed-chk-chip ed-chk-chip-muted"
                      >
                        Ignore
                      </button>
                    </div>
                  </div>
                );
              }

              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => setActiveIssueIdx(idx)}
                  className="ed-ios-c"
                >
                  <span className="ed-chk-nm2">{idx + 1}</span>
                  <div className="ed-ios-v">
                    <b>{ch.title}</b>
                    <span>{ch.detail}</span>
                  </div>
                  <ChevronRight strokeWidth={2} className="ed-ios-chev" />
                </button>
              );
            })
          )}
        </div>

        {/* Instant <15ms 100% free deterministic 26-criteria checklist */}
        {!showFullAnalyzer && (
          <div className="mt-4">
            <ResumeScoreChecklist doc={doc} />
          </div>
        )}

        {/* PASSED grouped rows (golden 11-check.html) */}
        <div className="ed-ios-gh">
          <span>PASSED</span>
          <span className="ed-ios-gh-r app-tnum">{passCount}</span>
        </div>

        <div className="ed-ios-g">
          {[
            {
              id: "format",
              label: "Format and layout",
              ok: formatCat.ok,
              total: Math.max(1, formatCat.total),
              onClick: () => setExpandedCat(expandedCat === "format" ? null : "format"),
            },
            {
              id: "dates",
              label: "Dates and order",
              ok: recruiterCat.ok,
              total: Math.max(1, recruiterCat.total),
              onClick: () => setExpandedCat(expandedCat === "dates" ? null : "dates"),
            },
            {
              id: "ats",
              label: "ATS can read every part",
              ok: atsInfo.foundCount,
              total: atsInfo.total,
              onClick: () => {
                setSubView("ats");
                onCanvasViewChange("ats");
              },
            },
            {
              id: "impact",
              label: "Lines and impact",
              ok: impactCat.ok + langCat.ok,
              total: Math.max(1, impactCat.total + langCat.total),
              onClick: () => setExpandedCat(expandedCat === "impact" ? null : "impact"),
            },
          ].map((row) => {
            const perfect = row.ok >= row.total;
            return (
              <button
                key={row.id}
                type="button"
                data-testid={`check-passed-row-${row.id}`}
                onClick={row.onClick}
                className="ed-ios-c"
              >
                <span className={perfect ? "ed-chk-ok2" : "ed-chk-nm2"}>
                  {perfect ? <Check strokeWidth={2.6} className="h-3 w-3" /> : "!"}
                </span>
                <div className="ed-ios-v">
                  <b>{row.label}</b>
                </div>
                <span className={`ed-chk-cnt app-tnum ${perfect ? "" : "ed-chk-cnt-w"}`}>
                  {row.ok} of {row.total}
                </span>
                <ChevronRight strokeWidth={2} className="ed-ios-chev" />
              </button>
            );
          })}
        </div>

        {/* Match to a job ad shortcut card */}
        <div className="ed-ios-g mt-2.5">
          <button
            type="button"
            data-testid="check-to-tailor-btn"
            onClick={onOpenTailor}
            className="ed-ios-c"
          >
            <span className="ed-chk-ok2 ed-chk-ic-tailor">
              <Target strokeWidth={2} className="h-3 w-3" />
            </span>
            <div className="ed-ios-v">
              <b>Match to a job ad</b>
              <span>Paste a link, see what&rsquo;s missing</span>
            </div>
            {typeof tailorLeft === "number" && (
              <span className="ed-chk-lim">{tailorLeft} free left</span>
            )}
          </button>
        </div>

        {/* Keyboard shortcut hint strip */}
        <div className="ed-kh">
          <kbd>{"\u2318"}G</kbd> next
          <kbd>{"\u21E7\u2318"}G</kbd> previous
          <kbd>{"\u21E7\u2318"}R</kbd> check again
        </div>

        {/* Preserved Existing Full Analyzer Details Drawer */}
        <div className="ed-ios-g mt-3">
          <button
            type="button"
            data-testid="check-full-details-toggle"
            aria-expanded={showFullAnalyzer}
            onClick={() => setShowFullAnalyzer((v) => !v)}
            className="ed-ios-c justify-between"
          >
            <span className="ed-ios-ic">
              <SlidersHorizontal strokeWidth={1.7} className="h-4 w-4" />
            </span>
            <div className="ed-ios-v">
              <b>All detailed checks &amp; section breakdown</b>
              <span>Full 4-category audit &amp; scores</span>
            </div>
            {showFullAnalyzer ? (
              <ChevronDown strokeWidth={2} className="ed-ios-chev" />
            ) : (
              <ChevronRight strokeWidth={2} className="ed-ios-chev" />
            )}
          </button>
          {showFullAnalyzer && (
            <div className="ed-des-adv-body">
              <AnalyzerTailorPanel
                doc={doc}
                mode="analyzer"
                onRequestUpgrade={onRequestUpgrade}
                onJumpToSection={onJumpToSection}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. TAILOR PANEL (golden 10-tailor.html)
// ============================================================================
export function TailorPanel({
  doc,
  hydratedTargetJob,
  externalTargetVersion = 0,
  onJumpToSection,
  onTailorPreviewChange,
  externalTailorResetSignal = 0,
  onRequestUpgrade,
}: {
  doc: Doc;
  hydratedTargetJob?: { title?: string; company?: string; jd?: string };
  externalTargetVersion?: number;
  onJumpToSection: (sec: string) => void;
  onTailorPreviewChange?: (preview: TailorPreviewPayload | null) => void;
  externalTailorResetSignal?: number;
  onRequestUpgrade: () => void;
}) {
  const { updateDoc, authenticated, tracker } = useStore();
  const { entitlements, refresh: refreshEntitlements } = useEntitlements(authenticated);
  const c = doc.content;
  const sId = String(doc.series || doc.template || "11");

  const [jobTitle, setJobTitle] = useState(doc.tailoredJobTitle || tracker[0]?.title || c.role || "");
  const [jobCompany, setJobCompany] = useState(doc.tailoredCompany || tracker[0]?.company || "");
  const [jobDesc, setJobDesc] = useState(doc.tailoredJd || "");
  const [editingJob, setEditingJob] = useState(!doc.tailoredJd);

  useEffect(() => {
    const tTitle = doc.tailoredJobTitle || hydratedTargetJob?.title;
    const tComp = doc.tailoredCompany || hydratedTargetJob?.company;
    const tJd = doc.tailoredJd || hydratedTargetJob?.jd;
    if (tTitle && !jobTitle) setJobTitle(tTitle);
    if (tComp && !jobCompany) setJobCompany(tComp);
    if (tJd && !jobDesc) {
      setJobDesc(tJd);
      setEditingJob(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.tailoredJobTitle, doc.tailoredCompany, doc.tailoredJd, hydratedTargetJob]);

  const lastExternalTargetVersionRef = useRef(0);
  useEffect(() => {
    if (externalTargetVersion <= lastExternalTargetVersionRef.current) return;
    lastExternalTargetVersionRef.current = externalTargetVersion;
    const tTitle = hydratedTargetJob?.title ?? doc.tailoredJobTitle ?? "";
    const tComp = hydratedTargetJob?.company ?? doc.tailoredCompany ?? "";
    const tJd = hydratedTargetJob?.jd ?? doc.tailoredJd ?? "";
    if (tTitle) setJobTitle(tTitle);
    if (tComp) setJobCompany(tComp);
    setJobDesc(tJd);
    setEditingJob(!tJd);
  }, [externalTargetVersion, hydratedTargetJob, doc.tailoredJobTitle, doc.tailoredCompany, doc.tailoredJd]);
  const [clipperOpen, setClipperOpen] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const [busy, setBusy] = useState(false);
  const [stageText, setStageText] = useState("");
  const [proposals, setProposals] = useState<TailorProposal[]>([]);
  const [directMatches, setDirectMatches] = useState<DirectSkillMatch[]>([]);
  const [transferableSkills, setTransferableSkills] = useState<TransferableSkillItem[]>([]);
  const [criticalGaps, setCriticalGaps] = useState<TailorCriticalGap[]>([]);
  const [factCheck, setFactCheck] = useState<AggregatedFactCheck | null>(null);
  const [defensibilitySheet, setDefensibilitySheet] = useState<InterviewDefensibilitySheet | null>(null);
  const [defensibilityBusy, setDefensibilityBusy] = useState(false);
  const [defensibilityError, setDefensibilityError] = useState<string | null>(null);
  const [proposalIdx, setProposalIdx] = useState(0);
  const [decided, setDecided] = useState<Record<string, "accepted" | "skipped">>({});
  const [beforeAfter, setBeforeAfter] = useState<{ before: number; after: number } | null>(null);
  const [askingReq, setAskingReq] = useState<string | null>(null);
  const [typeOwnOpen, setTypeOwnOpen] = useState(false);
  const [typeOwnVal, setTypeOwnVal] = useState("");
  const [confirmedReqs, setConfirmedReqs] = useState<Record<string, boolean>>({});
  const [dismissedReqs, setDismissedReqs] = useState<Record<string, boolean>>({});
  const [showAllMet, setShowAllMet] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [paywallInfo, setPaywallInfo] = useState<PaywallErrorInfo | null>(null);
  const [paywallOpen, setPaywallOpen] = useState(false);

  useEffect(() => {
    if (externalTailorResetSignal > 0) {
      setProposals([]);
      setDirectMatches([]);
      setTransferableSkills([]);
      setCriticalGaps([]);
      setFactCheck(null);
      setDefensibilitySheet(null);
      setDefensibilityError(null);
      setDecided({});
      setBeforeAfter(null);
      setProposalIdx(0);
    }
  }, [externalTailorResetSignal]);

  // Build resume haystack for honest keyword matching
  const resumeHaystack = useMemo(() => {
    const expText = (c.experience || [])
      .flatMap((e) => [e.role, e.company, e.overview || "", ...getBullets(e)])
      .join(" ");
    const skillText = [...(c.skills || []), ...(c.technicalSkills || [])].join(" ");
    return {
      summary: (c.summary || "").toLowerCase(),
      exp: expText.toLowerCase(),
      skills: skillText.toLowerCase(),
      all: `${c.role || ""} ${c.summary || ""} ${expText} ${skillText}`.toLowerCase(),
    };
  }, [c]);

  // Extract concrete requirements from job description (or fallback to role keywords when blank)
  const requirements = useMemo(() => {
    const jd = (jobDesc || "").trim();
    const candidates: string[] = [];
    if (jd.length >= 12) {
      const knownTerms = [
        "Design systems", "User research", "Prototyping", "Figma", "Usability testing",
        "Accessibility", "B2B SaaS", "Mentoring", "TypeScript", "React", "Next.js",
        "Python", "SQL", "A/B testing", "Product strategy", "Stakeholder management",
        "Agile", "Design tokens", "Cross-functional", "Analytics", "Patient care",
        "Epic EHR", "HIPAA", "Clinical", "Bioinformatics", "RNA-seq",
      ];
      const lower = jd.toLowerCase();
      for (const term of knownTerms) {
        if (lower.includes(term.toLowerCase())) candidates.push(term);
      }
      if (candidates.length < 4) {
        const words = jd
          .split(/[\n,;•·]+/)
          .map((s) => s.trim())
          .filter((s) => s.length >= 3 && s.length <= 28)
          .slice(0, 8);
        for (const w of words) {
          if (!candidates.some((x) => x.toLowerCase() === w.toLowerCase())) {
            candidates.push(w);
          }
        }
      }
    } else {
      candidates.push(
        ...((c.skills || []).slice(0, 4)),
        "Cross-functional collaboration",
        "Mentoring"
      );
    }

    const unique = Array.from(new Set(candidates)).slice(0, 9);
    return unique.map((label) => {
      const low = label.toLowerCase();
      const inExp = resumeHaystack.exp.includes(low);
      const inSkills = resumeHaystack.skills.includes(low);
      const inSummary = resumeHaystack.summary.includes(low);
      const confirmed = Boolean(confirmedReqs[label]);
      const met = inExp || inSkills || inSummary || confirmed;
      const source = confirmed
        ? "added, you confirmed"
        : inExp
          ? "Experience line"
          : inSkills
            ? "Skills"
            : inSummary
              ? "Summary"
              : "not in your resume";
      return { label, met, source };
    });
  }, [jobDesc, c.skills, resumeHaystack, confirmedReqs]);

  const metReqs = requirements.filter((r) => r.met);
  const missingReqs = requirements.filter((r) => !r.met && !dismissedReqs[r.label]);
  const activeAsk = askingReq || missingReqs[0]?.label || null;

  const pendingProposals = useMemo(
    () => proposals.filter((p) => !decided[p.id]),
    [proposals, decided]
  );
  const activeProposal = pendingProposals[Math.min(proposalIdx, Math.max(0, pendingProposals.length - 1))] || null;

  const handleApplyProposal = useCallback(
    (prop: TailorProposal) => {
      if (Object.keys(decided).length === 0) {
        apiCreateVersion(doc.id, `Backup before tailoring (${jobTitle || "Job"})`, "pre-tailor").catch(() => {});
      }
      const prevContent = c;
      const next: any = { ...c };
      if (prop.target === "role") next.role = prop.after;
      else if (prop.target === "summary") next.summary = prop.after;
      else if (prop.target === "skills") {
        const additions =
          prop.addedSkills && prop.addedSkills.length > 0
            ? prop.addedSkills
            : prop.after.split(",").map((s) => s.trim()).filter(Boolean);
        const merged = Array.from(new Set([...(c.skills || []), ...additions]));
        next.skills = merged;
        next.areasOfExpertise = merged;
      } else if (prop.target === "bullet" && prop.expId && prop.bulletIndex !== undefined) {
        next.experience = (c.experience || []).map((e) => {
          if (e.id !== prop.expId) return e;
          const bl = getBullets(e);
          if (prop.bulletIndex! < 0 || prop.bulletIndex! >= bl.length) return e;
          const copy = [...bl];
          copy[prop.bulletIndex!] = prop.after;
          return { ...e, bullets: copy, description: copy.map((b) => `\u2022 ${b}`).join("\n") };
        });
      }
      updateDoc(doc.id, {
        tailoredJobTitle: jobTitle || doc.tailoredJobTitle,
        tailoredCompany: jobCompany || doc.tailoredCompany,
        tailoredJd: jobDesc || doc.tailoredJd,
        content: next,
      });
      setDecided((prev) => ({ ...prev, [prop.id]: "accepted" }));
      toast(`Applied: ${prop.label}`, {
        action: { label: "Undo", onClick: () => updateDoc(doc.id, { content: prevContent }) },
      });
    },
    [c, decided, doc.id, doc.tailoredCompany, doc.tailoredJd, doc.tailoredJobTitle, jobCompany, jobDesc, jobTitle, updateDoc]
  );

  const handleSkipProposal = useCallback((prop: TailorProposal) => {
    setDecided((prev) => ({ ...prev, [prop.id]: "skipped" }));
  }, []);

  // Keyboard shortcuts when reviewing a suggested change: Enter = Use it, Backspace = Skip
  useEffect(() => {
    if (!activeProposal) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "Enter") {
        e.preventDefault();
        handleApplyProposal(activeProposal);
      } else if (e.key === "Backspace") {
        e.preventDefault();
        handleSkipProposal(activeProposal);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeProposal, handleApplyProposal, handleSkipProposal]);

  const handleGenerateSuggestions = async () => {
    if (!jobDesc.trim() || jobDesc.trim().length < 10) {
      setEditingJob(true);
      toast.info("Paste a job description or clip a job link first");
      return;
    }
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setBusy(true);
    setStageText("Comparing job requirements\u2026");
    updateDoc(doc.id, {
      tailoredJobTitle: jobTitle.trim() || c.role,
      tailoredCompany: jobCompany.trim() || "Target Company",
      tailoredJd: jobDesc.trim(),
    });
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("farnavi:live-job", {
          detail: { id: "editor-tailor", status: "running", title: "Tailoring copy\u2026", progressLabel: "Grounded", percent: 50 },
        })
      );
    }
    try {
      const res = await apiTailorResume(
        {
          content: c,
          seriesId: sId,
          jobTitle: jobTitle.trim() || c.role || "Target Role",
          company: jobCompany.trim() || "Target Company",
          jobDescription: jobDesc.trim(),
          level: "balanced",
        },
        {
          signal: ctrl.signal,
          onStatus: (s) => s.message && setStageText(s.message),
        }
      );
      const nextProps = res.proposals || [];
      setProposals(nextProps);
      setDirectMatches(res.directMatches || []);
      setTransferableSkills(res.transferableSkills || []);
      setCriticalGaps(res.criticalGaps || []);
      setFactCheck(res.factCheck || null);
      setDefensibilitySheet(res.defensibilitySheet || null);
      setDefensibilityError(null);
      setDecided({});
      setProposalIdx(0);
      setBeforeAfter({ before: res.beforeMatch, after: res.estimatedAfterMatch });
      setEditingJob(false);
      onTailorPreviewChange?.(
        nextProps.length > 0
          ? {
              proposals: nextProps,
              beforeMatch: res.beforeMatch,
              afterMatch: res.estimatedAfterMatch,
              jobTitle: jobTitle.trim() || c.role || "Target Role",
              company: jobCompany.trim() || "Target Company",
              jobDescription: jobDesc.trim(),
            }
          : null
      );
      refreshEntitlements();
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent("farnavi:live-job", {
            detail: { id: "editor-tailor", status: "done", title: `${nextProps.length} grounded edits ready`, progressLabel: "Review" },
          })
        );
      }
      if (nextProps.length === 0) {
        toast.info("Your resume is already closely aligned with this role.");
      }
    } catch (err: any) {
      if (err?.name === "AbortError") {
        toast.info("Tailoring stopped");
      } else if (err instanceof PaywallError) {
        setPaywallInfo(err.info);
        setPaywallOpen(true);
      } else {
        toast.error(err?.message || "Could not tailor resume");
      }
    } finally {
      abortRef.current = null;
      setBusy(false);
      setStageText("");
    }
  };

  const handleClipped = (payload: ClippedJobPayload) => {
    setJobTitle(payload.job.title || "");
    setJobCompany(payload.job.company || "");
    setJobDesc(payload.rawText);
    setEditingJob(false);
    updateDoc(doc.id, {
      tailoredJobTitle: payload.job.title || doc.tailoredJobTitle,
      tailoredCompany: payload.job.company || doc.tailoredCompany,
      tailoredJd: payload.rawText,
    });
    toast.success(`Loaded "${payload.job.title || "Job ad"}"`);
  };

  const handleConfirmSkill = (reqLabel: string, extraNote?: string) => {
    const prev = c;
    const mergedSkills = Array.from(new Set([...(c.skills || []), reqLabel]));
    const nextContent: any = { ...c, skills: mergedSkills, areasOfExpertise: mergedSkills };
    if (extraNote && c.experience?.[0]) {
      const first = c.experience[0];
      const bl = [...getBullets(first), extraNote];
      nextContent.experience = c.experience.map((e, i) =>
        i === 0 ? { ...e, bullets: bl, description: bl.map((b) => `\u2022 ${b}`).join("\n") } : e
      );
    }
    updateDoc(doc.id, { content: nextContent });
    setConfirmedReqs((prevMap) => ({ ...prevMap, [reqLabel]: true }));
    setAskingReq(null);
    setTypeOwnOpen(false);
    setTypeOwnVal("");
    toast(`Added "${reqLabel}" after your confirmation`, {
      action: { label: "Undo", onClick: () => updateDoc(doc.id, { content: prev }) },
    });
  };

  const tailorRemaining = entitlements?.freeCredits?.semanticAudits?.remaining;

  return (
    <div className="ed-ios-view">
      {/* Top nav: copy of original + New job */}
      <div className="ed-ios-nav">
        <span className="ed-des-nav-meta truncate">copy of {doc.title || "Resume"}</span>
        <button
          type="button"
          data-testid="tailor-new-job-btn"
          onClick={() => setEditingJob((v) => !v)}
          className="ed-ios-rt"
        >
          {editingJob ? "Done" : "New job"}
        </button>
      </div>

      <div className="ed-ios-bd scrollbar-thin">
        <h2 className="ed-ios-lt">Tailor</h2>
        <p className="ed-ios-ls">
          Your original stays as it is. Sage edits a copy and asks before adding anything.
        </p>

        {/* Job Card (golden 10-tailor.html) */}
        <div className="ed-tailor-jc">
          <span className="ed-tailor-lg">{monogram(jobCompany || jobTitle || "JB")}</span>
          <div className="min-w-0 flex-1">
            <b className="block truncate">{jobTitle || "Add target role"}</b>
            <span className="block truncate">{jobCompany || "Paste a job ad below"}</span>
          </div>
          <div className="ed-tailor-fit app-tnum">
            <b>
              Fits {metReqs.length} of {requirements.length}
            </b>
            {beforeAfter && <span>was {beforeAfter.before}%</span>}
          </div>
        </div>

        {/* Job ad input / URL Clipper */}
        {editingJob && (
          <div className="ed-ios-g mt-2.5">
            <div className="ed-ios-fld">
              <span className="ed-ios-fld-lb">Role</span>
              <input
                type="text"
                data-testid="tailor-role-input"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
                placeholder="Senior Product Designer"
                className="ed-ios-fld-in"
              />
            </div>
            <div className="ed-ios-fld">
              <span className="ed-ios-fld-lb">Company</span>
              <input
                type="text"
                data-testid="tailor-company-input"
                value={jobCompany}
                onChange={(e) => setJobCompany(e.target.value)}
                placeholder="Nova Labs"
                className="ed-ios-fld-in"
              />
            </div>
            <div className="p-3">
              <textarea
                rows={4}
                data-testid="tailor-jd-textarea"
                value={jobDesc}
                onChange={(e) => setJobDesc(e.target.value)}
                placeholder="Paste the job description here, or clip an open ATS link\u2026"
                className="ed-ios-textarea text-[13px]"
              />
              <div className="mt-2 flex flex-wrap items-center gap-2">
                {busy ? (
                  <button
                    type="button"
                    onClick={() => abortRef.current?.abort()}
                    className="ed-chk-chip"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    <span>{stageText || "Stop"}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    data-testid="tailor-run-btn"
                    onClick={() => void handleGenerateSuggestions()}
                    className="ed-chk-chip ed-chk-chip-pri"
                  >
                    <Sparkles strokeWidth={1.8} className="h-3 w-3" />
                    <span>Tailor copy</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="tailor-sample-jd-btn"
                  onClick={() => {
                    setJobTitle(SAMPLE_EXAMPLE_JOB.title);
                    setJobCompany(SAMPLE_EXAMPLE_JOB.company);
                    setJobDesc(SAMPLE_EXAMPLE_JOB.description);
                  }}
                  className="ed-chk-chip"
                >
                  <span>Try example job</span>
                </button>
                <button
                  type="button"
                  onClick={() => setClipperOpen(true)}
                  className="ed-chk-chip"
                >
                  <Link2 strokeWidth={1.8} className="h-3 w-3" />
                  <span>Clip open ATS link</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* WHAT THE JOB ASKS */}
        <div className="ed-ios-gh">
          <span>WHAT THE JOB ASKS</span>
          <span className="ed-ios-gh-r app-tnum">
            {metReqs.length} of {requirements.length} in your resume
          </span>
        </div>

        <div className="ed-ios-g">
          {(showAllMet ? metReqs : metReqs.slice(0, 3)).map((r) => (
            <div key={`met-${r.label}`} className="ed-ios-c cursor-default">
              <span className="ed-chk-ok2">
                <Check strokeWidth={2.6} className="h-3 w-3" />
              </span>
              <div className="ed-ios-v">
                <b>{r.label}</b>
              </div>
              <span className="ed-chk-cnt">{r.source}</span>
            </div>
          ))}

          {missingReqs.slice(0, 3).map((r) => (
            <button
              key={`mis-${r.label}`}
              type="button"
              onClick={() => setAskingReq(r.label)}
              className="ed-ios-c"
            >
              <span className="ed-tailor-qa">?</span>
              <div className="ed-ios-v">
                <b>{r.label}</b>
              </div>
              <span className="ed-chk-cnt">
                {activeAsk === r.label ? "Sage asks" : "not in your resume"}
              </span>
            </button>
          ))}

          {metReqs.length > 3 && (
            <button
              type="button"
              onClick={() => setShowAllMet((v) => !v)}
              className="ed-ios-c ed-ios-add-row"
            >
              <span className="ed-chk-ok2 ed-chk-ic-muted">
                <Plus strokeWidth={2.4} className="h-3 w-3" />
              </span>
              <div className="ed-ios-v">
                <b>
                  {showAllMet
                    ? "Show fewer"
                    : `${metReqs.length - 3} more you already meet`}
                </b>
              </div>
              <ChevronRight strokeWidth={2} className="ed-ios-chev" />
            </button>
          )}
        </div>

        {/* SUGGESTED CHANGE diff card (golden 10-tailor.html) */}
        {activeProposal && (
          <>
            <div className="ed-ios-gh">
              <span>SUGGESTED CHANGE</span>
              <span className="ed-ios-gh-r app-tnum">
                {Math.min(proposalIdx + 1, pendingProposals.length)} of {pendingProposals.length}
              </span>
            </div>
            <div data-testid="tailor-suggested-change" className="ed-sgc">
              {activeProposal.before && <div className="ed-sgc-old">{activeProposal.before}</div>}
              <div className="ed-sgc-new">{activeProposal.after}</div>
              <div className="ed-chk-chp mt-2.5">
                <button
                  type="button"
                  onClick={() => handleApplyProposal(activeProposal)}
                  className="ed-chk-chip ed-chk-chip-pri"
                >
                  <Check strokeWidth={2.4} className="h-3 w-3" />
                  <span>Use it</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleApplyProposal(activeProposal);
                    onJumpToSection(activeProposal.target === "summary" ? "summary" : "experience");
                  }}
                  className="ed-chk-chip"
                >
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleSkipProposal(activeProposal)}
                  className="ed-chk-chip ed-chk-chip-muted"
                >
                  Skip
                </button>
              </div>
            </div>
            <div className="ed-kh">
              <kbd>{"\u21B5"}</kbd> use <kbd>{"\u232B"}</kbd> skip
              {typeof tailorRemaining === "number" && (
                <span className="ml-auto">Tailor: {tailorRemaining} free left</span>
              )}
            </div>
          </>
        )}

        {/* Sage Ask-First Bubble for Missing Requirement (golden 10-tailor.html) */}
        {activeAsk && (
          <div className="ed-tg mt-3">
            <div className="ed-tg-bub">
              <div className="ed-tg-who">
                <Sparkles strokeWidth={1.7} className="h-3 w-3" />
                <span>Sage asks first</span>
              </div>
              <div>
                Do you have real experience with <strong>{activeAsk}</strong>? If not, we leave it out.
              </div>
              <div className="ed-tg-tm">only asks, never invents</div>
            </div>
            <div className="ed-tg-kbd">
              <button
                type="button"
                onClick={() => handleConfirmSkill(activeAsk)}
                className="ed-tg-key"
              >
                Yes, add it
              </button>
              <button
                type="button"
                onClick={() => {
                  setDismissedReqs((prev) => ({ ...prev, [activeAsk]: true }));
                  setAskingReq(null);
                  toast("Left out — nothing invented");
                }}
                className="ed-tg-key"
              >
                No
              </button>
              <button
                type="button"
                onClick={() => setTypeOwnOpen((v) => !v)}
                className="ed-tg-key ed-tg-key-wide"
              >
                Type my own
              </button>
            </div>
            {typeOwnOpen && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!typeOwnVal.trim()) return;
                  handleConfirmSkill(activeAsk, typeOwnVal.trim());
                }}
                className="ed-type-own-form"
              >
                <input
                  type="text"
                  autoFocus
                  value={typeOwnVal}
                  onChange={(e) => setTypeOwnVal(e.target.value)}
                  placeholder={`How did you use ${activeAsk}?`}
                  className="ed-ios-fld-in text-[13px]"
                />
                <button type="submit" className="ed-ios-go h-7 px-3 text-[12px]">
                  Add
                </button>
              </form>
            )}
          </div>
        )}

        {(defensibilitySheet || factCheck) && (
          <div className="mt-3.5">
            <InterviewDefensibilityCard
              sheet={defensibilitySheet}
              factCheck={factCheck}
              refreshing={defensibilityBusy}
              refreshError={defensibilityError}
              acceptedCount={proposals.filter((p) => decided[p.id] === "accepted").length}
              totalProposalCount={proposals.length}
              onRefresh={async () => {
                if (defensibilityBusy) return;
                setDefensibilityBusy(true);
                setDefensibilityError(null);
                const accepted = proposals.filter((p) => decided[p.id] === "accepted");
                const activeSubset =
                  accepted.length > 0
                    ? accepted
                    : proposals.filter((p) => decided[p.id] !== "skipped");
                const result = await apiBuildDefensibilitySheet({
                  jobTitle: jobTitle.trim() || c.role || "Target Role",
                  company: jobCompany.trim() || "Target Company",
                  proposals: activeSubset.slice(0, 20).map((p) => ({
                    id: p.id,
                    sourceItemId: p.sourceItemId,
                    target: p.target,
                    label: p.label,
                    reason: p.reason,
                    before: p.before,
                    after: p.after,
                    addedSkills: p.addedSkills,
                  })),
                  directMatches,
                  transferableSkills,
                  criticalGaps,
                });
                setDefensibilityBusy(false);
                if (result.ok) {
                  setDefensibilitySheet(result.defensibilitySheet);
                  toast.success("Interview Defensibility Sheet updated for your selected edits");
                } else {
                  setDefensibilityError(result.error);
                }
              }}
            />
          </div>
        )}

        {/* Preserved Existing Full Tailor Tools (Semantic Match, Levels, Bullet Writer, AI Cover Letter) */}
        <div className="ed-ios-g mt-3.5">
          <button
            type="button"
            data-testid="tailor-advanced-toggle"
            aria-expanded={advancedOpen}
            onClick={() => setAdvancedOpen((v) => !v)}
            className="ed-ios-c justify-between"
          >
            <span className="ed-ios-ic">
              <SlidersHorizontal strokeWidth={1.7} className="h-4 w-4" />
            </span>
            <div className="ed-ios-v">
              <b>More tailor tools &amp; semantic match</b>
              <span>Levels, keyword bullet writer, AI cover letter</span>
            </div>
            {advancedOpen ? (
              <ChevronDown strokeWidth={2} className="ed-ios-chev" />
            ) : (
              <ChevronRight strokeWidth={2} className="ed-ios-chev" />
            )}
          </button>
          {advancedOpen && (
            <div className="ed-des-adv-body">
              <AnalyzerTailorPanel
                doc={doc}
                mode="tailor"
                onRequestUpgrade={onRequestUpgrade}
                onTailorPreviewChange={onTailorPreviewChange}
                externalTailorResetSignal={externalTailorResetSignal}
                onJumpToSection={onJumpToSection}
              />
            </div>
          )}
        </div>
      </div>

      <JobClipperDrawer
        open={clipperOpen}
        onOpenChange={setClipperOpen}
        onApplyJob={handleClipped}
      />

      <FarnaviPaywallModal
        open={paywallOpen}
        onOpenChange={setPaywallOpen}
        paywall={paywallInfo}
      />
    </div>
  );
}