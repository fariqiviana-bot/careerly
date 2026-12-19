"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Eraser,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { MarketingFooter } from "@/components/marketing/footer";
import { FarnaviTag } from "@/components/ds/primitives";
import {
  baseContent,
  templateContentForSeries,
  useStore,
  type Content,
  type DocumentStyleSettings,
  type ResumeContent,
} from "@/lib/store";
import {
  FREE_TEMPLATE_COUNT,
  PDF_WATERMARK_ON_FREE_TEMPLATES,
  PLAN_PRICING,
} from "@/lib/billing/plan-policy";
import { Series11Exact } from "@/components/render/series-11";
import { Series12Exact } from "@/components/render/series-12";
import { Series14Exact } from "@/components/render/series-14";
import { cn } from "@/lib/utils";

export const TRY_DRAFT_STORAGE_KEY = "farnavi.try.pendingDraft";

const FREE_ATS_TEMPLATES = [
  { id: "11", name: "Ivy League", note: "Classic serif · 100/100 ATS" },
  { id: "12", name: "Single Column", note: "Editorial serif + sans · 100/100 ATS" },
  { id: "14", name: "Minimal", note: "Clean modern sans · 100/100 ATS" },
] as const;

type FreeTemplateId = (typeof FREE_ATS_TEMPLATES)[number]["id"];

const A4_WIDTH_PX = 793.76;
const A4_HEIGHT_PX = 1122.56;

function splitNameParts(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

function makeBlankContent(): Content {
  return {
    ...baseContent(),
    name: "",
    firstName: "",
    lastName: "",
    role: "",
    email: "",
    phone: "",
    location: "",
    linkedin: "",
    website: "",
    summary: "",
    experience: [
      {
        id: "try-exp-1",
        role: "",
        company: "",
        location: "",
        period: "",
        description: "",
      },
    ],
    education: [],
    skills: [],
    extras: [],
    extraDetails: {},
  };
}

function toPreviewResumeContent(c: Content): ResumeContent {
  const { firstName, lastName } = splitNameParts(c.name || "");
  return {
    fullName: c.name || "",
    firstName: firstName || undefined,
    lastName: lastName || undefined,
    profession: c.role || "",
    phone: c.phone || "",
    email: c.email || "",
    linkedin: c.linkedin || "",
    location: c.location || "",
    summary: c.summary || "",
    areasOfExpertise: Array.isArray(c.skills) ? c.skills : [],
    professionalSkills: Array.isArray(c.skills) ? c.skills : [],
    technicalSkills: Array.isArray(c.technicalSkills) ? c.technicalSkills : [],
    experience: (c.experience || []).map((e) => ({
      id: e.id,
      title: e.role || "",
      company: e.company || "",
      location: e.location || "",
      period: e.period || "",
      bullets: (e.description || "")
        .split(/\r?\n/)
        .map((line) => line.replace(/^[•\-*]\s*/, "").trim())
        .filter(Boolean),
    })),
    education: (c.education || []).map((ed) => ({
      id: ed.id,
      degree: ed.degree || "",
      school: ed.school || "",
      location: ed.location || "",
      date: ed.period || "",
    })),
    certifications: Array.isArray(c.certifications) ? c.certifications : [],
    courses: Array.isArray(c.courses) ? c.courses : [],
    awards: Array.isArray(c.awards) ? c.awards : [],
    volunteering: Array.isArray(c.volunteering) ? c.volunteering : [],
    memberships: Array.isArray(c.memberships) ? c.memberships : [],
    interests: Array.isArray(c.interests) ? c.interests : [],
    customSections: [],
    coverLetter: c.coverLetter || {
      date: "",
      recipientName: "",
      recipientTitle: "",
      companyName: "",
      companyAddress: "",
      greeting: "",
      openingParagraph: "",
      bodyParagraph: "",
      highlightsIntro: "",
      bulletHighlights: [],
      closingParagraph: "",
      signOff: "",
      signatureText: "",
    },
    references: Array.isArray(c.references) ? c.references : [],
  };
}

const PREVIEW_STYLE: DocumentStyleSettings = {
  pageSize: "A4",
  pageCount: 1,
  accentColor: "#202124",
  fontScale: 100,
  lineSpacing: 1.35,
  sectionGapPx: 14,
  pageMarginMm: 12.7,
  showPhoto: false,
  showIcons: true,
  showEmblem: true,
  showSignature: false,
};

export function TryStudioView() {
  const router = useRouter();
  const { authenticated } = useStore();

  const [templateId, setTemplateId] = useState<FreeTemplateId>("11");
  const [content, setContent] = useState<Content>(() => templateContentForSeries("11"));
  const [skillsText, setSkillsText] = useState<string>(() =>
    templateContentForSeries("11").skills.join(", ")
  );
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const previewWrapRef = useRef<HTMLDivElement | null>(null);
  const tryOpenedSentRef = useRef(false);

  useEffect(() => {
    if (tryOpenedSentRef.current) return;
    tryOpenedSentRef.current = true;
    try {
      if (window.sessionStorage.getItem("fnv_try_opened")) return;
      window.sessionStorage.setItem("fnv_try_opened", "1");
      const payload = JSON.stringify({ event: "try_opened", meta: { source: "try" } });
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        navigator.sendBeacon("/api/telemetry/event", new Blob([payload], { type: "application/json" }));
      } else {
        fetch("/api/telemetry/event", { method: "POST", headers: { "Content-Type": "application/json" }, body: payload, keepalive: true }).catch(() => {});
      }
    } catch {
      // ignore telemetry/storage errors
    }
  }, []);
  const [previewScale, setPreviewScale] = useState<number>(0.62);

  useEffect(() => {
    const el = previewWrapRef.current;
    if (!el) return;
    const update = () => {
      const w = el.clientWidth;
      if (w > 0) setPreviewScale(Math.min(1, w / A4_WIDTH_PX));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const previewContent = useMemo(() => toPreviewResumeContent(content), [content]);

  const handleLoadSample = () => {
    const sample = templateContentForSeries(templateId);
    setContent(sample);
    setSkillsText(sample.skills.join(", "));
    setSaveNotice(null);
  };

  const handleClearBlank = () => {
    setContent(makeBlankContent());
    setSkillsText("");
    setSaveNotice(null);
  };

  const handleNameChange = (value: string) => {
    const { firstName, lastName } = splitNameParts(value);
    setContent((prev) => ({
      ...prev,
      name: value,
      firstName,
      lastName,
    }));
  };

  const handleSkillsChange = (value: string) => {
    setSkillsText(value);
    const parsed = value
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 40);
    setContent((prev) => ({ ...prev, skills: parsed }));
  };

  const updateExperience = (idx: number, patch: Partial<Content["experience"][number]>) => {
    setContent((prev) => {
      const next = [...prev.experience];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, experience: next };
    });
  };

  const addExperience = () => {
    setContent((prev) => ({
      ...prev,
      experience: [
        ...prev.experience,
        {
          id: `try-exp-${prev.experience.length + 1}`,
          role: "",
          company: "",
          location: "",
          period: "",
          description: "",
        },
      ],
    }));
  };

  const removeExperience = (idx: number) => {
    setContent((prev) => ({
      ...prev,
      experience: prev.experience.filter((_, i) => i !== idx),
    }));
  };

  const handleSaveAndExport = () => {
    setSaveNotice(null);
    const { firstName, lastName } = splitNameParts(content.name || "");
    const payload = {
      seriesId: templateId,
      content: {
        name: (content.name || "").slice(0, 140),
        firstName: firstName.slice(0, 80),
        lastName: lastName.slice(0, 80),
        role: (content.role || "").slice(0, 140),
        email: (content.email || "").slice(0, 140),
        phone: (content.phone || "").slice(0, 60),
        location: (content.location || "").slice(0, 140),
        summary: (content.summary || "").slice(0, 2500),
        experience: (content.experience || []).slice(0, 10).map((e, i) => ({
          id: e.id || `try-exp-${i + 1}`,
          role: (e.role || "").slice(0, 140),
          company: (e.company || "").slice(0, 140),
          location: (e.location || "").slice(0, 140),
          period: (e.period || "").slice(0, 80),
          description: (e.description || "").slice(0, 2500),
        })),
        skills: (content.skills || []).slice(0, 40).map((s) => s.slice(0, 80)),
      },
      savedAt: Date.now(),
    };

    try {
      const serialized = JSON.stringify(payload);
      if (serialized.length > 50_000) {
        setSaveNotice("Draft is slightly too large to hand off automatically. Please shorten long descriptions slightly.");
        return;
      }
      sessionStorage.setItem(TRY_DRAFT_STORAGE_KEY, serialized);
    } catch {
      setSaveNotice("Could not access browser storage. You can still sign up and paste your resume in Studio.");
    }

    if (authenticated) {
      router.push("/documents?from=try");
    } else {
      router.push("/login?next=%2Fdocuments%3Ffrom%3Dtry");
    }
  };

  const activeTemplate =
    FREE_ATS_TEMPLATES.find((t) => t.id === templateId) || FREE_ATS_TEMPLATES[0];

  const upfrontTermsText = PDF_WATERMARK_ON_FREE_TEMPLATES
    ? `Try freely with no signup. Create a free account ($${PLAN_PRICING.freeUsd}, no credit card) only when you're ready to save or export a PDF on ${FREE_TEMPLATE_COUNT} ATS templates.`
    : `Try freely with no signup. Create a free account ($${PLAN_PRICING.freeUsd}, no credit card) only when you're ready to save or export a watermark-free PDF on ${FREE_TEMPLATE_COUNT} ATS templates.`;

  const commonPreviewProps = {
    content: previewContent,
    style: PREVIEW_STYLE,
    pageIndex: 0,
    totalPages: 1,
    editable: false,
  };

  return (
    <div className="min-h-screen bg-[#f1efe9] text-[#202124]">
      <MarketingNavbar variant="page" />

      <main className="mx-auto max-w-[1280px] px-4 pt-24 pb-16 sm:px-6 sm:pt-28">
        {/* Header & Upfront Transparency Strip */}
        <section className="rounded-[24px] border border-[#dad5cb] bg-white p-5 sm:p-6">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-[680px]">
              <FarnaviTag>Try-First Interactive Sandbox · Zero Signup</FarnaviTag>
              <h1 className="fnv-serif mt-2.5 text-[28px] leading-[1.15] tracking-[-0.02em] text-[#1d2a22] sm:text-[36px]">
                Edit a live ATS-safe resume right now.
              </h1>
              <p className="mt-1.5 text-[14px] leading-relaxed text-[#4a5a4f]">
                Starting from a blank page is the hardest part — we pre-loaded a realistic sample so
                you can swap in your own experience and watch the 1:1 paper preview update live.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                data-testid="try-save-export-btn"
                onClick={handleSaveAndExport}
                className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-[#2e4636] px-5 text-[13.5px] font-medium text-[#f7f4ee] transition-colors hover:bg-[#23362a] cursor-pointer"
              >
                <span>Save &amp; Export Free PDF</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <Link
                href="/ats-xray"
                className="inline-flex h-11 items-center justify-center rounded-full border border-[#dad5cb] bg-[#f7f4ee] px-4 text-[13px] font-medium text-[#1d2a22] transition-colors hover:bg-[#ece7de]"
              >
                Scan Existing File
              </Link>
            </div>
          </div>

          <div
            data-testid="try-upfront-terms"
            className="mt-4 flex items-start gap-2 rounded-[14px] border border-[#c3cfc4] bg-[#eef3ee] px-3.5 py-2.5 text-[12.5px] leading-relaxed text-[#2e4636]"
          >
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#2e4636]" />
            <span>{upfrontTermsText} Your edits stay purely in this browser tab until you click Save.</span>
          </div>

          {saveNotice && (
            <div
              role="alert"
              className="mt-3 rounded-[14px] border border-[#d9aba1] bg-[#fdf1ee] px-3.5 py-2.5 text-[12.5px] text-[#8f3d22]"
            >
              {saveNotice}
            </div>
          )}
        </section>

        {/* Split Editor + Live 1:1 Preview */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left: Interactive Form */}
          <section
            aria-label="Resume editor controls"
            className="rounded-[24px] border border-[#dad5cb] bg-white p-5 sm:p-6 lg:col-span-5 space-y-5"
          >
            {/* Template Switcher + Sample/Blank */}
            <div className="space-y-3 border-b border-[#ece7de] pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] font-semibold uppercase tracking-wide text-[#5c6b60]">
                  Free ATS Template
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="try-load-sample-btn"
                    onClick={handleLoadSample}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-[#c3cfc4] bg-[#eef3ee] px-3 text-[11.5px] font-semibold text-[#2e4636] transition-colors hover:bg-[#e1ece2] cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Load Sample Data</span>
                  </button>
                  <button
                    type="button"
                    data-testid="try-clear-blank-btn"
                    onClick={handleClearBlank}
                    className="inline-flex h-8 items-center gap-1 rounded-full border border-[#dad5cb] bg-white px-3 text-[11.5px] font-medium text-[#4a5a4f] transition-colors hover:bg-[#f7f4ee] cursor-pointer"
                  >
                    <Eraser className="h-3 w-3" />
                    <span>Start Blank</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                {FREE_ATS_TEMPLATES.map((tpl) => {
                  const active = templateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      data-testid={`try-tpl-${tpl.id}`}
                      onClick={() => setTemplateId(tpl.id)}
                      className={cn(
                        "rounded-[14px] border px-3 py-2 text-left transition-colors cursor-pointer",
                        active
                          ? "border-[#2e4636] bg-[#eef3ee]"
                          : "border-[#dad5cb] bg-[#f7f4ee]/60 hover:border-[#a1aba0]"
                      )}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[12.5px] font-semibold text-[#1d2a22]">{tpl.name}</span>
                        {active && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#2e4636]" />}
                      </div>
                      <div className="mt-0.5 text-[10.5px] text-[#5c6b60]">{tpl.note}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Contact & Identity */}
            <div className="space-y-3">
              <h2 className="text-[13px] font-semibold text-[#1d2a22]">Header &amp; Contact</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="try-name" className="mb-1 block text-[12px] font-medium text-[#4a5a4f]">
                    Full Name
                  </label>
                  <input
                    id="try-name"
                    data-testid="try-input-name"
                    type="text"
                    value={content.name}
                    onChange={(e) => handleNameChange(e.target.value)}
                    placeholder="e.g. Jordan Patel"
                    className="h-10 w-full rounded-[12px] border border-[#dad5cb] bg-[#f7f4ee]/60 px-3 text-[13.5px] text-[#1d2a22] focus:border-[#2e4636] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="try-role" className="mb-1 block text-[12px] font-medium text-[#4a5a4f]">
                    Target Role / Headline
                  </label>
                  <input
                    id="try-role"
                    type="text"
                    value={content.role}
                    onChange={(e) => setContent((p) => ({ ...p, role: e.target.value }))}
                    placeholder="e.g. Senior Product Manager"
                    className="h-10 w-full rounded-[12px] border border-[#dad5cb] bg-[#f7f4ee]/60 px-3 text-[13px] text-[#1d2a22] focus:border-[#2e4636] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="try-email" className="mb-1 block text-[12px] font-medium text-[#4a5a4f]">
                    Email
                  </label>
                  <input
                    id="try-email"
                    type="email"
                    value={content.email}
                    onChange={(e) => setContent((p) => ({ ...p, email: e.target.value }))}
                    placeholder="you@example.com"
                    className="h-9 w-full rounded-[12px] border border-[#dad5cb] bg-[#f7f4ee]/60 px-3 text-[12.5px] text-[#1d2a22] focus:border-[#2e4636] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="try-phone" className="mb-1 block text-[12px] font-medium text-[#4a5a4f]">
                    Phone
                  </label>
                  <input
                    id="try-phone"
                    type="text"
                    value={content.phone}
                    onChange={(e) => setContent((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="+1 (555) 014-8920"
                    className="h-9 w-full rounded-[12px] border border-[#dad5cb] bg-[#f7f4ee]/60 px-3 text-[12.5px] text-[#1d2a22] focus:border-[#2e4636] focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="try-location" className="mb-1 block text-[12px] font-medium text-[#4a5a4f]">
                    Location
                  </label>
                  <input
                    id="try-location"
                    type="text"
                    value={content.location || ""}
                    onChange={(e) => setContent((p) => ({ ...p, location: e.target.value }))}
                    placeholder="New York, NY / Remote"
                    className="h-9 w-full rounded-[12px] border border-[#dad5cb] bg-[#f7f4ee]/60 px-3 text-[12.5px] text-[#1d2a22] focus:border-[#2e4636] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Summary */}
            <div className="space-y-2 border-t border-[#ece7de] pt-4">
              <label htmlFor="try-summary" className="block text-[13px] font-semibold text-[#1d2a22]">
                Professional Summary
              </label>
              <textarea
                id="try-summary"
                rows={3}
                value={content.summary}
                onChange={(e) => setContent((p) => ({ ...p, summary: e.target.value }))}
                placeholder="2–3 concise sentences highlighting your core scope and outcomes..."
                className="w-full rounded-[14px] border border-[#dad5cb] bg-[#f7f4ee]/60 p-3 text-[12.5px] leading-relaxed text-[#1d2a22] focus:border-[#2e4636] focus:bg-white focus:outline-none"
              />
            </div>

            {/* Experience */}
            <div className="space-y-3 border-t border-[#ece7de] pt-4">
              <div className="flex items-center justify-between">
                <h2 className="text-[13px] font-semibold text-[#1d2a22]">Experience</h2>
                <button
                  type="button"
                  onClick={addExperience}
                  className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#2e4636] hover:underline cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add role</span>
                </button>
              </div>
              <div className="space-y-3">
                {content.experience.map((exp, idx) => (
                  <div
                    key={exp.id || idx}
                    className="rounded-[16px] border border-[#dad5cb] bg-[#f7f4ee]/50 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11.5px] font-semibold text-[#5c6b60]">
                        Role {idx + 1}
                      </span>
                      {content.experience.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeExperience(idx)}
                          className="inline-flex items-center gap-1 text-[11px] text-[#8f3d22] hover:underline cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={exp.role}
                        onChange={(e) => updateExperience(idx, { role: e.target.value })}
                        placeholder="Job title"
                        className="h-9 rounded-[10px] border border-[#dad5cb] bg-white px-2.5 text-[12.5px] text-[#1d2a22]"
                      />
                      <input
                        type="text"
                        value={exp.company}
                        onChange={(e) => updateExperience(idx, { company: e.target.value })}
                        placeholder="Company"
                        className="h-9 rounded-[10px] border border-[#dad5cb] bg-white px-2.5 text-[12.5px] text-[#1d2a22]"
                      />
                    </div>
                    <input
                      type="text"
                      value={exp.period}
                      onChange={(e) => updateExperience(idx, { period: e.target.value })}
                      placeholder="Dates (e.g. 2022 – Present)"
                      className="h-9 w-full rounded-[10px] border border-[#dad5cb] bg-white px-2.5 text-[12px] text-[#1d2a22]"
                    />
                    <textarea
                      rows={3}
                      value={exp.description}
                      onChange={(e) => updateExperience(idx, { description: e.target.value })}
                      placeholder="One bullet per line (e.g. Led redesign that lifted activation by 19%)"
                      className="w-full rounded-[10px] border border-[#dad5cb] bg-white p-2.5 text-[12px] leading-relaxed text-[#1d2a22]"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Skills */}
            <div className="space-y-2 border-t border-[#ece7de] pt-4">
              <label htmlFor="try-skills" className="block text-[13px] font-semibold text-[#1d2a22]">
                Skills (comma-separated)
              </label>
              <input
                id="try-skills"
                type="text"
                value={skillsText}
                onChange={(e) => handleSkillsChange(e.target.value)}
                placeholder="Product Strategy, SQL, Figma, Stakeholder Management"
                className="h-10 w-full rounded-[12px] border border-[#dad5cb] bg-[#f7f4ee]/60 px-3 text-[12.5px] text-[#1d2a22] focus:border-[#2e4636] focus:bg-white focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={handleSaveAndExport}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#2e4636] px-5 text-[13.5px] font-medium text-[#f7f4ee] transition-colors hover:bg-[#23362a] cursor-pointer"
            >
              <Sparkles className="h-4 w-4" />
              <span>Save Draft &amp; Open Full Studio</span>
            </button>
          </section>

          {/* Right: Live Scaled 1:1 Paper Preview */}
          <section
            aria-label="Live resume preview"
            className="rounded-[24px] border border-[#dad5cb] bg-white p-4 sm:p-6 lg:col-span-7 lg:sticky lg:top-24"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ece7de]">
              <div>
                <div className="text-[13px] font-semibold text-[#1d2a22]">
                  Live 1:1 Preview — {activeTemplate.name}
                </div>
                <div className="text-[11.5px] text-[#5c6b60]">
                  A4 · Single-column ATS-safe · Updates as you type
                </div>
              </div>
              <span className="rounded-full border border-[#c3cfc4] bg-[#eef3ee] px-2.5 py-0.5 text-[11px] font-semibold text-[#2e4636]">
                ATS 100/100
              </span>
            </div>

            <div className="mt-4 rounded-[16px] border border-[#ece7de] bg-[#f7f4ee] p-3 sm:p-5 overflow-hidden">
              <div
                ref={previewWrapRef}
                data-testid="try-live-preview"
                className="relative mx-auto w-full max-w-[600px] overflow-hidden rounded-[4px] bg-white shadow-[0_14px_30px_-14px_rgba(29,42,34,0.28)]"
                style={{ height: Math.max(240, Math.round(A4_HEIGHT_PX * previewScale)) }}
              >
                <div
                  style={{
                    width: A4_WIDTH_PX,
                    height: A4_HEIGHT_PX,
                    transform: `scale(${previewScale})`,
                    transformOrigin: "top left",
                    pointerEvents: "none",
                  }}
                >
                  {templateId === "11" && <Series11Exact {...commonPreviewProps} />}
                  {templateId === "12" && <Series12Exact {...commonPreviewProps} />}
                  {templateId === "14" && <Series14Exact {...commonPreviewProps} />}
                </div>
              </div>
            </div>
          </section>
        </div>
      </main>

      <MarketingFooter variant="compact" />
    </div>
  );
}
