"use client";

import React, { useEffect, useMemo, useState } from "react";
import type { Doc } from "@/lib/store";
import type { Tpl } from "@/lib/template-catalog";
import type { UnfilledBlankItem } from "@/lib/editor/sage-blanks";
import { normalizeConsent, type ManagedReference } from "@/lib/editor/doc-sheets";
import {
  FREE_AI_REWRITES_LIMIT,
  FREE_SEMANTIC_AUDITS_LIMIT,
  FREE_TEMPLATE_COUNT,
  PASS_90D_MONTHLY_EQUIVALENT_USD,
  PDF_WATERMARK_ON_FREE_TEMPLATES,
  PLAN_PRICING,
  PRO_AI_WORDS_FORMATTED,
  TOTAL_TEMPLATE_COUNT,
} from "@/lib/billing/plan-policy";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Crown,
  Download,
  ExternalLink,
  FileText,
  Kanban,
  Layers,
  Loader2,
  Mail,
  Minus,
  Package,
  Send,
  X,
} from "lucide-react";

type SheetKind = "resume" | "cover" | "references";
type ExportFormat = "pdf" | "txt" | "docx";

export interface ExportDoneInfo {
  fileName: string;
  format: "PDF" | "TXT" | "DOC";
  pageCount: number;
  pageSize: "A4" | "Letter";
  isFree: boolean;
  versionLabel: string;
  companyName?: string;
}

function buildDefaultFileStem(doc: Doc, sheet: SheetKind): string {
  const rawName = (doc.content.name || doc.title || "Resume").trim();
  const rawRole = sheet === "resume" ? (doc.content.role || "").trim() : sheet === "cover" ? "Cover-Letter" : "References";
  const combined = [rawName, rawRole].filter(Boolean).join("-");
  return (
    combined
      .replace(/[^a-zA-Z0-9\s-]/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 52) || "Farnavi-Resume"
  );
}

// ============================================================================
// 1. EXPORT POPOVER + PASS GATE (golden 13-export.html & 14-export-pass.html)
// ============================================================================
export function ExportPopover({
  open,
  onClose,
  doc,
  tplMeta,
  activeSheet,
  onSwitchSheet,
  isProTier,
  isProSeries,
  blankHits,
  onFillBlank,
  onExportWithoutBlanks,
  exportBusy,
  exportStatusMsg,
  onDownloadPdf,
  onDownloadTxt,
  onDownloadDocx,
  onDownloadCombinedPdf,
  onDownloadZipBundle,
  onOpenPlans,
  companyLabel,
}: {
  open: boolean;
  onClose: () => void;
  doc: Doc;
  tplMeta: Tpl;
  activeSheet: SheetKind;
  onSwitchSheet: (sheet: SheetKind) => void;
  isProTier: boolean;
  isProSeries: boolean;
  blankHits: UnfilledBlankItem[];
  onFillBlank: () => void;
  onExportWithoutBlanks: () => void;
  exportBusy: string | null;
  exportStatusMsg: string;
  onDownloadPdf: (opts?: { overrideSeriesId?: string; fileName?: string }) => Promise<void> | void;
  onDownloadTxt: (fileName?: string) => Promise<void> | void;
  onDownloadDocx: (mode: "visual" | "ats", fileName?: string) => Promise<void> | void;
  onDownloadCombinedPdf: () => Promise<void> | void;
  onDownloadZipBundle: () => Promise<void> | void;
  onOpenPlans: () => void;
  companyLabel?: string;
}) {
  const [format, setFormat] = useState<ExportFormat>("pdf");
  const [passChoice, setPassChoice] = useState<"free" | "pass30">("free");
  const [editingFileName, setEditingFileName] = useState(false);
  const [fileStem, setFileStem] = useState(() => buildDefaultFileStem(doc, activeSheet));
  const [moreOpen, setMoreOpen] = useState(false);

  useEffect(() => {
    if (open) {
      setFileStem(buildDefaultFileStem(doc, activeSheet));
      setEditingFileName(false);
      setPassChoice("free");
    }
  }, [open, activeSheet, doc.id, doc.content.name, doc.content.role, doc.title]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const pageSize = String(doc.settings?.pageSize || "A4").toLowerCase() === "letter" ? "Letter" : "A4";
  const pageCount = Math.min(3, Math.max(1, Number(doc.settings?.pageCount) || 1));
  const blankCount = blankHits.length;

  const agreedRefsCount = useMemo(() => {
    const refs = (doc.content.references || []) as ManagedReference[];
    return refs.filter((r) => normalizeConsent(r) === "agreed" && r.includeInApp !== false).length;
  }, [doc.content.references]);

  if (!open) return null;

  const needsPassGate = !isProTier && (isProSeries || format === "docx");
  const ext = format === "pdf" ? "pdf" : format === "txt" ? "txt" : "docx";
  const fullFileName = `${(fileStem || "Farnavi-Resume").trim()}.${ext}`;
  const sheetTitle = activeSheet === "resume" ? "Resume" : activeSheet === "cover" ? "Cover letter" : "References";
  const passFeatureLabel =
    isProSeries && format === "docx"
      ? `the ${tplMeta.name} template and Word (.docx)`
      : isProSeries
        ? `the ${tplMeta.name} template`
        : "Word (.docx) export";
  const passFeatureCount = isProSeries && format === "docx" ? 2 : 1;

  const handlePrimaryAction = () => {
    if (blankCount > 0) return;
    if (needsPassGate) {
      if (passChoice === "pass30") {
        onOpenPlans();
        return;
      }
      // Free escape hatch: export clean PDF using free ATS Series 11 while leaving editor untouched
      void onDownloadPdf({ overrideSeriesId: "11", fileName: fileStem });
      return;
    }
    if (format === "pdf") {
      void onDownloadPdf({ fileName: fileStem });
    } else if (format === "txt") {
      void onDownloadTxt(fileStem);
    } else {
      void onDownloadDocx("visual", fileStem);
    }
  };

  return (
    <div className="ed-ov-root" role="dialog" aria-modal="true" aria-label="Export document">
      <div className="ed-ov-dim ed-ov-dim-pop" onClick={onClose} aria-hidden="true" />

      <div data-testid="export-popover" className="ed-exp-pop scrollbar-thin">
        {/* Header */}
        <div className="ed-exp-hd">
          <div>
            <b>Export</b>
            <span>
              {sheetTitle} {"\u00B7"} {tplMeta.name} {"\u00B7"} {pageSize}
            </span>
          </div>
          <button type="button" onClick={onClose} aria-label="Close export" className="ed-ov-x">
            <X strokeWidth={2} className="h-4 w-4" />
          </button>
        </div>

        {/* Status banner while generating */}
        {exportStatusMsg && (
          <div role="status" className="ed-exp-status">
            <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
            <span>{exportStatusMsg}</span>
          </div>
        )}

        {/* Document Selector (golden 13-export) */}
        <div className="ed-exp-dc" role="tablist" aria-label="Choose document to export">
          <button
            type="button"
            role="tab"
            aria-selected={activeSheet === "resume"}
            data-active={activeSheet === "resume" ? "true" : "false"}
            onClick={() => onSwitchSheet("resume")}
            className="ed-exp-dc-btn"
          >
            <span>Resume</span>
            <small>
              {pageCount} {pageCount === 1 ? "page" : "pages"}
            </small>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSheet === "cover"}
            data-active={activeSheet === "cover" ? "true" : "false"}
            onClick={() => onSwitchSheet("cover")}
            className="ed-exp-dc-btn"
          >
            <span>Cover letter</span>
            <small>{companyLabel || "Draft"}</small>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeSheet === "references"}
            data-active={activeSheet === "references" ? "true" : "false"}
            onClick={() => onSwitchSheet("references")}
            className="ed-exp-dc-btn"
          >
            <span>References</span>
            <small>{agreedRefsCount} agreed</small>
          </button>
        </div>

        {/* STATE B: PASS GATE (golden 14-export-pass.html) */}
        {needsPassGate ? (
          <div data-testid="export-pass-gate" className="mt-3">
            <div className="ed-exp-usd">
              <Crown strokeWidth={1.9} className="h-4 w-4 shrink-0 text-[var(--app-need-ink)] mt-0.5" />
              <div>
                This {sheetTitle.toLowerCase()} uses{" "}
                <b>
                  {passFeatureCount} Pass {passFeatureCount === 1 ? "feature" : "features"}: {passFeatureLabel}.
                </b>{" "}
                Everything else is free.
              </div>
            </div>

            {blankCount > 0 && (
              <div data-testid="export-blanks-guard" className="ed-blanks-guard mt-2.5">
                <div className="text-[12.5px] font-semibold text-[var(--ed-blank-ink)]">
                  {blankCount} {blankCount === 1 ? "blank" : "blanks"} to fill before download
                </div>
                <p className="mt-1 text-[11.5px] text-[var(--app-ink-2)]">
                  <span className="ed-blank-pill">{blankHits[0]?.token}</span> in{" "}
                  <strong>{blankHits[0]?.sectionLabel}</strong> {"\u00B7"} Sage never guesses it.
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button type="button" onClick={onFillBlank} className="ed-chk-chip ed-chk-chip-pri h-7 text-[11.5px]">
                    Fill
                  </button>
                  <button
                    type="button"
                    data-testid="export-without-blank-btn"
                    disabled={Boolean(exportBusy)}
                    onClick={onExportWithoutBlanks}
                    className="ed-chk-chip h-7 text-[11.5px]"
                  >
                    Export without {blankCount === 1 ? "that line" : "those lines"}
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              data-testid="pass-gate-opt-free"
              data-selected={passChoice === "free" ? "true" : "false"}
              onClick={() => setPassChoice("free")}
              className="ed-exp-opt mt-2.5"
            >
              <div className="ed-exp-ot">
                <span className="ed-exp-rd" data-on={passChoice === "free" ? "true" : "false"} />
                <span className="font-semibold">Export free</span>
                <span className="ed-exp-pr app-tnum">${PLAN_PRICING.freeUsd}</span>
              </div>
              <div className="ed-exp-opt-d">
                {isProSeries
                  ? `The file uses Ivy League, the closest free template. Your resume in the editor stays ${tplMeta.name}.`
                  : PDF_WATERMARK_ON_FREE_TEMPLATES
                    ? "Export as a PDF instead of Word. Your resume stays as it is."
                    : "Export as a clean watermark-free PDF instead of Word. Your resume stays as it is."}
              </div>
            </button>

            <button
              type="button"
              data-testid="pass-gate-opt-pass30"
              data-selected={passChoice === "pass30" ? "true" : "false"}
              onClick={() => setPassChoice("pass30")}
              className="ed-exp-opt mt-2"
            >
              <div className="ed-exp-ot">
                <span className="ed-exp-rd" data-on={passChoice === "pass30" ? "true" : "false"} />
                <span className="font-semibold">{PLAN_PRICING.pass30dDays}-day Job Hunt Pass</span>
                <span className="ed-exp-pr app-tnum">${PLAN_PRICING.pass30dUsd}</span>
              </div>
              <div className="ed-exp-opt-d">
                Keep {tplMeta.name}, plus Word, all {TOTAL_TEMPLATE_COUNT} templates and Sage rewrites. Paid once.{" "}
                <b className="font-semibold text-[var(--app-forest)]">Never auto-renews.</b>
              </div>
            </button>

            <button
              type="button"
              disabled={Boolean(exportBusy) || blankCount > 0}
              aria-label={
                blankCount > 0
                  ? `Fill ${blankCount} blank to export`
                  : passChoice === "free"
                    ? "Download Live Vector PDF"
                    : "Get 30-day Job Hunt Pass"
              }
              onClick={handlePrimaryAction}
              className="ed-exp-cta mt-3"
              data-disabled={blankCount > 0 ? "true" : "false"}
            >
              {exportBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download strokeWidth={2} className="h-4 w-4" />
              )}
              <span>
                {blankCount > 0
                  ? `Fill ${blankCount} ${blankCount === 1 ? "blank" : "blanks"} to export`
                  : passChoice === "free"
                    ? "Export free PDF"
                    : `Get ${PLAN_PRICING.pass30dDays}-day Pass \u00B7 ${PLAN_PRICING.pass30dUsd}`}
              </span>
            </button>

            <button
              type="button"
              data-testid="export-see-plans-btn"
              onClick={onOpenPlans}
              className="ed-exp-sec"
            >
              See all plans
            </button>

            {!isProSeries && format === "docx" && (
              <button
                type="button"
                onClick={() => setFormat("pdf")}
                className="ed-exp-sec mt-1"
              >
                Back to format options
              </button>
            )}

            <div className="ed-exp-ft">
              You saw this before you started:{" "}
              {isProSeries ? `${tplMeta.name} had a Pass badge in Design.` : "Word had a Pass badge in Export."}
            </div>
          </div>
        ) : (
          /* STATE A: STANDARD EXPORT POPOVER (golden 13-export.html) */
          <>
            <div className="ed-ios-gh mt-3">FORMAT</div>
            <div className="ed-ios-g">
              <button
                type="button"
                data-testid="export-fmt-pdf"
                onClick={() => setFormat("pdf")}
                className="ed-ios-c"
              >
                <span className="ed-exp-rd" data-on={format === "pdf" ? "true" : "false"} />
                <span className="ed-exp-fi ed-exp-fi-pdf">PDF</span>
                <div className="ed-ios-v">
                  <b>PDF</b>
                  <span>Best for applying {"\u00B7"} {PDF_WATERMARK_ON_FREE_TEMPLATES ? "standard PDF" : "no watermark"}</span>
                </div>
                <span className="ed-exp-tag-free">Free</span>
              </button>

              <button
                type="button"
                data-testid="export-fmt-txt"
                onClick={() => setFormat("txt")}
                className="ed-ios-c"
              >
                <span className="ed-exp-rd" data-on={format === "txt" ? "true" : "false"} />
                <span className="ed-exp-fi ed-exp-fi-txt">TXT</span>
                <div className="ed-ios-v">
                  <b>Plain text</b>
                  <span>For online forms</span>
                </div>
                <span className="ed-exp-tag-free">Free</span>
              </button>

              <button
                type="button"
                data-testid="export-fmt-docx"
                onClick={() => setFormat("docx")}
                className="ed-ios-c"
              >
                <span className="ed-exp-rd" data-on={format === "docx" ? "true" : "false"} />
                <span className="ed-exp-fi ed-exp-fi-doc">DOC</span>
                <div className="ed-ios-v">
                  <b>Word</b>
                  <span>To edit elsewhere</span>
                </div>
                {isProTier ? (
                  <span className="ed-exp-tag-free">Included</span>
                ) : (
                  <span className="ed-exp-tag-pro">
                    <Crown strokeWidth={2} className="h-[11px] w-[11px]" />
                    <span>Pass</span>
                  </span>
                )}
              </button>
            </div>

            <div className="ed-ios-gh">BEFORE YOU SEND</div>
            <div className="ed-ios-g">
              <div className="ed-ios-c cursor-default">
                <span className="ed-chk-ok2">
                  <Check strokeWidth={2.6} className="h-3 w-3" />
                </span>
                <div className="ed-ios-v">
                  <b>File matches the editor</b>
                  <span>
                    {pageCount} {pageCount === 1 ? "page" : "pages"} {"\u00B7"} {pageSize} {"\u00B7"} nothing cut off
                  </span>
                </div>
              </div>

              <div className="ed-ios-c">
                <span className="ed-chk-ok2">
                  <Check strokeWidth={2.6} className="h-3 w-3" />
                </span>
                <div className="ed-ios-v">
                  <b>Name</b>
                  {editingFileName ? (
                    <input
                      type="text"
                      autoFocus
                      value={fileStem}
                      onChange={(e) => setFileStem(e.target.value)}
                      onBlur={() => setEditingFileName(false)}
                      onKeyDown={(e) => e.key === "Enter" && setEditingFileName(false)}
                      className="ed-ios-fld-in text-[12.5px]"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingFileName(true)}
                      className="text-left truncate text-[12px] text-[var(--app-ink-3)] hover:text-[var(--app-ink)]"
                    >
                      {fullFileName}
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setEditingFileName((v) => !v)}
                  aria-label="Edit file name"
                  className="text-[var(--ed-ios-chev)]"
                >
                  <ChevronRight strokeWidth={2} className="h-3.5 w-3.5" />
                </button>
              </div>

              {blankCount > 0 && (
                <div data-testid="export-blanks-guard" className="ed-ios-c">
                  <span className="ed-exp-wn">!</span>
                  <div className="ed-ios-v">
                    <b>
                      {blankCount} {blankCount === 1 ? "blank" : "blanks"} to fill
                    </b>
                    <span>
                      {blankHits[0]?.token} in {blankHits[0]?.sectionLabel} {"\u00B7"} Sage never guesses it
                    </span>
                  </div>
                  <button type="button" onClick={onFillBlank} className="ed-exp-lk">
                    Fill
                  </button>
                </div>
              )}
            </div>

            {/* Primary Download CTA (preserves accessible name "Download Live Vector PDF" for PDF) */}
            <button
              type="button"
              data-testid="export-primary-cta"
              disabled={Boolean(exportBusy) || blankCount > 0}
              data-disabled={blankCount > 0 ? "true" : "false"}
              aria-label={
                blankCount > 0
                  ? `Fill ${blankCount} blank to export`
                  : format === "pdf"
                    ? "Download Live Vector PDF"
                    : format === "txt"
                      ? "Download Plain Text (.txt)"
                      : "Download True Word (.docx)"
              }
              onClick={handlePrimaryAction}
              className="ed-exp-cta mt-3"
            >
              {exportBusy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download strokeWidth={2} className="h-4 w-4" />
              )}
              <span>
                {blankCount > 0
                  ? `Fill ${blankCount} ${blankCount === 1 ? "blank" : "blanks"} to export`
                  : format === "pdf"
                    ? "Download PDF"
                    : format === "txt"
                      ? "Download plain text"
                      : "Download Word (.docx)"}
              </span>
            </button>

            {blankCount > 0 && (
              <button
                type="button"
                data-testid="export-without-blank-btn"
                disabled={Boolean(exportBusy)}
                onClick={onExportWithoutBlanks}
                className="ed-exp-sec"
              >
                Export without {blankCount === 1 ? "that line" : "those lines"}
              </button>
            )}

            <div className="ed-exp-ft">
              <b>{isProTier ? "Pro \u2713" : "Free \u2713"}</b>{" "}
              {isProTier
                ? "All formats and templates are unlocked on your plan."
                : "Everything on this resume is free. No card, no trial."}
            </div>

            {/* Preserved Advanced Export Options & Master Files (compact trigger) */}
            <div className="mt-1.5">
              <button
                type="button"
                data-testid="export-more-toggle"
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen((v) => !v)}
                className="ed-exp-more-link"
              >
                <span>More formats &amp; master files</span>
                {moreOpen ? (
                  <ChevronDown strokeWidth={2} className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight strokeWidth={2} className="h-3.5 w-3.5" />
                )}
              </button>

              {moreOpen && (
                <div className="ed-exp-more space-y-1.5">
                  <button
                    type="button"
                    disabled={Boolean(exportBusy)}
                    onClick={() => void onDownloadCombinedPdf()}
                    className="ed-exp-more-row"
                  >
                    <Layers strokeWidth={1.7} className="h-3.5 w-3.5 text-[var(--app-forest)]" />
                    <span className="flex-1 text-left">Combine Resume + Cover Letter (PDF)</span>
                    <span className="text-[11px] text-[var(--app-ink-3)]">Merged</span>
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(exportBusy)}
                    onClick={() => void onDownloadDocx("ats", fileStem)}
                    className="ed-exp-more-row"
                  >
                    <FileText strokeWidth={1.7} className="h-3.5 w-3.5 text-[var(--app-forest)]" />
                    <span className="flex-1 text-left">Strict ATS Word (.docx)</span>
                    <span className="text-[11px] text-[var(--app-ink-3)]">{isProTier ? "0 Tables" : "Pass"}</span>
                  </button>

                  <button
                    type="button"
                    disabled={Boolean(exportBusy)}
                    onClick={() => void onDownloadZipBundle()}
                    className="ed-exp-more-row"
                  >
                    <Package strokeWidth={1.7} className="h-3.5 w-3.5 text-[var(--app-forest)]" />
                    <span className="flex-1 text-left">Full Application Bundle (.zip)</span>
                    <span className="text-[11px] text-[var(--app-ink-3)]">3 DOCX + TXT</span>
                  </button>

                  {tplMeta.files
                    .filter((f) => f.size === (pageSize === "Letter" ? "letter" : "a4"))
                    .slice(0, 4)
                    .map((f, idx) => (
                      <a key={idx} href={f.url || f.path} download className="ed-exp-more-row">
                        <Download strokeWidth={1.7} className="h-3.5 w-3.5 text-[var(--app-ink-3)]" />
                        <span className="flex-1 text-left capitalize">
                          Master {f.doc} {f.pages ? `(${f.pages}P)` : ""}
                        </span>
                        <span className="text-[11px] uppercase text-[var(--app-ink-3)]">.{f.format}</span>
                      </a>
                    ))}

                  {tplMeta.gdocs.slice(0, 3).map((g) => (
                    <a
                      key={g.id}
                      href={g.url}
                      target="_blank"
                      rel="noreferrer"
                      className="ed-exp-more-row"
                    >
                      <ExternalLink strokeWidth={1.7} className="h-3.5 w-3.5 text-[var(--app-forest)]" />
                      <span className="flex-1 truncate text-left">
                        {g.label || `Google Docs \u2014 ${g.doc}`}
                      </span>
                    </a>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 2. PLANS MODAL (golden 15-plans.html · Zero 7-day trial)
// ============================================================================
export function PlansModal({
  open,
  onClose,
  isProTier,
  onSelectPlan,
}: {
  open: boolean;
  onClose: () => void;
  isProTier: boolean;
  onSelectPlan: (planSku: "pass_30" | "pass_90" | "pro_monthly") => void;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const endDate30 = new Date(Date.now() + PLAN_PRICING.pass30dDays * 24 * 60 * 60 * 1000).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div className="ed-ov-root ed-ov-center" role="dialog" aria-modal="true" aria-label="Farnavi plans">
      <div className="ed-ov-dim ed-ov-dim-modal" onClick={onClose} aria-hidden="true" />

      <div data-testid="plans-modal" className="ed-pl-modal scrollbar-thin">
        <button type="button" onClick={onClose} aria-label="Close plans" className="ed-ov-x ed-pl-x">
          <X strokeWidth={2} className="h-4 w-4" />
        </button>

        <div className="ed-pl-mh">
          <b>Simple prices</b>
          <span>Prices in USD {"\u00B7"} tax shown before you pay</span>
        </div>

        <div className="ed-pl-grid">
          {/* Free */}
          <div className="ed-pl-card">
            <div className="ed-pl-n">Free</div>
            <div className="ed-pl-pr app-tnum">${PLAN_PRICING.freeUsd}</div>
            <div className="ed-pl-rn">Forever. No credit card required.</div>
            <ul className="ed-pl-ul">
              <li><Check strokeWidth={2.4} className="h-3.5 w-3.5" />Write, Check and ATS view</li>
              <li><Check strokeWidth={2.4} className="h-3.5 w-3.5" />Real PDF with no credit card on {FREE_TEMPLATE_COUNT} ATS templates</li>
              <li><Check strokeWidth={2.4} className="h-3.5 w-3.5" />{PDF_WATERMARK_ON_FREE_TEMPLATES ? "Footer attribution" : "No watermark"} {"\u00B7"} unlimited PDF &amp; TXT</li>
              <li><Check strokeWidth={2.4} className="h-3.5 w-3.5" />{FREE_AI_REWRITES_LIMIT} AI bullet rewrites {"\u00B7"} {FREE_SEMANTIC_AUDITS_LIMIT} JD scans</li>
              <li className="ed-pl-no"><Minus strokeWidth={2.2} className="h-3.5 w-3.5" />Streaming Sage Tailor &amp; Copilot</li>
            </ul>
            <button type="button" disabled={!isProTier} className="ed-pl-btn ed-pl-cur">
              {isProTier ? "Free tier" : "Your plan"}
            </button>
          </div>

          {/* 30-day Pass */}
          <div className="ed-pl-card">
            <div className="ed-pl-n">{PLAN_PRICING.pass30dDays}-day Pass</div>
            <div className="ed-pl-pr app-tnum">
              ${PLAN_PRICING.pass30dUsd}<small>once</small>
            </div>
            <div className="ed-pl-rn">
              <b>Never auto-renews.</b> Ends {endDate30}.
            </div>
            <ul className="ed-pl-ul">
              <li><Check strokeWidth={2.4} className="h-3.5 w-3.5" />Everything in Free</li>
              <li><Check strokeWidth={2.4} className="h-3.5 w-3.5" />All {TOTAL_TEMPLATE_COUNT} templates, colours, fonts, photo</li>
              <li><Check strokeWidth={2.4} className="h-3.5 w-3.5" />Word export</li>
              <li><Check strokeWidth={2.4} className="h-3.5 w-3.5" />Sage AI: {PRO_AI_WORDS_FORMATTED} words</li>
              <li><Check strokeWidth={2.4} className="h-3.5 w-3.5" />Unlimited job matches</li>
              <li><Check strokeWidth={2.4} className="h-3.5 w-3.5" />Version history</li>
            </ul>
            <button
              type="button"
              data-testid="plan-select-pass30"
              onClick={() => onSelectPlan("pass_30")}
              className="ed-pl-btn"
            >
              Get {PLAN_PRICING.pass30dDays} days
            </button>
          </div>

          {/* 90-day Pass (Best value) */}
          <div className="ed-pl-card ed-pl-best">
            <span className="ed-pl-tag">Best Value</span>
            <div className="ed-pl-n">{PLAN_PRICING.pass90dDays}-day Pass</div>
            <div className="ed-pl-pr app-tnum">
              ${PLAN_PRICING.pass90dUsd}<small>once</small>
            </div>
            <div className="ed-pl-rn">
              <b>Never auto-renews.</b> ${PASS_90D_MONTHLY_EQUIVALENT_USD}/mo equivalent.
            </div>
            <ul className="ed-pl-ul">
              <li><Check strokeWidth={2.4} className="h-3.5 w-3.5" />Everything in {PLAN_PRICING.pass30dDays}-day</li>
              <li><Check strokeWidth={2.4} className="h-3.5 w-3.5" />Enough for a full job hunt</li>
              <li><Check strokeWidth={2.4} className="h-3.5 w-3.5" />Translate your resume</li>
            </ul>
            <button
              type="button"
              data-testid="plan-select-pass90"
              onClick={() => onSelectPlan("pass_90")}
              className="ed-pl-btn ed-pl-pri"
            >
              Get {PLAN_PRICING.pass90dDays} days
            </button>
          </div>

          {/* Monthly Pro */}
          <div className="ed-pl-card">
            <div className="ed-pl-n">Monthly Pro</div>
            <div className="ed-pl-pr app-tnum">
              ${PLAN_PRICING.monthlyProUsd}<small>/mo</small>
            </div>
            <div className="ed-pl-rn">Renews monthly. 1-click cancel anytime.</div>
            <ul className="ed-pl-ul">
              <li><Check strokeWidth={2.4} className="h-3.5 w-3.5" />Everything in {PLAN_PRICING.pass90dDays}-day</li>
              <li><Check strokeWidth={2.4} className="h-3.5 w-3.5" />Reminder 3 days before each charge</li>
            </ul>
            <button
              type="button"
              data-testid="plan-select-monthly"
              onClick={() => onSelectPlan("pro_monthly")}
              className="ed-pl-btn"
            >
              Start monthly
            </button>
          </div>
        </div>

        <div className="ed-pl-mf">
          <span>
            <Check strokeWidth={2.4} className="h-3.5 w-3.5 text-[var(--app-forest)]" />
            Your work is never locked: edit and download free forever
          </span>
          <span>
            <Check strokeWidth={2.4} className="h-3.5 w-3.5 text-[var(--app-forest)]" />
            {PLAN_PRICING.refundWindowDays}-day refund
          </span>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// 3. EXPORT DONE CARD (golden 16-export-done.html)
// ============================================================================
export function ExportDoneCard({
  info,
  onClose,
  onOpenHistory,
  onWriteCoverLetter,
  onOpenTracker,
  onOpenShare,
}: {
  info: ExportDoneInfo | null;
  onClose: () => void;
  onOpenHistory: () => void;
  onWriteCoverLetter: () => void;
  onOpenTracker: () => void;
  onOpenShare: () => void;
}) {
  if (!info) return null;

  const co = info.companyName?.trim();

  return (
    <div data-testid="export-done-card" className="ed-done-card" role="status" aria-live="polite">
      <button type="button" onClick={onClose} aria-label="Dismiss download summary" className="ed-ov-x ed-done-x">
        <X strokeWidth={2} className="h-3.5 w-3.5" />
      </button>

      <div className="ed-done-top">
        <span className="ed-done-ok">
          <Check strokeWidth={2.5} className="h-5 w-5" />
        </span>
        <div>
          <b className="ed-done-h">Downloaded</b>
          <span className="ed-done-s">Saved in your Downloads folder</span>
        </div>
      </div>

      <div className="ed-done-file">
        <span className={`ed-exp-fi ${info.format === "PDF" ? "ed-exp-fi-pdf" : info.format === "TXT" ? "ed-exp-fi-txt" : "ed-exp-fi-doc"}`}>
          {info.format}
        </span>
        <div className="min-w-0 flex-1">
          <b className="block truncate text-[13px] font-medium text-[var(--app-ink)]">{info.fileName}</b>
          <span className="block text-[11.5px] text-[var(--app-ink-3)]">
            {info.pageCount} {info.pageCount === 1 ? "page" : "pages"} {"\u00B7"} {info.pageSize} {"\u00B7"} matches the editor
          </span>
        </div>
      </div>

      <div className="ed-ios-gh mt-3">KEPT FOR YOU</div>
      <div className="ed-ios-g">
        <button type="button" onClick={onOpenHistory} className="ed-ios-c">
          <span className="ed-ios-ic">
            <FileText strokeWidth={1.7} className="h-3.5 w-3.5" />
          </span>
          <span className="flex-1 truncate text-left text-[13px] text-[var(--app-ink)]">
            Version &ldquo;{info.versionLabel}&rdquo;
          </span>
          <span className="text-[11.5px] text-[var(--app-ink-3)]">restore anytime</span>
        </button>
      </div>

      <div className="ed-ios-gh">NEXT</div>
      <div className="ed-ios-g">
        <button type="button" onClick={onWriteCoverLetter} className="ed-ios-c">
          <span className="ed-ios-ic">
            <Mail strokeWidth={1.7} className="h-3.5 w-3.5" />
          </span>
          <span className="flex-1 text-left text-[13px] text-[var(--app-ink)]">
            {co ? `Write a cover letter for ${co}` : "Write a matching cover letter"}
          </span>
          <ChevronRight strokeWidth={2} className="ed-ios-chev" />
        </button>

        <button type="button" onClick={onOpenTracker} className="ed-ios-c">
          <span className="ed-ios-ic">
            <Kanban strokeWidth={1.7} className="h-3.5 w-3.5" />
          </span>
          <span className="flex-1 text-left text-[13px] text-[var(--app-ink)]">
            {co ? `Add ${co} to Job tracker` : "Track this application"}
          </span>
          <ChevronRight strokeWidth={2} className="ed-ios-chev" />
        </button>

        <button type="button" onClick={onOpenShare} className="ed-ios-c">
          <span className="ed-ios-ic">
            <Send strokeWidth={1.7} className="h-3.5 w-3.5" />
          </span>
          <span className="flex-1 text-left text-[13px] text-[var(--app-ink)]">Copy a share link</span>
          <span className="text-[11.5px] font-medium text-[var(--app-forest)]">free</span>
        </button>
      </div>

      <div className="ed-done-und">
        {info.isFree ? "Free \u2713 \u00B7 no card used" : "Pass / Pro \u2713 \u00B7 clean export"}
      </div>
    </div>
  );
}