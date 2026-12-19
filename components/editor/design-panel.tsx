"use client";

import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import { useStore, type Doc, type DocLayoutSettings } from "@/lib/store";
import { useEntitlements } from "@/lib/api/entitlements-client";
import { TEMPLATE_CATALOG, type Tpl } from "@/lib/template-catalog";
import { getSeriesDesign } from "@/lib/editor/design-tokens";
import { getTemplateManifest } from "@/lib/editor/template-manifest";
import { DesignerPanel, type HeaderFooterConfig } from "@/components/studio/designer-panel";
import { Check, Crown, ChevronDown, ChevronRight, Minus, Plus, SlidersHorizontal } from "lucide-react";
import {
  MIN_MARGIN_MM,
  MAX_MARGIN_MM,
  STEP_MARGIN_MM,
  DEFAULT_MARGIN_MM,
  inchesToMm,
  mmToInches,
} from "@/lib/editor/margin-bounds";
import {
  DATE_FORMAT_OPTIONS,
  getFontEquivalentHint,
  type ResumeDateFormat,
} from "@/lib/editor/date-format";

type DesignFilter = "all" | "ats" | "1col" | "2col";

function nativeAccentOf(seriesId: string): string {
  const res = getSeriesDesign(seriesId);
  return res.ok && res.design.accent ? res.design.accent : "";
}

function nativeBodyFontOf(seriesId: string): string {
  const res = getSeriesDesign(seriesId);
  return res.ok && res.design.body ? res.design.body : "Merriweather";
}

export function DesignPanel({
  doc,
  hoverSeriesId,
  onHoverSeriesChange,
  headerFooter,
  customLabels,
  onHeaderFooterChange,
  onCustomLabelsChange,
  onRequestUpgrade,
}: {
  doc: Doc;
  hoverSeriesId: string | null;
  onHoverSeriesChange: (seriesId: string | null) => void;
  headerFooter?: HeaderFooterConfig;
  customLabels?: Record<string, string>;
  onHeaderFooterChange?: (next: HeaderFooterConfig) => void;
  onCustomLabelsChange?: (next: Record<string, string>) => void;
  onRequestUpgrade?: (reason: string) => void;
}) {
  const { updateDoc, authenticated } = useStore();
  const { entitlements } = useEntitlements(authenticated);

  const isProTier = entitlements?.tier === "pro";
  const proSeriesIds = entitlements?.limits?.proSeriesIds ?? ["2", "3", "4", "22", "24"];

  const sId = String(doc.series || doc.template || "11");
  const currentTpl = useMemo(
    () => TEMPLATE_CATALOG.find((t) => t.id === sId) || TEMPLATE_CATALOG[3] || TEMPLATE_CATALOG[0],
    [sId]
  );
  const manifest = useMemo(() => getTemplateManifest(sId), [sId]);

  const [filter, setFilter] = useState<DesignFilter>("all");
  const [advancedOpen, setAdvancedOpen] = useState(false);

  const settings = (doc.settings || {}) as Partial<DocLayoutSettings>;
  const vis = (doc.visibility || {}) as Record<string, boolean>;
  const pageSize = String(settings.pageSize || "A4").toLowerCase() === "letter" ? "Letter" : "A4";
  const fontSize = Number(settings.fontSize) || 10;
  const sectionSpacing = Number(settings.sectionSpacing) || 14;
  const marginMm = inchesToMm(settings.pageMargin);
  const dateFormat = (settings.dateFormat || "Jan YYYY") as ResumeDateFormat;
  const showDescriptions = settings.showDescriptions !== false;
  const showIcons = settings.showIcons !== false;
  const activeFont = doc.font || currentTpl.fonts?.body || nativeBodyFontOf(sId);
  const fontHint = getFontEquivalentHint(activeFont);

  const textSizeKey: "S" | "M" | "L" =
    fontSize <= 9.4 ? "S" : fontSize >= 10.6 ? "L" : "M";

  const spacingPct = Math.min(100, Math.max(0, Math.round(((sectionSpacing - 9) / 11) * 100)));
  const photoEnabled = manifest.supportsPhoto && vis.photo !== false;

  const filteredTemplates = useMemo(() => {
    return TEMPLATE_CATALOG.filter((t) => {
      if (filter === "ats") return t.ats || t.columns === 1;
      if (filter === "1col") return t.columns === 1;
      if (filter === "2col") return t.columns === 2;
      return true;
    });
  }, [filter]);

  const patchSettings = (next: Partial<DocLayoutSettings>) => {
    updateDoc(doc.id, {
      settings: { ...(doc.settings || {}), ...next } as DocLayoutSettings,
    });
  };

  const applyTemplate = (tpl: Tpl) => {
    const prevSeries = sId;
    const prevAccent = doc.accent;
    const prevFont = doc.font;
    const nextAccent = nativeAccentOf(tpl.id) || doc.accent;
    const nextFont = nativeBodyFontOf(tpl.id) || doc.font;

    onHoverSeriesChange(null);
    updateDoc(doc.id, {
      series: tpl.id,
      template: tpl.id,
      accent: nextAccent,
      font: nextFont,
      settings: {
        ...(doc.settings || {}),
        layoutMode: tpl.columns === 2 ? "two-col" : "ats",
      } as DocLayoutSettings,
    });

    if (prevSeries !== tpl.id) {
      toast(`Applied ${tpl.name}`, {
        action: {
          label: "Undo",
          onClick: () =>
            updateDoc(doc.id, {
              series: prevSeries,
              template: prevSeries,
              accent: prevAccent,
              font: prevFont,
            }),
        },
      });
    }
  };

  const handleResetDesign = () => {
    const prevSettings = { ...(doc.settings || {}) };
    const prevAccent = doc.accent;
    const prevFont = doc.font;

    updateDoc(doc.id, {
      accent: nativeAccentOf(sId) || doc.accent,
      font: nativeBodyFontOf(sId) || doc.font,
      settings: {
        ...(doc.settings || {}),
        fontSize: 10,
        lineHeight: 1.35,
        sectionSpacing: 14,
        pageMargin: mmToInches(DEFAULT_MARGIN_MM),
        dateFormat: "Jan YYYY",
        showDescriptions: true,
        showIcons: true,
      } as DocLayoutSettings,
    });

    toast(`Reset ${currentTpl.name} to template defaults`, {
      action: {
        label: "Undo",
        onClick: () =>
          updateDoc(doc.id, {
            accent: prevAccent,
            font: prevFont,
            settings: prevSettings as DocLayoutSettings,
          }),
      },
    });
  };

  const handleTextSize = (size: "S" | "M" | "L") => {
    const nextPt = size === "S" ? 9 : size === "L" ? 11 : 10;
    patchSettings({ fontSize: nextPt });
  };

  const handleSpacingChange = (rawVal: number) => {
    const clamped = Math.min(20, Math.max(9, rawVal));
    const ratio = (clamped - 9) / 11;
    const lineHeight = Number((1.22 + ratio * 0.3).toFixed(2));
    patchSettings({ sectionSpacing: clamped, lineHeight });
  };

  return (
    <div className="ed-ios-view">
      {/* Top nav: "{Template} · {A4/Letter}" + Reset (golden 09-design) */}
      <div className="ed-ios-nav">
        <span className="ed-des-nav-meta">
          {currentTpl.name} {"\u00B7"} {pageSize}
        </span>
        <button
          type="button"
          data-testid="design-reset-btn"
          onClick={handleResetDesign}
          className="ed-ios-rt"
        >
          Reset
        </button>
      </div>

      <div className="ed-ios-bd scrollbar-thin">
        <h2 className="ed-ios-lt">Design</h2>
        <p className="ed-ios-ls">
          Hover to preview. Click to apply. Your words stay the same.
        </p>

        {/* 4-Filter Pill Row (golden 09-design) */}
        <div className="ed-des-filters" role="tablist" aria-label="Filter templates">
          {(
            [
              { id: "all", label: `All ${TEMPLATE_CATALOG.length}` },
              { id: "ats", label: "ATS-safe" },
              { id: "1col", label: "1 column" },
              { id: "2col", label: "2 columns" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              data-active={filter === f.id ? "true" : "false"}
              data-testid={`design-filter-${f.id}`}
              onClick={() => setFilter(f.id)}
              className="ed-des-fbtn"
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* 2-Column Template Gallery Grid (ONLY the 8 real Farnavi templates) */}
        <div
          className="ed-des-grid"
          onMouseLeave={() => onHoverSeriesChange(null)}
        >
          {filteredTemplates.map((tpl) => {
            const isCurrent = tpl.id === sId;
            const isHovering = hoverSeriesId === tpl.id && !isCurrent;
            const isPass = proSeriesIds.includes(tpl.id) && !isProTier;
            const isAts = tpl.ats || tpl.columns === 1;
            const thumbSrc =
              tpl.previews?.["resume-1p-a4"] ||
              tpl.previews?.["resume-1p-letter"] ||
              "";
            const subLabel = isCurrent
              ? "current"
              : isPass
                ? "Pass"
                : isAts
                  ? "ATS-safe"
                  : `${tpl.columns} cols`;

            return (
              <button
                key={tpl.id}
                type="button"
                data-testid={`design-template-card-${tpl.id}`}
                data-current={isCurrent ? "true" : "false"}
                data-previewing={isHovering ? "true" : "false"}
                onMouseEnter={() => onHoverSeriesChange(isCurrent ? null : tpl.id)}
                onFocus={() => onHoverSeriesChange(isCurrent ? null : tpl.id)}
                onBlur={() => onHoverSeriesChange(null)}
                onClick={() => applyTemplate(tpl)}
                className="ed-des-card"
              >
                <div className="ed-des-tt">
                  <div className="ed-des-pg">
                    {thumbSrc ? (
                      <img
                        src={thumbSrc}
                        alt={`${tpl.name} template preview`}
                        loading="lazy"
                        className="h-full w-full object-cover object-top"
                      />
                    ) : (
                      <div className="ed-des-pg-fallback" aria-hidden="true">
                        <span className="ed-des-bar-nm" />
                        <span className="ed-des-bar-sm" />
                        <span className="ed-des-bar-hd" />
                        <span className="ed-des-bar-ln" />
                        <span className="ed-des-bar-ln" />
                      </div>
                    )}
                  </div>
                </div>

                <div className="ed-des-meta">
                  <b className="truncate">{tpl.name}</b>
                  <span>{subLabel}</span>
                </div>

                {isCurrent && (
                  <span className="ed-des-ck" aria-label="Current template">
                    <Check strokeWidth={2.8} className="h-3 w-3" />
                  </span>
                )}

                {!isCurrent && isPass && (
                  <span className="ed-des-lock">
                    <Crown strokeWidth={2} className="h-[11px] w-[11px]" />
                    <span>Pass</span>
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* PAGE Controls Card (golden 09-design) */}
        <div className="ed-ios-gh">PAGE</div>
        <div className="ed-ios-g">
          {/* Text size S / M / L */}
          <div className="ed-ios-c justify-between cursor-default">
            <div className="ed-ios-v">
              <b>Text size</b>
            </div>
            <div className="ed-des-sg3" role="radiogroup" aria-label="Text size">
              {(["S", "M", "L"] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  role="radio"
                  aria-checked={textSizeKey === sz}
                  data-active={textSizeKey === sz ? "true" : "false"}
                  data-testid={`design-text-size-${sz}`}
                  onClick={() => handleTextSize(sz)}
                  className="ed-des-sg3-btn"
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          {/* Spacing slider */}
          <div className="ed-ios-c justify-between cursor-default">
            <div className="ed-ios-v">
              <b>Spacing</b>
            </div>
            <div className="ed-des-slider-wrap">
              <div className="ed-des-slider-track" aria-hidden="true">
                <b style={{ width: `${spacingPct}%` }} />
                <i style={{ left: `${spacingPct}%` }} />
              </div>
              <input
                type="range"
                min={9}
                max={20}
                step={1}
                value={sectionSpacing}
                data-testid="design-spacing-slider"
                aria-label="Section spacing"
                onChange={(e) => handleSpacingChange(Number(e.target.value))}
                className="ed-des-slider-input"
              />
            </div>
          </div>

          {/* Page Margins stepper (Word-exact clamped 10–25 mm, instant apply) */}
          <div className="ed-ios-c justify-between cursor-default">
            <div className="ed-ios-v">
              <b>Page Margins</b>
              <span>{MIN_MARGIN_MM}–{MAX_MARGIN_MM} mm · applies instantly</span>
            </div>
            <div className="inline-flex items-center gap-1 rounded-lg border border-[#dad5cb] bg-[#f7f4ee] p-0.5">
              <button
                type="button"
                data-testid="design-margin-dec"
                disabled={marginMm <= MIN_MARGIN_MM}
                aria-label="Decrease page margins"
                title="Decrease page margins by 1 mm"
                onClick={() => patchSettings({ pageMargin: mmToInches(marginMm - STEP_MARGIN_MM) })}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-white text-[#1d2a22] border border-[#e4e0d8] transition-colors hover:bg-[#eef3ee] disabled:pointer-events-none disabled:opacity-35 cursor-pointer"
              >
                <Minus strokeWidth={2} className="h-3.5 w-3.5" />
              </button>
              <span
                data-testid="design-margin-value"
                className="min-w-[48px] text-center text-[12px] font-semibold text-[#1d2a22] tabular-nums"
              >
                {marginMm} mm
              </span>
              <button
                type="button"
                data-testid="design-margin-inc"
                disabled={marginMm >= MAX_MARGIN_MM}
                aria-label="Increase page margins"
                title="Increase page margins by 1 mm"
                onClick={() => patchSettings({ pageMargin: mmToInches(marginMm + STEP_MARGIN_MM) })}
                className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-white text-[#1d2a22] border border-[#e4e0d8] transition-colors hover:bg-[#eef3ee] disabled:pointer-events-none disabled:opacity-35 cursor-pointer"
              >
                <Plus strokeWidth={2} className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Date format switcher (non-destructive render projection) */}
          <div className="ed-ios-c flex-col items-stretch gap-2 py-2.5 cursor-default">
            <div className="ed-ios-v">
              <b>Date format</b>
              <span>Updates live canvas &amp; PDF without altering saved dates</span>
            </div>
            <div
              data-testid="design-date-format-control"
              className="grid grid-cols-2 gap-1 rounded-lg border border-[#dad5cb] bg-[#f7f4ee] p-0.5"
              role="group"
              aria-label="Date format"
            >
              {DATE_FORMAT_OPTIONS.map((opt) => {
                const active = dateFormat === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    data-testid={`design-date-format-${opt.value}`}
                    data-active={active ? "true" : "false"}
                    aria-pressed={active}
                    onClick={() => patchSettings({ dateFormat: opt.value })}
                    className={
                      active
                        ? "rounded-md bg-[#2e4636] px-2 py-1 text-[11.5px] font-medium text-[#f7f4ee] cursor-pointer"
                        : "rounded-md bg-transparent px-2 py-1 text-[11.5px] font-medium text-[#4a5a4f] transition-colors hover:bg-white hover:text-[#1d2a22] cursor-pointer"
                    }
                  >
                    {opt.example}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Font-equivalent reassurance hint */}
          <div className="ed-ios-c justify-between cursor-default" data-testid="design-font-hint">
            <div className="ed-ios-v">
              <b>Typography</b>
              <span>{activeFont} {"·"} {fontHint}</span>
            </div>
          </div>

          {/* Show role descriptions switch (lossless) */}
          <button
            type="button"
            role="switch"
            aria-checked={showDescriptions}
            data-testid="design-descriptions-switch"
            onClick={() => patchSettings({ showDescriptions: !showDescriptions })}
            className="ed-ios-c justify-between"
          >
            <div className="ed-ios-v">
              <b>Show descriptions</b>
              <span>Hide role bullets without deleting them</span>
            </div>
            <i className="ed-switch" data-on={showDescriptions ? "true" : "false"} aria-hidden="true" />
          </button>

          {/* Show contact icons switch */}
          <button
            type="button"
            role="switch"
            aria-checked={showIcons}
            data-testid="design-icons-switch"
            onClick={() => patchSettings({ showIcons: !showIcons })}
            className="ed-ios-c justify-between"
          >
            <div className="ed-ios-v">
              <b>Show contact icons</b>
              <span>Small icons beside email, phone &amp; links</span>
            </div>
            <i className="ed-switch" data-on={showIcons ? "true" : "false"} aria-hidden="true" />
          </button>

          {/* Honest Photo switch */}
          {manifest.supportsPhoto ? (
            <button
              type="button"
              role="switch"
              aria-checked={photoEnabled}
              data-testid="design-photo-switch"
              onClick={() =>
                updateDoc(doc.id, {
                  visibility: { ...vis, photo: !photoEnabled },
                })
              }
              className="ed-ios-c justify-between"
            >
              <div className="ed-ios-v">
                <b>Photo</b>
                <span>Off is safer for ATS</span>
              </div>
              <i className="ed-switch" data-on={photoEnabled ? "true" : "false"} aria-hidden="true" />
            </button>
          ) : (
            <div className="ed-ios-c ed-ios-off cursor-default" data-testid="design-photo-unavailable">
              <div className="ed-ios-v">
                <b>Photo</b>
                <span>This template has no photo</span>
              </div>
            </div>
          )}
        </div>

        <p className="ed-ios-gf">
          Colours come with the template and stay as designed. Pass templates are marked before you pick them.
        </p>

        {/* Preserved Existing DesignerPanel Tools (Accent, Fonts, Header/Footer, Rearrange, Signature) */}
        <div className="ed-ios-g mt-3.5">
          <button
            type="button"
            data-testid="design-advanced-toggle"
            aria-expanded={advancedOpen}
            onClick={() => setAdvancedOpen((v) => !v)}
            className="ed-ios-c justify-between"
          >
            <span className="ed-ios-ic">
              <SlidersHorizontal strokeWidth={1.7} className="h-4 w-4" />
            </span>
            <div className="ed-ios-v">
              <b>More layout, rearrange &amp; signature</b>
              <span>Fonts, margins, headers, section order</span>
            </div>
            {advancedOpen ? (
              <ChevronDown strokeWidth={2} className="ed-ios-chev" />
            ) : (
              <ChevronRight strokeWidth={2} className="ed-ios-chev" />
            )}
          </button>

          {advancedOpen && (
            <div className="ed-des-adv-body">
              <DesignerPanel
                doc={doc}
                headerFooter={headerFooter}
                customLabels={customLabels}
                onHeaderFooterChange={onHeaderFooterChange}
                onCustomLabelsChange={onCustomLabelsChange}
                onRequestUpgrade={onRequestUpgrade}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}