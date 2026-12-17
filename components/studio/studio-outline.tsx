"use client";

import React, { useState } from "react";
import { calculateDocScore, type Doc } from "@/lib/store";
import { Check, Plus, PanelRightClose, PanelRightOpen } from "lucide-react";
import { cn } from "@/lib/utils";

interface OutlineSectionItem {
  id: string;
  label: string;
  boost: string;
  done: boolean;
}

export function getOutlineSummary(doc: Doc): {
  sections: OutlineSectionItem[];
  customExtras: string[];
  score: number;
  nextStepLabel: string;
} {
  const c = doc.content;
  const calc = calculateDocScore(c);

  const hasPersonal = Boolean(c.name?.trim() && (c.email?.trim() || c.role?.trim()));
  const hasSummary = Boolean(c.summary?.trim() && c.summary.trim().length >= 40);
  const hasExp = Array.isArray(c.experience) && c.experience.length > 0;
  const hasEdu = Array.isArray(c.education) && c.education.length > 0;
  const hasCerts =
    (Array.isArray(c.certifications) && c.certifications.length > 0) ||
    Boolean(c.extraDetails?.Certifications?.trim());
  const hasSkills =
    (Array.isArray(c.skills) && c.skills.length > 0) ||
    (Array.isArray(c.technicalSkills) && c.technicalSkills.length > 0);

  const sections: OutlineSectionItem[] = [
    { id: "personal", label: "Personal Details", boost: "+10%", done: hasPersonal },
    { id: "summary", label: "Professional Summary", boost: "+15%", done: hasSummary },
    { id: "experience", label: "Professional Experience", boost: "+25%", done: hasExp },
    { id: "education", label: "Education", boost: "+15%", done: hasEdu },
    { id: "certifications", label: "Certifications & Licenses", boost: "+10%", done: hasCerts },
    { id: "skills", label: "Professional & Technical Skills", boost: "+10%", done: hasSkills },
  ];

  const customExtras = (c.extras || []).filter((x) => x !== "Certifications");

  return {
    sections,
    customExtras,
    score: calc.score,
    nextStepLabel: calc.score >= 90 ? "All key sections done" : calc.nextStep.label,
  };
}

export function OutlineToggleChip({
  doc,
  open,
  onToggle,
}: {
  doc: Doc;
  open: boolean;
  onToggle: () => void;
}) {
  const { score } = getOutlineSummary(doc);
  const r = 8.5;
  const circ = 2 * Math.PI * r;
  const pct = Math.min(1, Math.max(0, score / 100));

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-label={open ? "Hide outline panel" : "Show outline panel"}
      className={cn(
        "v5-studio-float-pill hidden cursor-pointer items-center gap-2 px-3 py-1.5 text-[12px] transition-colors sm:inline-flex",
        open ? "bg-white text-[#17432F] ring-1 ring-[#C3D8CA]" : "text-[#343A36] hover:bg-white"
      )}
    >
      <svg width={22} height={22} className="-rotate-90 shrink-0">
        <circle cx={11} cy={11} r={r} fill="none" stroke="#DCE2DE" strokeWidth={2.5} />
        <circle
          cx={11}
          cy={11}
          r={r}
          fill="none"
          stroke={score >= 70 ? "#17432F" : "#A34E62"}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - pct)}
        />
      </svg>
      <span className="font-semibold text-[#0E100F]">Outline</span>
      <span className="font-medium tabular-nums text-[#6B746E]">{score}%</span>
      {open ? (
        <PanelRightClose strokeWidth={1.6} className="h-3.5 w-3.5 text-[#4A4F4C]" />
      ) : (
        <PanelRightOpen strokeWidth={1.6} className="h-3.5 w-3.5 text-[#4A4F4C]" />
      )}
    </button>
  );
}

export function StudioOutline({
  doc,
  activeSection,
  onSelectSection,
  onAddNewSection,
  onClose,
}: {
  doc: Doc;
  activeSection: string;
  onSelectSection: (sec: string) => void;
  onAddNewSection: () => void;
  onClose?: () => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const c = doc.content;
  const { sections, customExtras, score, nextStepLabel } = getOutlineSummary(doc);

  const r = 17;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - Math.min(100, Math.max(0, score)) / 100);

  return (
    <aside className="v5-studio-card flex min-w-0 flex-col overflow-hidden p-4">
      {/* Header Row with Collapse/Close Action */}
      <div className="mb-2.5 flex items-center justify-between px-0.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7D8580]">
          Outline &amp; Completeness
        </span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            title="Hide outline panel"
            aria-label="Hide outline panel"
            className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-[7px] px-1.5 text-[11px] font-medium text-[#6B746E] transition-colors hover:bg-[#F2F4F2] hover:text-[#0E100F]"
          >
            <PanelRightClose strokeWidth={1.6} className="h-3.5 w-3.5" />
            <span>Hide</span>
          </button>
        )}
      </div>

      {/* Completeness Ring Card */}
      <div className="flex items-center gap-3 rounded-[14px] bg-[#F6F8F6] px-3 py-2.5 ring-1 ring-[#E8ECE8]">
        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
          <svg width={40} height={40} className="-rotate-90">
            <circle cx={20} cy={20} r={r} fill="none" stroke="#E2E6E3" strokeWidth={3} />
            <circle
              cx={20}
              cy={20}
              r={r}
              fill="none"
              stroke={score >= 70 ? "#22704C" : "#A34E62"}
              strokeWidth={3}
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <span className="v5-num absolute text-[12px] font-medium text-[#0E100F]">
            {score}
          </span>
        </div>
        <div className="min-w-0">
          <div className="truncate text-[12.5px] font-semibold text-[#0E100F]">
            Resume completeness
          </div>
          <div className="truncate text-[11px] text-[#7D8580]">
            {nextStepLabel}
          </div>
        </div>
      </div>

      {/* Sections Header */}
      <div className="mt-4 flex items-center justify-between px-1.5">
        <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-[#878C89]">
          Sections
        </span>
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="cursor-pointer text-[11px] font-medium text-[#4A4F4C] transition-colors hover:text-[#0E100F]"
        >
          {collapsed ? "Expand all" : "Collapse all"}
        </button>
      </div>

      {/* Section Rows */}
      <div className="mt-2 space-y-0.5">
        {sections.map((sec) => {
          const isSelected = activeSection === sec.id;
          return (
            <div key={sec.id}>
              <button
                type="button"
                onClick={() => onSelectSection(sec.id)}
                className={cn(
                  "flex w-full min-w-0 cursor-pointer items-center gap-2 overflow-hidden rounded-[11px] px-2.5 py-[8px] text-left text-[12.5px] transition-colors",
                  isSelected
                    ? "bg-[#EDF4EF] font-semibold text-[#13291E]"
                    : "text-[#4A4F4C] hover:bg-[#F5F7F5] hover:text-[#0E100F]"
                )}
              >
                <span
                  className={cn(
                    "grid h-[15px] w-[15px] shrink-0 place-items-center rounded-full",
                    sec.done
                      ? "bg-[#22704C] text-white"
                      : "border border-[#C9CEC9] bg-white"
                  )}
                >
                  {sec.done && <Check strokeWidth={2.2} className="h-2.5 w-2.5" />}
                </span>
                <span title={sec.label} className="min-w-0 flex-1 truncate">
                  {sec.label}
                </span>
                <span className="shrink-0 text-[10.5px] tabular-nums text-[#878C89]">
                  {sec.boost}
                </span>
              </button>

              {/* Experience Sub-items */}
              {sec.id === "experience" && !collapsed && (c.experience || []).length > 0 && (
                <div className="mb-1.5 mt-0.5 space-y-0.5 pl-6 pr-1">
                  {(c.experience || []).map((exp, idx) => (
                    <button
                      key={exp.id || idx}
                      type="button"
                      onClick={() => onSelectSection("experience")}
                      className={cn(
                        "flex w-full cursor-pointer items-center gap-1.5 rounded-[8px] px-2 py-1 text-left text-[11.5px] transition-colors hover:bg-[#F3F5F3]",
                        isSelected && idx === 0
                          ? "font-medium text-[#0E100F]"
                          : "text-[#878C89] hover:text-[#4A4F4C]"
                      )}
                    >
                      <span
                        className={cn(
                          "h-1.5 w-1.5 shrink-0 rounded-full",
                          isSelected && idx === 0 ? "bg-[#22704C]" : "bg-[#C9CEC9]"
                        )}
                      />
                      <span className="truncate">
                        {exp.role || "Role"}
                        {exp.company ? ` \u00B7 ${exp.company}` : ""}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Custom Sections */}
      <div className="mt-4 border-t border-[#EFEFEE] pt-3.5">
        <div className="px-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#878C89]">
          Custom sections
        </div>
        {customExtras.length > 0 && (
          <div className="mt-1.5 space-y-0.5">
            {customExtras.map((extra) => {
              const secKey = `extra:${extra}`;
              const active = activeSection === secKey;
              return (
                <button
                  key={extra}
                  type="button"
                  onClick={() => onSelectSection(secKey)}
                  className={cn(
                    "flex w-full min-w-0 cursor-pointer items-center gap-2 overflow-hidden rounded-[11px] px-2.5 py-[8px] text-left text-[12.5px] transition-colors",
                    active
                      ? "bg-[#EDF4EF] font-semibold text-[#13291E]"
                      : "text-[#4A4F4C] hover:bg-[#F5F7F5] hover:text-[#0E100F]"
                  )}
                >
                  <span className="grid h-[15px] w-[15px] shrink-0 place-items-center rounded-full bg-[#22704C] text-white">
                    <Check strokeWidth={2.2} className="h-2.5 w-2.5" />
                  </span>
                  <span title={extra} className="min-w-0 flex-1 truncate">
                    {extra}
                  </span>
                </button>
              );
            })}
          </div>
        )}

        <button
          type="button"
          onClick={onAddNewSection}
          className="mt-2.5 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-[12px] border border-dashed border-[#D3D9D4] bg-[#FAFBFA] px-3 py-2 text-[12px] font-medium text-[#4A4F4C] transition-colors hover:border-[#22704C] hover:bg-[#EDF4EF]/55 hover:text-[#0E100F]"
        >
          <Plus strokeWidth={1.5} className="h-3.5 w-3.5" />
          <span>Add New Section</span>
        </button>
      </div>
    </aside>
  );
}