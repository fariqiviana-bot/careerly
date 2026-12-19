"use client";

import React, { useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Loader2,
  MessageSquareQuote,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import type {
  AggregatedFactCheck,
  InterviewDefensibilitySheet,
} from "@/lib/ai/defensibility-types";
import { cn, pluralize } from "@/lib/utils";

interface InterviewDefensibilityCardProps {
  sheet: InterviewDefensibilitySheet | null;
  factCheck?: AggregatedFactCheck | null;
  refreshing?: boolean;
  refreshError?: string | null;
  acceptedCount?: number;
  totalProposalCount?: number;
  onRefresh?: () => void | Promise<void>;
  className?: string;
}

function buildPrepSheetMarkdown(
  sheet: InterviewDefensibilitySheet,
  factCheck?: AggregatedFactCheck | null
): string {
  const lines: string[] = [];
  lines.push(`# Interview Defensibility Sheet — ${sheet.jobTitle} (${sheet.company})`);
  lines.push("");

  const quarantined = factCheck?.unverifiedMetricsQuarantined?.length || 0;
  const cliches = factCheck?.clichesCleaned?.length || 0;
  lines.push(
    quarantined === 0 && cliches === 0
      ? "Fact-Guard Status: Fact-Locked · Zero fabricated metrics"
      : `Fact-Guard Status: Fact-Locked · ${pluralize(quarantined, "unverified metric")} replaced · ${pluralize(cliches, "cliche")} cleaned`
  );
  lines.push(
    `Summary: ${pluralize(sheet.summary.totalChanges, "change")} · ${pluralize(sheet.summary.metricsToVerifyCount, "metric")} to verify · ${pluralize(sheet.summary.transferableCount, "transferable bridge")} · ${pluralize(sheet.summary.gapCount, "honest gap")}`
  );
  if (sheet.summary.readinessNote) {
    lines.push(`Readiness Note: ${sheet.summary.readinessNote}`);
  }

  if (sheet.defendChanges.length > 0) {
    lines.push("", "## 1. Defend Your Changes");
    sheet.defendChanges.forEach((item, idx) => {
      lines.push(`${idx + 1}. ${item.label} [${item.target}]`);
      lines.push(`   - Before: ${item.before}`);
      lines.push(`   - After: ${item.after}`);
      if (item.placeholdersToFill.length > 0) {
        lines.push(`   - Verify placeholders before sending: ${item.placeholdersToFill.join(", ")}`);
      }
      lines.push(`   - Talking point: ${item.talkingPoint}`);
    });
  }

  if (sheet.transferableBridges.length > 0) {
    lines.push("", "## 2. Transferable Skill Bridges");
    sheet.transferableBridges.forEach((bridge, idx) => {
      lines.push(`${idx + 1}. Requirement: ${bridge.jdRequirement}`);
      lines.push(`   - Source resume evidence: ${bridge.sourceEvidence}`);
      lines.push(`   - Suggested answer: ${bridge.suggestedAnswer}`);
    });
  }

  if (sheet.gapHonestyScripts.length > 0) {
    lines.push("", "## 3. Honest Gap Pivot Scripts");
    sheet.gapHonestyScripts.forEach((gap, idx) => {
      lines.push(`${idx + 1}. Gap: ${gap.keyword}`);
      lines.push(`   - Reason: ${gap.reason}`);
      lines.push(`   - Honest pivot script: ${gap.honestPivotScript}`);
    });
  }

  return lines.join("\n");
}

export function InterviewDefensibilityCard({
  sheet,
  factCheck,
  refreshing = false,
  refreshError = null,
  acceptedCount = 0,
  totalProposalCount = 0,
  onRefresh,
  className,
}: InterviewDefensibilityCardProps) {
  const [openDefend, setOpenDefend] = useState(true);
  const [openBridges, setOpenBridges] = useState(true);
  const [openGaps, setOpenGaps] = useState(true);
  const [copied, setCopied] = useState(false);

  if (!sheet && !factCheck) return null;

  const quarantined = factCheck?.unverifiedMetricsQuarantined || [];
  const cliches = factCheck?.clichesCleaned || [];
  const hadSanitizations = quarantined.length > 0 || cliches.length > 0;

  const factBadgeLabel = !hadSanitizations
    ? "Fact-Locked · Zero fabricated metrics"
    : [
        "Fact-Locked",
        quarantined.length > 0
          ? `${quarantined.length} unverified metric${quarantined.length === 1 ? "" : "s"} replaced`
          : null,
        cliches.length > 0
          ? `${cliches.length} cliche${cliches.length === 1 ? "" : "s"} cleaned`
          : null,
      ]
        .filter(Boolean)
        .join(" · ");

  const handleCopy = async () => {
    if (!sheet) return;
    try {
      const text = buildPrepSheetMarkdown(sheet, factCheck);
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success("Interview Defensibility Prep Sheet copied");
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Could not copy prep sheet to clipboard");
    }
  };

  return (
    <section
      data-testid="interview-defensibility-card"
      className={cn(
        "rounded-[20px] border border-[#c3cfc4] bg-white p-4 text-[#202124] space-y-3.5",
        className
      )}
    >
      {/* Top Header + Fact-Guard Provenance Badge */}
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#1d2a22]">
              <MessageSquareQuote className="h-4 w-4 shrink-0 text-[#2e4636]" />
              <span>Interview Defensibility Sheet</span>
            </span>
            <span
              data-testid="fact-guard-badge"
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                hadSanitizations
                  ? "border-[#d8c49b] bg-[#fbf5e6] text-[#7a5414]"
                  : "border-[#a1aba0] bg-[#e9f0ea] text-[#2e4636]"
              )}
            >
              {hadSanitizations ? (
                <ShieldAlert className="h-3 w-3 shrink-0" />
              ) : (
                <ShieldCheck className="h-3 w-3 shrink-0" />
              )}
              <span>{factBadgeLabel}</span>
            </span>
          </div>
          {sheet && (
            <p className="text-[11.5px] leading-relaxed text-[#4a5a4f]">
              {sheet.summary.readinessNote ||
                `Grounded interview defense notes for ${sheet.jobTitle} at ${sheet.company}.`}
            </p>
          )}
        </div>

        {/* Actions: Refresh for Accepted Edits + Copy Prep Sheet */}
        <div className="flex flex-wrap items-center gap-1.5">
          {onRefresh && (
            <button
              type="button"
              data-testid="defensibility-refresh-btn"
              disabled={refreshing}
              onClick={() => void onRefresh()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#c3cfc4] bg-[#f1efe9] px-3 py-1.5 text-[11.5px] font-medium text-[#1d2a22] transition-colors hover:bg-[#e7e4dc] cursor-pointer disabled:opacity-60"
            >
              {refreshing ? (
                <Loader2 className="h-3 w-3 animate-spin" />
              ) : (
                <RefreshCw className="h-3 w-3" />
              )}
              <span>
                {acceptedCount > 0
                  ? `Refresh for Accepted (${acceptedCount})`
                  : totalProposalCount > 0
                    ? "Refresh for Accepted Edits"
                    : "Refresh Prep Sheet"}
              </span>
            </button>
          )}
          {sheet && (
            <button
              type="button"
              data-testid="defensibility-copy-btn"
              onClick={() => void handleCopy()}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#2e4636] bg-[#2e4636] px-3 py-1.5 text-[11.5px] font-medium text-[#f7f4ee] transition-colors hover:bg-[#23362a] cursor-pointer"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              <span>{copied ? "Copied" : "Copy Prep Sheet"}</span>
            </button>
          )}
        </div>
      </div>

      {/* Non-blocking Refresh Error Notice (keeps last valid sheet visible) */}
      {refreshError && (
        <div
          role="status"
          data-testid="defensibility-refresh-error"
          className="flex items-start gap-2 rounded-[12px] border border-[#d8c49b] bg-[#fbf5e6] px-3 py-2 text-[11.5px] text-[#7a5414]"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            {refreshError} Showing your last verified defensibility sheet below.
          </span>
        </div>
      )}

      {/* Optional Quarantined Metric / Cliche Provenance Details */}
      {hadSanitizations && (
        <div className="rounded-[12px] border border-[#e3d7be] bg-[#fbf5e6]/70 px-3 py-2 text-[11px] text-[#6d4b12] space-y-1">
          {quarantined.length > 0 && (
            <div>
              <strong>Sanitized unverified figures:</strong> {quarantined.join(", ")} (replaced with
              explicit verification placeholders so nothing is fabricated).
            </div>
          )}
          {cliches.length > 0 && (
            <div>
              <strong>AI cliches removed:</strong> {cliches.join(", ")}.
            </div>
          )}
        </div>
      )}

      {sheet && (
        <>
          {/* Scannable Summary Strip */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <div className="rounded-[12px] border border-[#dad5cb] bg-[#f1efe9]/70 px-3 py-2">
              <div className="text-[10.5px] font-medium text-[#5c6b60]">Changes to Defend</div>
              <div className="mt-0.5 text-[16px] font-semibold text-[#1d2a22]">
                {sheet.summary.totalChanges}
              </div>
            </div>
            <div className="rounded-[12px] border border-[#dad5cb] bg-[#f1efe9]/70 px-3 py-2">
              <div className="text-[10.5px] font-medium text-[#5c6b60]">Metrics to Verify</div>
              <div
                className={cn(
                  "mt-0.5 text-[16px] font-semibold",
                  sheet.summary.metricsToVerifyCount > 0 ? "text-[#8f3d22]" : "text-[#2e4636]"
                )}
              >
                {sheet.summary.metricsToVerifyCount}
              </div>
            </div>
            <div className="rounded-[12px] border border-[#dad5cb] bg-[#f1efe9]/70 px-3 py-2">
              <div className="text-[10.5px] font-medium text-[#5c6b60]">Transferable Bridges</div>
              <div className="mt-0.5 text-[16px] font-semibold text-[#1d2a22]">
                {sheet.summary.transferableCount}
              </div>
            </div>
            <div className="rounded-[12px] border border-[#dad5cb] bg-[#f1efe9]/70 px-3 py-2">
              <div className="text-[10.5px] font-medium text-[#5c6b60]">Honest Gaps</div>
              <div className="mt-0.5 text-[16px] font-semibold text-[#1d2a22]">
                {sheet.summary.gapCount}
              </div>
            </div>
          </div>

          {/* Section 1: Defend Your Changes */}
          <div className="rounded-[14px] border border-[#dad5cb] bg-[#f7f4ee]/60">
            <button
              type="button"
              onClick={() => setOpenDefend((v) => !v)}
              aria-expanded={openDefend}
              className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-[12px] font-semibold text-[#1d2a22] cursor-pointer"
            >
              <span>Defend Your Changes ({sheet.defendChanges.length})</span>
              {openDefend ? (
                <ChevronDown className="h-3.5 w-3.5 text-[#5c6b60]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[#5c6b60]" />
              )}
            </button>
            {openDefend && (
              <div className="border-t border-[#e5e0d7] px-3.5 py-3 space-y-2.5">
                {sheet.defendChanges.length === 0 ? (
                  <p className="text-[11.5px] text-[#5c6b60]">
                    No resume edits selected for defense yet. Accept or keep edits above and click
                    Refresh.
                  </p>
                ) : (
                  sheet.defendChanges.map((item) => (
                    <div
                      key={item.proposalId}
                      className="rounded-[12px] border border-[#dad5cb] bg-white p-3 space-y-2 text-[11.5px]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-semibold text-[#1d2a22]">{item.label}</span>
                        <div className="flex flex-wrap items-center gap-1">
                          <span className="rounded-full border border-[#dad5cb] bg-[#f1efe9] px-2 py-0.5 text-[10px] font-medium text-[#4a5a4f]">
                            {item.target}
                          </span>
                          {item.placeholdersToFill.map((ph) => (
                            <span
                              key={ph}
                              data-testid="defensibility-placeholder-badge"
                              className="rounded-full border border-[#d9aba1] bg-[#fdf1ee] px-2 py-0.5 text-[10px] font-semibold text-[#8f3d22]"
                            >
                              Verify {ph}
                            </span>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        <div className="rounded-[10px] border border-[#ece7de] bg-[#f7f4ee] p-2 text-[11px] text-[#5c6b60]">
                          <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#6f7d73]">
                            Source (Before)
                          </div>
                          <div className="whitespace-pre-wrap break-words">{item.before}</div>
                        </div>
                        <div className="rounded-[10px] border border-[#c3cfc4] bg-[#f2f6f2] p-2 text-[11px] text-[#1d2a22]">
                          <div className="mb-0.5 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[#2e4636]">
                            <ArrowRight className="h-2.5 w-2.5" />
                            <span>Tailored (After)</span>
                          </div>
                          <div className="whitespace-pre-wrap break-words">{item.after}</div>
                        </div>
                      </div>

                      <div className="rounded-[10px] border border-[#e5e0d7] bg-[#faf9f6] px-2.5 py-2 text-[11.5px] leading-relaxed text-[#202124]">
                        <span className="font-semibold text-[#2e4636]">Interview talking point: </span>
                        <span>{item.talkingPoint}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Section 2: Transferable Skill Bridges */}
          <div className="rounded-[14px] border border-[#dad5cb] bg-[#f7f4ee]/60">
            <button
              type="button"
              onClick={() => setOpenBridges((v) => !v)}
              aria-expanded={openBridges}
              className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-[12px] font-semibold text-[#1d2a22] cursor-pointer"
            >
              <span>Transferable Skill Bridges ({sheet.transferableBridges.length})</span>
              {openBridges ? (
                <ChevronDown className="h-3.5 w-3.5 text-[#5c6b60]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[#5c6b60]" />
              )}
            </button>
            {openBridges && (
              <div className="border-t border-[#e5e0d7] px-3.5 py-3 space-y-2">
                {sheet.transferableBridges.length === 0 ? (
                  <p className="text-[11.5px] text-[#5c6b60]">
                    No indirect transferable bridges required for this role.
                  </p>
                ) : (
                  sheet.transferableBridges.map((bridge, idx) => (
                    <div
                      key={`${bridge.jdRequirement}-${idx}`}
                      className="rounded-[12px] border border-[#dad5cb] bg-white p-3 space-y-1.5 text-[11.5px]"
                    >
                      <div className="font-semibold text-[#1d2a22]">{bridge.jdRequirement}</div>
                      <div className="text-[11px] text-[#4a5a4f]">
                        <span className="font-semibold text-[#2e4636]">Your resume evidence: </span>
                        <span>{bridge.sourceEvidence}</span>
                      </div>
                      <div className="rounded-[10px] border border-[#e5e0d7] bg-[#faf9f6] px-2.5 py-2 text-[11.5px] leading-relaxed text-[#202124]">
                        <span className="font-semibold text-[#2e4636]">Suggested answer: </span>
                        <span>{bridge.suggestedAnswer}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Section 3: Honest Gap Pivot Scripts */}
          <div className="rounded-[14px] border border-[#dad5cb] bg-[#f7f4ee]/60">
            <button
              type="button"
              onClick={() => setOpenGaps((v) => !v)}
              aria-expanded={openGaps}
              className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-[12px] font-semibold text-[#1d2a22] cursor-pointer"
            >
              <span>Honest Gap Pivot Scripts ({sheet.gapHonestyScripts.length})</span>
              {openGaps ? (
                <ChevronDown className="h-3.5 w-3.5 text-[#5c6b60]" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 text-[#5c6b60]" />
              )}
            </button>
            {openGaps && (
              <div className="border-t border-[#e5e0d7] px-3.5 py-3 space-y-2">
                {sheet.gapHonestyScripts.length === 0 ? (
                  <p className="text-[11.5px] text-[#5c6b60]">
                    No critical unverified gaps flagged for this job description.
                  </p>
                ) : (
                  sheet.gapHonestyScripts.map((gap, idx) => (
                    <div
                      key={`${gap.keyword}-${idx}`}
                      className="rounded-[12px] border border-[#dad5cb] bg-white p-3 space-y-1.5 text-[11.5px]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-semibold text-[#1d2a22]">{gap.keyword}</span>
                        <span className="rounded-full border border-[#dad5cb] bg-[#f1efe9] px-2 py-0.5 text-[10px] font-medium text-[#4a5a4f]">
                          Kept honest · not fabricated
                        </span>
                      </div>
                      {gap.reason && <p className="text-[11px] text-[#5c6b60]">{gap.reason}</p>}
                      <div className="rounded-[10px] border border-[#e5e0d7] bg-[#faf9f6] px-2.5 py-2 text-[11.5px] leading-relaxed text-[#202124]">
                        <span className="font-semibold text-[#2e4636]">Honest pivot script: </span>
                        <span>{gap.honestPivotScript}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
