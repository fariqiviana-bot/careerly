"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
} from "lucide-react";
import type { Doc, ResumeContent } from "@/lib/store";
import {
  evaluateResumeScoreChecklist,
  type ChecklistCategory,
  type ChecklistItem,
  type ResumeScoreChecklistReport,
} from "@/lib/resume-score-checklist";
import { cn, pluralize } from "@/lib/utils";

type FilterKey = "all" | "issues" | ChecklistCategory;

const FILTER_OPTIONS: Array<{ id: FilterKey; label: string }> = [
  { id: "all", label: "All" },
  { id: "issues", label: "Issues Only" },
  { id: "ats", label: "ATS & Structure" },
  { id: "length", label: "Length" },
  { id: "hygiene", label: "Writing Hygiene" },
  { id: "impact", label: "Impact" },
];

export function ResumeScoreChecklist({ doc }: { doc: Doc }) {
  const seriesId = String(doc?.series || doc?.template || "11");
  const compute = () =>
    evaluateResumeScoreChecklist({
      content: (doc?.content || {}) as unknown as Partial<ResumeContent>,
      seriesId,
    });

  const [report, setReport] = useState<ResumeScoreChecklistReport>(compute);
  const [filter, setFilter] = useState<FilterKey>("all");
  const isFirstRenderRef = useRef(true);

  useEffect(() => {
    if (isFirstRenderRef.current) {
      isFirstRenderRef.current = false;
      return;
    }
    const timer = window.setTimeout(() => {
      setReport(
        evaluateResumeScoreChecklist({
          content: (doc?.content || {}) as unknown as Partial<ResumeContent>,
          seriesId,
        })
      );
    }, 100);
    return () => window.clearTimeout(timer);
  }, [doc?.content, seriesId]);

  const visibleItems = useMemo(() => {
    if (filter === "all") return report.items;
    if (filter === "issues") return report.items.filter((i) => i.status !== "pass");
    return report.items.filter((i) => i.category === filter);
  }, [filter, report.items]);

  const scoreTone =
    report.score >= 85
      ? "border-[#c3cfc4] bg-[#eef3ee] text-[#2e4636]"
      : report.score >= 60
      ? "border-[#d8c9a8] bg-[#f8f3e6] text-[#6d5218]"
      : "border-[#dfc0b8] bg-[#fdf1ee] text-[#8f3d22]";

  const renderStatusIcon = (status: ChecklistItem["status"]) => {
    if (status === "pass") {
      return <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2e4636]" />;
    }
    if (status === "warning") {
      return <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8a651a]" />;
    }
    return <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8f3d22]" />;
  };

  return (
    <section
      data-testid="resume-score-checklist"
      aria-label="Deterministic Resume Score Checklist"
      className="rounded-2xl border border-[#dad5cb] bg-white p-3.5 text-[#202124]"
    >
      {/* Header & Honest Score */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={cn(
              "flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl border text-center",
              scoreTone
            )}
          >
            <span
              data-testid="checklist-score-value"
              className="text-[17px] font-bold leading-none tabular-nums"
            >
              {report.score}
            </span>
            <span className="mt-0.5 text-[9.5px] font-medium opacity-80">/ 100</span>
          </div>

          <div className="min-w-0">
            <h3 className="text-[13px] font-semibold text-[#1d2a22] leading-tight">
              Resume Score Checklist
            </h3>
            <p className="mt-0.5 text-[11.5px] text-[#4a5a4f] tabular-nums">
              {report.passedCount} / {report.totalCount} passed ·{" "}
              <span
                data-testid="checklist-issue-count"
                className={cn(
                  "font-semibold",
                  report.issueCount === 0 ? "text-[#2e4636]" : "text-[#8f3d22]"
                )}
              >
                {report.issueCount} {report.issueCount === 1 ? "issue" : "issues"}
              </span>
            </p>
            <p className="mt-0.5 text-[10.5px] text-[#5c6b60]">
              {pluralize(report.wordCount, "word")} · target {report.recommendedWordRange[0]}–
              {report.recommendedWordRange[1]} ({report.isSeniorProfile ? "senior" : "standard"})
            </p>
          </div>
        </div>
      </div>

      {/* 100% Free Unlocked Badge */}
      <div className="mt-2.5 flex items-center gap-1.5 rounded-xl border border-[#c3cfc4] bg-[#eef3ee] px-2.5 py-1.5 text-[11px] font-medium text-[#2e4636]">
        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[#2e4636]" />
        <span>100% Free · All {report.totalCount} checks unlocked</span>
      </div>

      {/* Category Filter Pills */}
      <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Checklist filters">
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.id;
          const count =
            opt.id === "all"
              ? report.totalCount
              : opt.id === "issues"
              ? report.issueCount
              : report.categories[opt.id].total;
          return (
            <button
              key={opt.id}
              type="button"
              role="tab"
              aria-selected={active}
              data-testid={opt.id === "issues" ? "checklist-filter-issues" : `checklist-filter-${opt.id}`}
              onClick={() => setFilter(opt.id)}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                active
                  ? "border-[#2e4636] bg-[#2e4636] text-[#f7f4ee]"
                  : "border-[#dad5cb] bg-[#f1efe9] text-[#4a5a4f] hover:border-[#a1aba0] hover:text-[#1d2a22]"
              )}
            >
              <span>{opt.label}</span>
              <span className={cn("tabular-nums text-[10px]", active ? "opacity-85" : "text-[#5c6b60]")}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Checklist Items (100% visible, zero gating) */}
      <div className="mt-3 space-y-1.5 max-h-[380px] overflow-y-auto pr-0.5 scrollbar-thin">
        {visibleItems.length === 0 ? (
          <div className="rounded-xl border border-[#c3cfc4] bg-[#eef3ee]/70 px-3 py-2.5 text-[12px] text-[#2e4636]">
            Zero issues in this view — every check here passed.
          </div>
        ) : (
          visibleItems.map((item) => (
            <div
              key={item.id}
              data-testid={`checklist-item-${item.id}`}
              className={cn(
                "rounded-xl border px-2.5 py-2 text-left",
                item.status === "pass"
                  ? "border-[#ece7de] bg-[#faf9f6]"
                  : item.status === "warning"
                  ? "border-[#e4d7bc] bg-[#fdfaf2]"
                  : "border-[#e6ccc5] bg-[#fef7f5]"
              )}
            >
              <div className="flex items-start gap-2">
                {renderStatusIcon(item.status)}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[#1d2a22] leading-snug">
                      {item.title}
                    </span>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide",
                        item.status === "pass"
                          ? "bg-[#eef3ee] text-[#2e4636]"
                          : item.status === "warning"
                          ? "bg-[#f3ead4] text-[#6d5218]"
                          : "bg-[#f9e4de] text-[#8f3d22]"
                      )}
                    >
                      {item.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-[#4a5a4f]">
                    {item.detail}
                  </p>
                  {item.matches && item.matches.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {item.matches.map((m) => (
                        <span
                          key={m}
                          className="rounded-md border border-[#dad5cb] bg-white px-1.5 py-0.5 font-mono text-[10px] text-[#8f3d22]"
                        >
                          {m}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}