"use client";

import React, { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { apiUploadMedia } from "@/lib/api/media-client";
import { useStore, uid, type Doc, type Content, type Exp, type Edu } from "@/lib/store";
import { PREWRITTEN_PHRASES } from "@/lib/catalog";
import { getTemplateManifest } from "@/lib/editor/template-manifest";
import { getReverseChronologicalYears } from "@/lib/editor/date-format";
import { SAGE_BLANK_PATTERN } from "@/lib/editor/sage-blanks";
import { getBullets } from "@/components/render/series-all";
import { ResponsiveModal } from "@/components/shared";
import { pluralize } from "@/lib/utils";
import {
  Camera,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Plus,
  Sparkles,
  BookOpen,
  Calendar,
  MoreHorizontal,
  Copy,
  Eye,
  EyeOff,
  Trash2,
  ArrowRightLeft,
  TrendingUp,
  Clipboard,
  Scissors,
  Wand2,
  AlertTriangle,
  HeartPulse,
  GraduationCap,
  Globe,
  X,
} from "lucide-react";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const CEFR_LEVELS = [
  { id: "A1", label: "Beginner", desc: "You can handle basic phrases and introductions." },
  { id: "A2", label: "Elementary", desc: "You can follow simple everyday topics and short messages." },
  { id: "B1", label: "Intermediate", desc: "You can discuss familiar work topics and write clear notes." },
  { id: "B2", label: "Upper intermediate", desc: "You can work in meetings and write emails, with some effort." },
  { id: "C1", label: "Advanced", desc: "You work fluently in meetings, presentations, and detailed writing." },
  { id: "C2", label: "Proficient", desc: "You express nuanced ideas effortlessly across any context." },
  { id: "Native", label: "Native", desc: "Your primary or bilingual language." },
] as const;

type CefrId = (typeof CEFR_LEVELS)[number]["id"];

interface SmartDateParsed {
  year: number | null;
  month: number | null; // 1..12
  present: boolean;
}

function parseSmartDateInput(raw: string): SmartDateParsed {
  const s = (raw || "").trim();
  if (!s) return { year: null, month: null, present: false };
  if (/^(present|current|now)$/i.test(s)) return { year: null, month: null, present: true };

  // Support MM/YY or MM/YYYY (e.g. 03/22, 01/2026)
  const slash = s.match(/^(\d{1,2})\s*\/\s*(\d{2,4})$/);
  if (slash) {
    const m = Math.min(12, Math.max(1, Number(slash[1])));
    let y = Number(slash[2]);
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    return { year: y, month: m, present: false };
  }

  // Support Month + Year (e.g. Mar 2022, jan 26)
  const mIdx = MONTHS.findIndex((m) => new RegExp(`\\b${m}[a-z]*\\b`, "i").test(s));
  const y4 = s.match(/\b(19|20)\d{2}\b/);
  const y2 = !y4 ? s.match(/\b(\d{2})\b/) : null;
  let year: number | null = y4 ? Number(y4[0]) : null;
  if (year === null && y2) {
    const n = Number(y2[1]);
    year = n >= 70 ? 1900 + n : 2000 + n;
  }
  return { year, month: mIdx >= 0 ? mIdx + 1 : null, present: false };
}

function formatSmartDate(d: SmartDateParsed, showMonths: boolean): string {
  if (d.present) return "Present";
  if (!d.year) return "";
  if (!showMonths || !d.month) return String(d.year);
  return `${MONTHS[d.month - 1]} ${d.year}`;
}

function dateToMonthStamp(d: SmartDateParsed): number | null {
  if (d.present) {
    const now = new Date();
    return now.getFullYear() * 12 + (now.getMonth() + 1);
  }
  if (!d.year) return null;
  return d.year * 12 + (d.month ?? 6);
}

function splitPeriod(period: string, current?: boolean): { start: SmartDateParsed; end: SmartDateParsed } {
  const parts = (period || "").split(/\s*(?:\u2013|\u2014|-|to)\s*/i);
  const start = parseSmartDateInput(parts[0] || "");
  const end = current
    ? { year: null, month: null, present: true }
    : parseSmartDateInput(parts[1] || "");
  return { start, end };
}

function computeRoleDuration(period: string, current?: boolean): string {
  const { start, end } = splitPeriod(period, current);
  const a = dateToMonthStamp(start);
  const b = dateToMonthStamp(end);
  if (!a || !b || b < a) return "";
  const months = b - a + 1;
  const yrs = Math.floor(months / 12);
  const mos = months % 12;
  if (yrs > 0 && mos > 0) return `${yrs} ${yrs === 1 ? "yr" : "yrs"} ${mos} ${mos === 1 ? "mo" : "mos"}`;
  if (yrs > 0) return `${yrs} ${yrs === 1 ? "yr" : "yrs"}`;
  return `${mos} ${mos === 1 ? "mo" : "mos"}`;
}

function initialsFrom(name: string): string {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return (parts[0] || "FN").slice(0, 2).toUpperCase();
}

// ============================================================================
// 1. CONTACT SECTION EDITOR (05-write-contact)
// Preserves First/Last/Headline placeholders required by phase6b E2E tests!
// ============================================================================
export function ContactSectionEditor({ doc }: { doc: Doc }) {
  const { updateDoc } = useStore();
  const c = doc.content;
  const sId = String(doc.series || doc.template || "11");
  const manifest = useMemo(() => getTemplateManifest(sId), [sId]);
  const settings = doc.settings || ({} as any);
  const vis = (doc.visibility || {}) as Record<string, boolean>;
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [showMoreLinks, setShowMoreLinks] = useState(Boolean(c.website));
  const [showMoreDetails, setShowMoreDetails] = useState(
    Boolean(c.nationality || c.dob || c.drivingLicense)
  );
  const [linkLabel, setLinkLabel] = useState<"Portfolio" | "GitHub" | "ORCID" | "Website">("Portfolio");

  const nameParts = (c.name || "").trim().split(/\s+/).filter(Boolean);
  const firstNameVal = c.firstName ?? nameParts[0] ?? "";
  const lastNameVal = c.lastName ?? (nameParts.length > 1 ? nameParts.slice(1).join(" ") : "");

  const patchContent = (next: Partial<Content>) => {
    updateDoc(doc.id, { content: { ...c, ...next } });
  };

  const patchSetting = (key: string, val: boolean) => {
    updateDoc(doc.id, {
      settings: { ...(doc.settings || {}), [key]: val } as any,
    });
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    const ALLOWED = new Set(["image/png", "image/jpeg", "image/webp"]);
    if (!ALLOWED.has(file.type) || (file.name || "").toLowerCase().endsWith(".svg")) {
      toast.error("Only PNG, JPG, or WebP images are allowed.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Please select an image under 5 MB.");
      return;
    }
    try {
      const asset = await apiUploadMedia(file, "photo", doc.id);
      patchContent({ photo: asset.url, photoUrl: asset.url, emblemType: "photo" });
      updateDoc(doc.id, { visibility: { ...vis, photo: true } });
      toast.success("Profile photo uploaded");
    } catch (err: any) {
      toast.error(err?.message || "Could not upload photo");
    }
  };

  const photoShown = manifest.supportsPhoto && vis.photo !== false && Boolean(c.photo || c.photoUrl);

  return (
    <div className="ed-sec-stack">
      {/* Avatar + Name Header (05-write-contact) */}
      <div className="ed-ios-prof">
        <div className="ed-ios-ph">
          {(c.photo || c.photoUrl) && manifest.supportsPhoto ? (
            <img
              src={c.photo || c.photoUrl}
              alt={c.name || "Profile photo"}
              className="h-full w-full rounded-full object-cover"
            />
          ) : (
            <span>{initialsFrom(c.name)}</span>
          )}
          {manifest.supportsPhoto && (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              aria-label="Upload profile photo"
              title="Upload profile photo"
              className="ed-ios-cam"
            >
              <Camera strokeWidth={1.8} className="h-3.5 w-3.5" />
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={handlePhotoUpload}
          />
        </div>
        <div className="ed-ios-prof-nm">{c.name?.trim() || "Your Name"}</div>
        <div className="ed-ios-prof-sb">{c.role?.trim() || "Target role or headline"}</div>
      </div>

      {/* Name & Headline Group (Exact placeholders preserved for E2E gates) */}
      <div className="ed-ios-g">
        <div className="ed-ios-fld">
          <label htmlFor="ed-first-name" className="ed-ios-fld-lb">First</label>
          <input
            id="ed-first-name"
            type="text"
            value={firstNameVal}
            onChange={(e) => {
              const fn = e.target.value;
              const full = [fn, lastNameVal].filter(Boolean).join(" ").trim();
              patchContent({ firstName: fn, lastName: lastNameVal, name: full });
            }}
            placeholder="e.g. Viana"
            className="ed-ios-fld-in"
          />
        </div>
        <div className="ed-ios-fld">
          <label htmlFor="ed-last-name" className="ed-ios-fld-lb">Last</label>
          <input
            id="ed-last-name"
            type="text"
            value={lastNameVal}
            onChange={(e) => {
              const ln = e.target.value;
              const full = [firstNameVal, ln].filter(Boolean).join(" ").trim();
              patchContent({ firstName: firstNameVal, lastName: ln, name: full });
            }}
            placeholder="e.g. Fariqi"
            className="ed-ios-fld-in"
          />
        </div>
        <div className="ed-ios-fld">
          <label htmlFor="ed-headline" className="ed-ios-fld-lb">Headline</label>
          <input
            id="ed-headline"
            type="text"
            value={c.role || ""}
            onChange={(e) => patchContent({ role: e.target.value })}
            placeholder="e.g. Senior Product Designer, Registered Nurse"
            className="ed-ios-fld-in"
          />
        </div>
      </div>

      {/* Contact Details Group (05-write-contact) */}
      <div className="ed-ios-g">
        <div className="ed-ios-inf-row">
          <input
            type="tel"
            aria-label="Mobile phone"
            value={c.phone || ""}
            onChange={(e) => patchContent({ phone: e.target.value })}
            placeholder="+1 (555) 234-5678"
            className="ed-ios-inf-in"
          />
          <span className="ed-ios-inf-sub">mobile</span>
        </div>
        <div className="ed-ios-inf-row">
          <input
            type="email"
            aria-label="Email address"
            value={c.email || ""}
            onChange={(e) => patchContent({ email: e.target.value })}
            placeholder="you@email.com"
            className="ed-ios-inf-in"
          />
          <span className="ed-ios-inf-sub">email</span>
        </div>
        <div className="ed-ios-inf-row">
          <input
            type="text"
            aria-label="LinkedIn URL"
            value={c.linkedin || ""}
            onChange={(e) => patchContent({ linkedin: e.target.value })}
            placeholder="Linkedin.com/in/yourname"
            className="ed-ios-inf-in"
          />
          <span className="ed-ios-inf-sub">LinkedIn</span>
        </div>
        <div className="ed-ios-inf-row">
          <input
            type="text"
            aria-label="City and country"
            value={c.location || ""}
            onChange={(e) => patchContent({ location: e.target.value })}
            placeholder="Berlin, Germany"
            className="ed-ios-inf-in"
          />
          <span className="ed-ios-inf-sub">city {"\u00B7"} no street address needed</span>
        </div>
      </div>

      {/* Labelled Links (Portfolio / GitHub / ORCID / Website) */}
      {showMoreLinks ? (
        <div className="ed-ios-g">
          <div className="ed-ios-fld">
            <select
              aria-label="Link type"
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value as any)}
              className="ed-ios-sel-inline"
            >
              <option value="Portfolio">Portfolio</option>
              <option value="GitHub">GitHub</option>
              <option value="ORCID">ORCID</option>
              <option value="Website">Website</option>
            </select>
            <input
              type="text"
              value={c.website || ""}
              onChange={(e) => patchContent({ website: e.target.value })}
              placeholder="yourportfolio.com"
              className="ed-ios-fld-in"
            />
          </div>
        </div>
      ) : (
        <div className="ed-ios-g">
          <button
            type="button"
            onClick={() => setShowMoreLinks(true)}
            className="ed-ios-c ed-ios-add-row"
          >
            <span className="ed-ios-pc">
              <Plus strokeWidth={2.5} className="h-3 w-3" />
            </span>
            <span className="font-medium">Add portfolio, GitHub or website</span>
          </button>
        </div>
      )}

      {/* Series 24 Healthcare Emblem Picker (Preserved existing feature) */}
      {sId === "24" && (
        <>
          <div className="ed-ios-gh">HEALTHCARE HEADER BADGE</div>
          <div className="ed-ios-g">
            <div className="ed-ios-c justify-between">
              <div className="flex items-center gap-2 text-[13px] font-medium">
                <HeartPulse strokeWidth={1.7} className="h-4 w-4 text-[var(--app-forest)]" />
                <span>Emblem style</span>
              </div>
              <div className="ed-ios-seg ed-ios-seg-compact">
                {(["healthcare", "photo", "none"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    data-active={(c.emblemType || "healthcare") === mode ? "true" : "false"}
                    onClick={() => patchContent({ emblemType: mode })}
                    className="ed-ios-seg-btn px-2.5 text-[12px] capitalize"
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* ON THE PAGE switches */}
      <div className="ed-ios-gh">ON THE PAGE</div>
      <div className="ed-ios-g">
        {manifest.supportsPhoto ? (
          <button
            type="button"
            role="switch"
            aria-checked={photoShown}
            onClick={() => {
              if (!c.photo && !c.photoUrl) {
                fileRef.current?.click();
                return;
              }
              updateDoc(doc.id, { visibility: { ...vis, photo: !photoShown } });
            }}
            className="ed-ios-c justify-between"
          >
            <div className="ed-ios-v">
              <b>Photo</b>
              {!c.photo && !c.photoUrl && <span>Tap to upload a portrait</span>}
            </div>
            <i className="ed-switch" data-on={photoShown ? "true" : "false"} aria-hidden="true" />
          </button>
        ) : (
          <div className="ed-ios-c ed-ios-off cursor-default">
            <div className="ed-ios-v">
              <b>Photo</b>
              <span>This template has no photo</span>
            </div>
          </div>
        )}

        <button
          type="button"
          role="switch"
          aria-checked={settings.showTitle !== false}
          onClick={() => patchSetting("showTitle", settings.showTitle === false)}
          className="ed-ios-c justify-between"
        >
          <div className="ed-ios-v">
            <b>Headline under name</b>
          </div>
          <i className="ed-switch" data-on={settings.showTitle !== false ? "true" : "false"} aria-hidden="true" />
        </button>

        <button
          type="button"
          role="switch"
          aria-checked={settings.showLocation !== false}
          onClick={() => patchSetting("showLocation", settings.showLocation === false)}
          className="ed-ios-c justify-between"
        >
          <div className="ed-ios-v">
            <b>City &amp; country</b>
          </div>
          <i className="ed-switch" data-on={settings.showLocation !== false ? "true" : "false"} aria-hidden="true" />
        </button>
      </div>

      <p className="ed-ios-gf">
        Photos are common in Germany, rare in the US and UK. Sage turns it off when you tailor for a US job.
      </p>

      {/* More Details behind a button (Nationality, DOB, Driving license + country privacy note) */}
      <div className="ed-ios-g mt-2">
        <button
          type="button"
          onClick={() => setShowMoreDetails((v) => !v)}
          className="ed-ios-c justify-between"
        >
          <div className="ed-ios-v">
            <b>More details</b>
            <span>Nationality, date of birth, driving license</span>
          </div>
          {showMoreDetails ? (
            <ChevronDown strokeWidth={2} className="ed-ios-chev" />
          ) : (
            <ChevronRight strokeWidth={2} className="ed-ios-chev" />
          )}
        </button>

        {showMoreDetails && (
          <>
            <div className="ed-ios-fld">
              <span className="ed-ios-fld-lb">Nationality</span>
              <input
                type="text"
                value={c.nationality || ""}
                onChange={(e) => patchContent({ nationality: e.target.value })}
                placeholder="Optional"
                className="ed-ios-fld-in"
              />
            </div>
            <div className="ed-ios-fld">
              <span className="ed-ios-fld-lb">Birth date</span>
              <input
                type="text"
                value={c.dob || ""}
                onChange={(e) => patchContent({ dob: e.target.value })}
                placeholder="Optional"
                className="ed-ios-fld-in"
              />
            </div>
            <div className="ed-ios-fld">
              <span className="ed-ios-fld-lb">License</span>
              <input
                type="text"
                value={c.drivingLicense || ""}
                onChange={(e) => patchContent({ drivingLicense: e.target.value })}
                placeholder="Optional"
                className="ed-ios-fld-in"
              />
            </div>
          </>
        )}
      </div>
      {showMoreDetails && (
        <p className="ed-ios-gf">
          Skip date of birth and nationality for US, UK, and Canadian applications to avoid bias.
        </p>
      )}
    </div>
  );
}

// ============================================================================
// 2. SUMMARY SECTION EDITOR (06-write-summary)
// ============================================================================
export function SummarySectionEditor({
  doc,
  onPatchContent,
}: {
  doc: Doc;
  onPatchContent?: (next: Content) => void;
}) {
  const { updateDoc } = useStore();
  const c = doc.content;
  const [appliedSource, setAppliedSource] = useState<string | null>(null);
  const [tone, setTone] = useState<"short" | "balanced" | "detailed">("balanced");
  const [summaryVersion, setSummaryVersion] = useState<"general" | "tailored">("general");
  const [tailoredDraft, setTailoredDraft] = useState<string>("");
  const [phraseOpen, setPhraseOpen] = useState(false);
  const [phraseFilter, setPhraseFilter] = useState("All");
  const [sageProposal, setSageProposal] = useState<{ text: string; source: string } | null>(null);

  const summaryText = c.summary || "";
  const charCount = summaryText.length;
  const wordsCount = summaryText.trim() ? summaryText.trim().split(/\s+/).length : 0;
  const linesEst = wordsCount > 0 ? Math.max(1, Math.min(5, Math.ceil(wordsCount / 16))) : 0;
  const targetPct = Math.min(100, Math.round((charCount / 600) * 100));
  const meterTone = charCount >= 300 && charCount <= 600 ? "ok" : charCount > 600 ? "warn" : "need";

  const patchSummary = (next: string, recordUndo = false) => {
    const merged = { ...c, summary: next };
    if (recordUndo && onPatchContent) onPatchContent(merged);
    else updateDoc(doc.id, { content: merged });
  };

  // Grounded Sage draft strictly from user's own Experience & Skills (never invents metrics)
  const buildGroundedDraft = (targetTone: "short" | "balanced" | "detailed", focusHint?: string) => {
    const role = (c.role || c.experience?.[0]?.role || "Specialist").trim();
    const topCompanies = (c.experience || [])
      .map((e) => e.company)
      .filter(Boolean)
      .slice(0, 2);
    const topSkills = [...(c.skills || []), ...(c.technicalSkills || [])].filter(Boolean).slice(0, 3);
    const firstBullet = c.experience?.[0] ? getBullets(c.experience[0])[0] : "";

    const parts: string[] = [];
    if (topCompanies.length > 0) {
      parts.push(`${role} with hands-on experience at ${topCompanies.join(" and ")}.`);
    } else {
      parts.push(`${role} focused on clear execution and measurable user outcomes.`);
    }
    if (targetTone !== "short" && topSkills.length > 0) {
      parts.push(`Core strengths include ${topSkills.join(", ")}.`);
    }
    if (focusHint) {
      parts.push(`Focused next on ${focusHint}.`);
    } else if (targetTone === "detailed" && firstBullet) {
      parts.push(firstBullet.endsWith(".") ? firstBullet : `${firstBullet}.`);
    }

    setSageProposal({
      text: parts.join(" "),
      source: "from your resume, nothing new added",
    });
  };

  const phraseCategories = [
    "All",
    ...Array.from(new Set((PREWRITTEN_PHRASES.summary || []).map((p) => p.role))),
  ];

  return (
    <div className="ed-sec-stack">
      {/* Note card with live 300-600 character target meter */}
      <div className="ed-ios-note">
        <textarea
          rows={5}
          value={summaryText}
          onChange={(e) => patchSummary(e.target.value)}
          placeholder="Showcase your top accomplishments upfront, quantifying impacts with metrics\u2026"
          className="ed-ios-textarea"
        />
        <div className="ed-ios-meter">
          <span className="ed-ios-meter-bar">
            <i data-tone={meterTone} style={{ width: `${Math.max(6, targetPct)}%` }} />
          </span>
          <span className="app-tnum whitespace-nowrap">
            {charCount} / 300{"\u2013"}600 chars {"\u00B7"} {linesEst} of 3 lines {"\u00B7"} {pluralize(wordsCount, "word")}
          </span>
        </div>
        {appliedSource && (
          <div className="ed-src-chip mt-2">
            <Sparkles strokeWidth={1.7} className="h-3 w-3" />
            <span>{appliedSource}</span>
          </div>
        )}
      </div>

      {/* Tone segmented control (06-write-summary) */}
      <div className="ed-ios-gh">TONE</div>
      <div className="ed-ios-seg" role="tablist" aria-label="Summary tone">
        {(
          [
            { id: "short", label: "Short" },
            { id: "balanced", label: "Balanced" },
            { id: "detailed", label: "Detailed" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tone === t.id}
            data-active={tone === t.id ? "true" : "false"}
            onClick={() => {
              setTone(t.id);
              buildGroundedDraft(t.id);
            }}
            className="ed-ios-seg-btn"
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Sage Ask-First & Draft from Experience (06-write-summary) */}
      <div className="ed-tg">
        <div className="ed-tg-bub">
          <div className="ed-tg-who">
            <Sparkles strokeWidth={1.7} className="h-3 w-3" />
            <span>Sage</span>
          </div>
          <div>
            {summaryText.length < 220
              ? "A third line could name what you want next. Which fits?"
              : "Want a fresh draft built strictly from your Experience and Skills?"}
          </div>
          <div className="ed-tg-tm">from your profile, not invented</div>
        </div>

        <div className="ed-tg-kbd">
          <button
            type="button"
            onClick={() => buildGroundedDraft(tone, `a senior ${(c.role || "product").toLowerCase()} role`)}
            className="ed-tg-key"
          >
            Senior role focus
          </button>
          <button
            type="button"
            onClick={() => buildGroundedDraft(tone, "cross-functional team leadership")}
            className="ed-tg-key"
          >
            Leadership focus
          </button>
          <button
            type="button"
            onClick={() => buildGroundedDraft(tone)}
            className="ed-tg-key ed-tg-key-wide"
          >
            Draft from my Experience
          </button>
          <button
            type="button"
            onClick={() => setPhraseOpen(true)}
            className="ed-tg-key ed-tg-key-wide"
          >
            Browse pre-written examples{"\u2026"}
          </button>
        </div>

        {sageProposal && (
          <div className="ed-prop-card">
            <div className="ed-tg-who">
              <Sparkles strokeWidth={1.7} className="h-3 w-3" />
              <span>Sage draft</span>
            </div>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--app-ink)]">
              {sageProposal.text}
            </p>
            <div className="mt-1.5 text-[11.5px] text-[var(--app-ink-3)]">{sageProposal.source}</div>
            <div className="ed-prop-acts">
              <button
                type="button"
                onClick={() => {
                  const prev = summaryText;
                  patchSummary(sageProposal.text, true);
                  setAppliedSource(sageProposal.source);
                  setSageProposal(null);
                  toast("Summary updated", {
                    action: { label: "Undo", onClick: () => { patchSummary(prev); setAppliedSource(null); } },
                  });
                }}
                className="ed-prop-btn ed-prop-btn-pri"
              >
                Use it
              </button>
              <button
                type="button"
                onClick={() => {
                  patchSummary(sageProposal.text);
                  setSageProposal(null);
                }}
                className="ed-prop-btn"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => setSageProposal(null)}
                className="ed-prop-btn"
              >
                Keep mine
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Versions (General / Tailored) */}
      <div className="ed-ios-gh">VERSIONS</div>
      <div className="ed-ios-g">
        <button
          type="button"
          onClick={() => {
            if (summaryVersion === "tailored") {
              setTailoredDraft(summaryText);
              setSummaryVersion("general");
            }
          }}
          className="ed-ios-c"
        >
          <div className="ed-ios-v">
            <b>General</b>
            <span>Default version for this resume</span>
          </div>
          {summaryVersion === "general" && (
            <Check strokeWidth={2.2} className="h-4 w-4 text-[var(--app-forest)]" />
          )}
        </button>
        <button
          type="button"
          onClick={() => {
            if (summaryVersion === "general") {
              setSummaryVersion("tailored");
              if (tailoredDraft) patchSummary(tailoredDraft);
            }
          }}
          className="ed-ios-c"
        >
          <div className="ed-ios-v">
            <b>
              {doc.tailoredCompany ? `Tailored \u00B7 ${doc.tailoredCompany}` : "Tailored version"}
            </b>
            <span>{doc.tailoredJobTitle || "Switch to keep a role-specific pitch"}</span>
          </div>
          {summaryVersion === "tailored" ? (
            <Check strokeWidth={2.2} className="h-4 w-4 text-[var(--app-forest)]" />
          ) : (
            <ChevronRight strokeWidth={2} className="ed-ios-chev" />
          )}
        </button>
      </div>

      {/* Preserved Pre-Written Summary Examples Modal */}
      <ResponsiveModal
        open={phraseOpen}
        onOpenChange={setPhraseOpen}
        title="Pre-Written Summary Examples"
        description="Click any recruiter-approved phrase to insert it into your summary."
      >
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {phraseCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setPhraseFilter(cat)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  phraseFilter === cat
                    ? "bg-[var(--app-forest)] text-[var(--app-paper)]"
                    : "bg-[var(--ed-btn2-bg)] text-[var(--app-ink-2)]"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="max-h-[320px] space-y-2 overflow-y-auto pr-1">
            {(PREWRITTEN_PHRASES.summary || [])
              .filter((p) => phraseFilter === "All" || p.role === phraseFilter)
              .map((item, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    patchSummary(item.text);
                    setPhraseOpen(false);
                    toast.success("Summary phrase inserted");
                  }}
                  className="block w-full rounded-[12px] bg-[var(--ed-panel-bg)] p-3 text-left transition-colors hover:bg-[var(--app-active)]"
                >
                  <div className="mb-1 text-[11px] font-semibold text-[var(--app-forest)]">{item.role}</div>
                  <p className="text-xs leading-relaxed text-[var(--app-ink)]">{item.text}</p>
                </button>
              ))}
          </div>
        </div>
      </ResponsiveModal>
    </div>
  );
}

// ============================================================================
// 3. EXPERIENCE SECTION EDITOR (03, g01, g02, g04, g06, g09, g10)
// ============================================================================
export function ExperienceSectionEditor({
  doc,
  onOpenImport,
  selectedRoleId,
  onSelectRoleId,
  onPatchContent,
}: {
  doc: Doc;
  onOpenImport: () => void;
  selectedRoleId: string | null;
  onSelectRoleId: (id: string | null) => void;
  onPatchContent?: (next: Content) => void;
}) {
  const { updateDoc } = useStore();
  const c = doc.content;
  const exps = c.experience || [];
  const [sageSourcesByKey, setSageSourcesByKey] = useState<Record<string, string>>({});
  const [typeOwnOpen, setTypeOwnOpen] = useState(false);
  const [typeOwnNote, setTypeOwnNote] = useState("");
  const [blankFillDrafts, setBlankFillDrafts] = useState<Record<string, string>>({});

  const setSelectedRoleId = onSelectRoleId;
  const [dateSheetRoleId, setDateSheetRoleId] = useState<string | null>(null);
  const [dateFieldFocus, setDateFieldFocus] = useState<"start" | "end">("start");
  const [dateYearCursor, setDateYearCursor] = useState<number>(new Date().getFullYear());
  const [showMonths, setShowMonths] = useState<boolean>(true);

  const [newRoleOpen, setNewRoleOpen] = useState<boolean>(false);
  const [newRoleDatesOpen, setNewRoleDatesOpen] = useState<boolean>(false);
  const [newRoleCompany, setNewRoleCompany] = useState<string>("");
  const [newRoleTitle, setNewRoleTitle] = useState<string>("");
  const [newRoleLocation, setNewRoleLocation] = useState<string>("");
  const [newRoleStart, setNewRoleStart] = useState<SmartDateParsed>({
    year: new Date().getFullYear(),
    month: 1,
    present: false,
  });
  const [newRoleEnd, setNewRoleEnd] = useState<SmartDateParsed>({
    year: null,
    month: null,
    present: true,
  });
  const [newRoleCurrent, setNewRoleCurrent] = useState<boolean>(true);
  const [roleMenuId, setRoleMenuId] = useState<string | null>(null);
  const [activeBulletKey, setActiveBulletKey] = useState<string | null>(null);
  const [bankHiddenByRole, setBankHiddenByRole] = useState<Record<string, string[]>>({});
  const [roleTypeById, setRoleTypeById] = useState<Record<string, string>>({});
  const [introModeById, setIntroModeById] = useState<Record<string, "intro-lines" | "lines-only" | "paragraph">>({});
  const [phraseRoleIdx, setPhraseRoleIdx] = useState<number | null>(null);
  const [sageBulletDraft, setSageBulletDraft] = useState<{
    roleId: string;
    bulletIdx: number;
    text: string;
    source: string;
  } | null>(null);

  const patchExps = (next: Exp[], recordUndo = false) => {
    const merged = { ...c, experience: next };
    if (recordUndo && onPatchContent) onPatchContent(merged);
    else updateDoc(doc.id, { content: merged });
  };

  const updateOneExp = (id: string, patch: Partial<Exp>, recordUndo = false) => {
    patchExps(exps.map((e) => (e.id === id ? { ...e, ...patch } : e)), recordUndo);
  };

  const setRoleBullets = (role: Exp, nextBullets: string[], recordUndo = false) => {
    updateOneExp(
      role.id,
      {
        bullets: nextBullets,
        description: nextBullets.map((b) => `\u2022 ${b}`).join("\n"),
      },
      recordUndo
    );
  };

  // Group roles by company (preserving order)
  const companyGroups = useMemo(() => {
    const map = new Map<string, { company: string; location: string; roles: Exp[] }>();
    for (const r of exps) {
      const key = (r.company || "Company").trim().toLowerCase();
      const existing = map.get(key);
      if (existing) {
        existing.roles.push(r);
      } else {
        map.set(key, {
          company: r.company?.trim() || "New Company",
          location: r.location?.trim() || "",
          roles: [r],
        });
      }
    }
    return Array.from(map.values());
  }, [exps]);

  const openNewRoleSheet = (companyName = "", location = "") => {
    setNewRoleCompany(companyName);
    setNewRoleTitle("");
    setNewRoleLocation(location);
    setNewRoleStart({ year: new Date().getFullYear(), month: 1, present: false });
    setNewRoleEnd({ year: null, month: null, present: true });
    setNewRoleCurrent(true);
    setDateYearCursor(new Date().getFullYear());
    setDateFieldFocus("start");
    setNewRoleDatesOpen(false);
    setDateSheetRoleId(null);
    setNewRoleOpen(true);
  };

  const addRole = (companyName = "", location = "") => {
    openNewRoleSheet(companyName, location);
  };

  const commitNewRole = () => {
    const companyTrim = newRoleCompany.trim();
    const titleTrim = newRoleTitle.trim();
    if (!companyTrim && !titleTrim) return;
    const sTxt = formatSmartDate(newRoleStart, showMonths);
    const eTxt = newRoleCurrent ? "Present" : formatSmartDate(newRoleEnd, showMonths);
    const periodStr = sTxt && eTxt ? `${sTxt} \u2013 ${eTxt}` : sTxt || eTxt || `Jan ${new Date().getFullYear()} \u2013 Present`;
    const created: Exp = {
      id: uid(),
      role: titleTrim || "New Role",
      company: companyTrim || "Company",
      location: newRoleLocation.trim(),
      period: periodStr,
      current: newRoleCurrent,
      bullets: [""],
      description: "",
    };
    patchExps([created, ...exps], true);
    setNewRoleOpen(false);
    setNewRoleDatesOpen(false);
    setSelectedRoleId(created.id);
    toast.success(companyTrim ? `Added role at ${companyTrim}` : "Added new role");
  };

  const companySuggestions = useMemo(() => {
    const q = newRoleCompany.trim().toLowerCase();
    const base = [
      { name: "N26", abbr: "N26", meta: "Banking \u00B7 Berlin", city: "Berlin", alt: false },
      { name: "N2K Capital", abbr: "N2", meta: "Finance \u00B7 London", city: "London", alt: true },
      { name: "Klarna", abbr: "K", meta: "Fintech \u00B7 Stockholm", city: "Stockholm", alt: false },
      { name: "Delivery Hero", abbr: "DH", meta: "Delivery \u00B7 Berlin", city: "Berlin", alt: true },
      { name: "Stripe", abbr: "ST", meta: "Payments \u00B7 Dublin", city: "Dublin", alt: false },
      { name: "Figma", abbr: "FG", meta: "Design \u00B7 San Francisco", city: "San Francisco", alt: true },
      { name: "Spotify", abbr: "SP", meta: "Audio \u00B7 Stockholm", city: "Stockholm", alt: false },
    ];
    for (const grp of companyGroups) {
      if (grp.company && !base.some((b) => b.name.toLowerCase() === grp.company.toLowerCase())) {
        base.unshift({
          name: grp.company,
          abbr: grp.company.slice(0, 2).toUpperCase(),
          meta: grp.location || "Existing company",
          city: grp.location || "",
          alt: false,
        });
      }
    }
    if (!q) return base.slice(0, 3);
    return base.filter((b) => b.name.toLowerCase().includes(q)).slice(0, 3);
  }, [newRoleCompany, companyGroups]);

  const newRolePeriodLabel = useMemo(() => {
    const sTxt = formatSmartDate(newRoleStart, showMonths);
    const eTxt = newRoleCurrent ? "Present" : formatSmartDate(newRoleEnd, showMonths);
    return sTxt && eTxt ? `${sTxt} \u2013 ${eTxt}` : "Start \u2013 End";
  }, [newRoleStart, newRoleEnd, newRoleCurrent, showMonths]);

  const deleteRoleWithUndo = (role: Exp) => {
    const prev = [...exps];
    patchExps(exps.filter((e) => e.id !== role.id));
    if (selectedRoleId === role.id) {
      setSelectedRoleId(exps.find((e) => e.id !== role.id)?.id ?? null);
    }
    toast(`Removed ${role.role || "role"}`, {
      duration: 5000,
      action: { label: "Undo", onClick: () => patchExps(prev) },
    });
  };

  const duplicateRole = (role: Exp) => {
    const copy: Exp = { ...role, id: uid(), role: `${role.role || "Role"} (Copy)` };
    const idx = exps.findIndex((e) => e.id === role.id);
    const next = [...exps];
    next.splice(idx + 1, 0, copy);
    patchExps(next);
    setSelectedRoleId(copy.id);
    toast.success("Role duplicated");
  };

  const copyRoleAsText = (role: Exp) => {
    const bullets = getBullets(role);
    const txt = [
      `${role.role || "Role"} — ${role.company || "Company"} (${role.period || ""})`,
      ...bullets.map((b) => `- ${b}`),
    ].join("\n");
    navigator.clipboard?.writeText(txt);
    toast.success("Copied role as plain text");
  };

  // Toggle a bullet between printed (in role.bullets) and bank-hidden (non-destructive)
  const toggleBulletInVersion = (role: Exp, text: string, currentlyOn: boolean, idx: number) => {
    const activeBullets = getBullets(role);
    const hidden = bankHiddenByRole[role.id] || [];
    if (currentlyOn) {
      const nextActive = activeBullets.filter((_, i) => i !== idx);
      setRoleBullets(role, nextActive);
      setBankHiddenByRole({ ...bankHiddenByRole, [role.id]: [...hidden, text] });
    } else {
      const nextHidden = hidden.filter((_, i) => i !== idx);
      setBankHiddenByRole({ ...bankHiddenByRole, [role.id]: nextHidden });
      setRoleBullets(role, [...activeBullets, text]);
    }
  };

  const moveBullet = (role: Exp, idx: number, dir: -1 | 1) => {
    const list = getBullets(role);
    const target = idx + dir;
    if (target < 0 || target >= list.length) return;
    const next = [...list];
    const [m] = next.splice(idx, 1);
    next.splice(target, 0, m);
    setRoleBullets(role, next);
  };

  // Smart Dates sheet data
  const dateSheetRole = dateSheetRoleId ? exps.find((e) => e.id === dateSheetRoleId) || null : null;
  const dateSheetParsed = dateSheetRole ? splitPeriod(dateSheetRole.period, dateSheetRole.current) : null;

  const overlapInfo = useMemo(() => {
    if (!dateSheetRole || !dateSheetParsed) return null;
    const a1 = dateToMonthStamp(dateSheetParsed.start);
    const b1 = dateToMonthStamp(dateSheetParsed.end);
    if (!a1 || !b1) return null;
    if (b1 < a1) {
      return { kind: "invalid" as const, msg: "End date is before start date. Check the year or month." };
    }
    for (const other of exps) {
      if (other.id === dateSheetRole.id) continue;
      const p2 = splitPeriod(other.period, other.current);
      const a2 = dateToMonthStamp(p2.start);
      const b2 = dateToMonthStamp(p2.end);
      if (!a2 || !b2) continue;
      const overlap = Math.min(b1, b2) - Math.max(a1, a2) + 1;
      if (overlap > 1) {
        return {
          kind: "overlap" as const,
          other,
          months: overlap,
          msg: `Overlaps with ${other.company || other.role || "another role"} by ${overlap} months.`,
        };
      }
    }
    return null;
  }, [dateSheetRole, dateSheetParsed, exps]);

  const applyDateParts = (role: Exp, start: SmartDateParsed, end: SmartDateParsed, monthsFlag: boolean) => {
    const left = formatSmartDate(start, monthsFlag);
    const right = formatSmartDate(end, monthsFlag);
    const period = [left, right].filter(Boolean).join(" \u2013 ");
    updateOneExp(role.id, { period, current: end.present });
  };

  const selectedRole = selectedRoleId ? exps.find((e) => e.id === selectedRoleId) || null : null;

  // LEVEL 3: Role Detail View (g02-role + g10-role-intro + bullet bank)
  const activeDatesTarget = newRoleDatesOpen
    ? {
        mode: "new-role" as const,
        title: `Dates \u00B7 ${newRoleCompany.trim() || "New role"}`,
        start: newRoleStart,
        end: newRoleEnd,
        current: newRoleCurrent,
        onStart: (s: SmartDateParsed) => setNewRoleStart(s),
        onEnd: (e: SmartDateParsed) => setNewRoleEnd(e),
        onToggleCurrent: () => {
          const nextCur = !newRoleCurrent;
          setNewRoleCurrent(nextCur);
          setNewRoleEnd(
            nextCur
              ? { year: null, month: null, present: true }
              : { year: dateYearCursor, month: 12, present: false }
          );
        },
        onToggleMonths: () => setShowMonths((m) => !m),
        onBack: () => setNewRoleDatesOpen(false),
        onDone: () => setNewRoleDatesOpen(false),
        overlap: (() => {
          const a1 = dateToMonthStamp(newRoleStart);
          const b1 = dateToMonthStamp(newRoleCurrent ? { year: null, month: null, present: true } : newRoleEnd);
          if (a1 && b1 && b1 < a1) return { kind: "invalid" as const, msg: "End date is before start date." };
          if (!a1 || !b1) return null;
          for (const other of exps) {
            const op = splitPeriod(other.period, other.current);
            const a2 = dateToMonthStamp(op.start);
            const b2 = dateToMonthStamp(op.end);
            if (!a2 || !b2) continue;
            const ov = Math.min(b1, b2) - Math.max(a1, a2) + 1;
            if (ov > 0) {
              return {
                kind: "overlap" as const,
                other,
                msg: `Overlaps with ${other.company || other.role || "another role"} by ${ov} month${ov === 1 ? "" : "s"}. Fine if you did both.`,
              };
            }
          }
          return null;
        })(),
      }
    : dateSheetRole && dateSheetParsed
      ? {
          mode: "existing" as const,
          title: `Dates \u00B7 ${dateSheetRole.company || dateSheetRole.role || "Role"}`,
          start: dateSheetParsed.start,
          end: dateSheetParsed.end,
          current: Boolean(dateSheetRole.current),
          onStart: (s: SmartDateParsed) => applyDateParts(dateSheetRole, s, dateSheetParsed.end, showMonths),
          onEnd: (e: SmartDateParsed) => applyDateParts(dateSheetRole, dateSheetParsed.start, e, showMonths),
          onToggleCurrent: () => {
            const nextCur = !dateSheetRole.current;
            const nextEnd: SmartDateParsed = nextCur
              ? { year: null, month: null, present: true }
              : { year: dateYearCursor, month: 12, present: false };
            applyDateParts(dateSheetRole, dateSheetParsed.start, nextEnd, showMonths);
          },
          onToggleMonths: () => {
            const nextM = !showMonths;
            setShowMonths(nextM);
            applyDateParts(dateSheetRole, dateSheetParsed.start, dateSheetParsed.end, nextM);
          },
          onBack: () => setDateSheetRoleId(null),
          onDone: () => setDateSheetRoleId(null),
          overlap: overlapInfo,
        }
      : null;

  const inPanelSheets = (
    <>
      {newRoleOpen && !newRoleDatesOpen && (
        <>
          <div className="ed-sheet-dim" aria-hidden="true" onClick={() => setNewRoleOpen(false)} />
          <div
            className="ed-sheet ed-sheet-newrole"
            role="dialog"
            aria-label="New role"
            data-testid="new-role-sheet"
            onKeyDown={(e) => {
              if (e.key === "Escape") setNewRoleOpen(false);
              if (e.key === "Enter" && (newRoleCompany.trim() || newRoleTitle.trim())) {
                e.preventDefault();
                commitNewRole();
              }
            }}
          >
            <div className="ed-sheet-grab" aria-hidden="true" />
            <div className="ed-sheet-hd">
              <button type="button" data-testid="new-role-cancel" onClick={() => setNewRoleOpen(false)} className="ed-sheet-cancel">
                Cancel
              </button>
              <b>New role</b>
              <button
                type="button"
                data-testid="new-role-add"
                disabled={!newRoleCompany.trim() && !newRoleTitle.trim()}
                onClick={commitNewRole}
                className="ed-sheet-save"
              >
                Add
              </button>
            </div>

            <div className="ed-ios-g">
              <div className="ed-ios-fld">
                <span className="ed-ios-fld-lb">Company</span>
                <input
                  type="text"
                  autoFocus
                  data-testid="new-role-company-input"
                  value={newRoleCompany}
                  onChange={(e) => setNewRoleCompany(e.target.value)}
                  placeholder="e.g. N26, Klarna"
                  className="ed-ios-fld-in"
                />
              </div>
              <div className="ed-ios-fld">
                <span className="ed-ios-fld-lb">Job title</span>
                <input
                  type="text"
                  data-testid="new-role-title-input"
                  value={newRoleTitle}
                  onChange={(e) => setNewRoleTitle(e.target.value)}
                  placeholder="e.g. Product Designer"
                  className="ed-ios-fld-in"
                />
              </div>
              <button
                type="button"
                data-testid="new-role-dates-btn"
                onClick={() => {
                  setDateFieldFocus("start");
                  setDateYearCursor(newRoleStart.year || new Date().getFullYear());
                  setNewRoleDatesOpen(true);
                }}
                className="ed-ios-c justify-between"
              >
                <span className="ed-ios-fld-lb">Dates</span>
                <span className="flex-1 text-left text-[13.5px] text-[var(--app-ink-2)]">{newRolePeriodLabel}</span>
                <ChevronRight strokeWidth={2} className="ed-ios-chev" />
              </button>
            </div>

            <div className="ed-sheet-sug" data-testid="new-role-suggestions">
              {companySuggestions.map((sug) => (
                <button
                  key={sug.name}
                  type="button"
                  onClick={() => {
                    setNewRoleCompany(sug.name);
                    if (!newRoleLocation && sug.city) setNewRoleLocation(sug.city);
                  }}
                  className="ed-sheet-sug-row"
                >
                  <span className={`ed-sheet-lg ${sug.alt ? "ed-sheet-lg-alt" : ""}`}>{sug.abbr}</span>
                  <div className="ed-ios-v">
                    <b>{sug.name}</b>
                    <span>{sug.meta}</span>
                  </div>
                </button>
              ))}
              {newRoleCompany.trim().length > 0 && (
                <button type="button" onClick={() => setNewRoleCompany(newRoleCompany.trim())} className="ed-sheet-sug-row">
                  <span className="ed-sheet-lg ed-sheet-lg-muted">+</span>
                  <div className="ed-ios-v">
                    <b>Use &ldquo;{newRoleCompany.trim()}&rdquo;</b>
                    <span>Not in the list {"\u00B7"} add as typed</span>
                  </div>
                </button>
              )}
            </div>

            <p className="ed-ios-gf">
              Only three things to start. Location, type and lines come after, when you need them.
            </p>
            <div className="ed-sheet-kbd-row">
              <span className="ed-sheet-kbd">Tab</span>
              <span>next field</span>
              <span className="ed-sheet-kbd ml-2">{"\u21B5"}</span>
              <span>add</span>
            </div>
          </div>
        </>
      )}

      {activeDatesTarget && (
        <>
          <div className="ed-sheet-dim" aria-hidden="true" onClick={activeDatesTarget.onDone} />
          <div
            className="ed-sheet"
            role="dialog"
            aria-label={activeDatesTarget.title}
            data-testid="dates-sheet"
            onKeyDown={(e) => {
              if (e.key === "Escape") activeDatesTarget.onDone();
            }}
          >
            <div className="ed-sheet-grab" aria-hidden="true" />
            <div className="ed-sheet-hd">
              <button type="button" data-testid="dates-sheet-back" onClick={activeDatesTarget.onBack} className="ed-sheet-cancel">
                Back
              </button>
              <b>{activeDatesTarget.title}</b>
              <button type="button" data-testid="dates-sheet-done" onClick={activeDatesTarget.onDone} className="ed-sheet-save">
                Done
              </button>
            </div>

            <div className="space-y-2.5">
              <div className="ed-ios-g">
                <div className="ed-ios-fld">
                  <span className="ed-ios-fld-lb">Start</span>
                  <input
                    type="text"
                    value={formatSmartDate(activeDatesTarget.start, showMonths)}
                    onFocus={() => setDateFieldFocus("start")}
                    onChange={(e) => {
                      const nextStart = parseSmartDateInput(e.target.value);
                      if (nextStart.year) setDateYearCursor(nextStart.year);
                      activeDatesTarget.onStart(nextStart);
                    }}
                    placeholder="Jan 2026"
                    className="ed-ios-fld-in"
                  />
                </div>
                <div className="ed-ios-fld">
                  <span className="ed-ios-fld-lb">End</span>
                  <input
                    type="text"
                    value={activeDatesTarget.current ? "Present" : formatSmartDate(activeDatesTarget.end, showMonths)}
                    onFocus={() => setDateFieldFocus("end")}
                    onChange={(e) => {
                      const nextEnd = parseSmartDateInput(e.target.value);
                      if (nextEnd.year) setDateYearCursor(nextEnd.year);
                      activeDatesTarget.onEnd(nextEnd);
                    }}
                    placeholder="Present"
                    className="ed-ios-fld-in"
                  />
                </div>
              </div>

              <div className="ed-mpk">
                <div className="ed-mpk-h">
                  <button
                    type="button"
                    aria-label="Previous year"
                    onClick={() => setDateYearCursor((y) => Math.max(1970, y - 1))}
                    className="ed-ib"
                  >
                    <ChevronLeft strokeWidth={2} className="h-4 w-4" />
                  </button>
                  <select
                    data-testid="date-year-select"
                    aria-label="Select year"
                    value={dateYearCursor}
                    onChange={(e) => setDateYearCursor(Number(e.target.value))}
                    className="app-tnum rounded-md border border-[#dad5cb] bg-white px-2 py-0.5 text-[13px] font-semibold text-[#1d2a22] cursor-pointer"
                  >
                    {getReverseChronologicalYears().map((yr) => (
                      <option key={yr} value={yr}>
                        {yr}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label="Next year"
                    onClick={() => setDateYearCursor((y) => Math.min(new Date().getFullYear(), y + 1))}
                    className="ed-ib"
                  >
                    <ChevronRight strokeWidth={2} className="h-4 w-4" />
                  </button>
                </div>
                <div className="ed-mpk-grid">
                  {MONTHS.map((m, idx) => {
                    const target = dateFieldFocus === "start" ? activeDatesTarget.start : activeDatesTarget.end;
                    const active = target.year === dateYearCursor && target.month === idx + 1;
                    return (
                      <button
                        key={m}
                        type="button"
                        data-active={active ? "true" : "false"}
                        onClick={() => {
                          const picked: SmartDateParsed = { year: dateYearCursor, month: idx + 1, present: false };
                          if (dateFieldFocus === "start") {
                            activeDatesTarget.onStart(picked);
                            setDateFieldFocus("end");
                          } else {
                            if (activeDatesTarget.mode === "new-role") setNewRoleCurrent(false);
                            activeDatesTarget.onEnd(picked);
                          }
                        }}
                        className="ed-mpk-btn"
                      >
                        {m}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="ed-ios-g">
                <button
                  type="button"
                  role="switch"
                  aria-checked={activeDatesTarget.current}
                  onClick={activeDatesTarget.onToggleCurrent}
                  className="ed-ios-c justify-between"
                >
                  <div className="ed-ios-v">
                    <b>I still work here</b>
                  </div>
                  <i className="ed-switch" data-on={activeDatesTarget.current ? "true" : "false"} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={showMonths}
                  onClick={activeDatesTarget.onToggleMonths}
                  className="ed-ios-c justify-between"
                >
                  <div className="ed-ios-v">
                    <b>Show months</b>
                    <span>Off shows years only, e.g. 2026 {"\u2013"} Present</span>
                  </div>
                  <i className="ed-switch" data-on={showMonths ? "true" : "false"} aria-hidden="true" />
                </button>
              </div>

              {activeDatesTarget.overlap && (
                <div className="ed-info-banner">
                  {activeDatesTarget.overlap.kind === "invalid" ? (
                    <AlertTriangle strokeWidth={1.7} className="mt-0.5 h-4 w-4 shrink-0 text-[var(--app-stop)]" />
                  ) : (
                    <Calendar strokeWidth={1.7} className="mt-0.5 h-4 w-4 shrink-0 text-[var(--app-need)]" />
                  )}
                  <div className="text-[12.5px] leading-relaxed text-[var(--app-ink-2)]">
                    <b className="text-[var(--app-ink)]">{activeDatesTarget.overlap.msg}</b>{" "}
                    {activeDatesTarget.overlap.kind === "overlap" && activeDatesTarget.start.year && (
                      <button
                        type="button"
                        onClick={() => {
                          const ov = activeDatesTarget.overlap;
                          if (!ov || ov.kind !== "overlap") return;
                          const prevMonth = (activeDatesTarget.start.month || 1) - 1;
                          const endY = prevMonth <= 0 ? activeDatesTarget.start.year! - 1 : activeDatesTarget.start.year!;
                          const endM = prevMonth <= 0 ? 12 : prevMonth;
                          const otherParsed = splitPeriod(ov.other.period, ov.other.current);
                          applyDateParts(
                            ov.other,
                            otherParsed.start,
                            { year: endY, month: endM, present: false },
                            showMonths
                          );
                          toast.success(`Ended ${ov.other.company || "previous role"} in ${MONTHS[endM - 1]} ${endY}`);
                        }}
                        className="font-semibold text-[var(--app-forest)] underline"
                      >
                        End {activeDatesTarget.overlap.other.company || "previous role"} in{" "}
                        {MONTHS[(((activeDatesTarget.start.month || 1) - 2 + 12) % 12)]}{" "}
                        {(activeDatesTarget.start.month || 1) <= 1 ? (activeDatesTarget.start.year || 2026) - 1 : activeDatesTarget.start.year}
                      </button>
                    )}
                  </div>
                </div>
              )}

              <p className="ed-ios-gf">
                Type &ldquo;jan 26&rdquo;, &ldquo;01/2026&rdquo; or &ldquo;2026&rdquo;, or pick a month.
              </p>
            </div>
          </div>
        </>
      )}
    </>
  );
  if (selectedRole) {
    const roleIdx = exps.findIndex((e) => e.id === selectedRole.id);
    const activeBullets = getBullets(selectedRole);
    const hiddenBullets = bankHiddenByRole[selectedRole.id] || [];
    const totalBank = activeBullets.length + hiddenBullets.length;
    const roleType = roleTypeById[selectedRole.id] || "Full-time";
    const introMode =
      introModeById[selectedRole.id] ||
      (selectedRole.showOverview ? "intro-lines" : "lines-only");
    const duration = computeRoleDuration(selectedRole.period, selectedRole.current);
    const hasNoMetricBullet = activeBullets.findIndex((b) => b.trim().length > 12 && !/\d+%|\$\d+|\d+/.test(b));

    return (
      <div className="ed-sec-stack">
        {/* Level 3 inline actions bar */}
        <div className="flex items-center justify-end gap-2 pb-1">
          <div className="relative">
            <button
              type="button"
              onClick={() => setRoleMenuId(roleMenuId === selectedRole.id ? null : selectedRole.id)}
              aria-label="Role actions"
              className="ed-ios-more-btn"
            >
              <MoreHorizontal strokeWidth={1.7} className="h-4 w-4" />
            </button>
            {roleMenuId === selectedRole.id && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setRoleMenuId(null)} />
                <div role="menu" className="ed-glass-menu ed-row-menu">
                  <button
                    type="button"
                    role="menuitem"
                    className="ed-menu-item"
                    onClick={() => {
                      setRoleMenuId(null);
                      duplicateRole(selectedRole);
                    }}
                  >
                    <Copy strokeWidth={1.7} className="h-3.5 w-3.5" />
                    <span>Duplicate</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="ed-menu-item"
                    onClick={() => {
                      setRoleMenuId(null);
                      addRole(selectedRole.company, selectedRole.location || "");
                    }}
                  >
                    <TrendingUp strokeWidth={1.7} className="h-3.5 w-3.5" />
                    <span>Add a promotion here</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="ed-menu-item"
                    onClick={() => {
                      setRoleMenuId(null);
                      const target = window.prompt("Move role to which company?", selectedRole.company);
                      if (target && target.trim()) {
                        updateOneExp(selectedRole.id, { company: target.trim() });
                        toast.success(`Moved to ${target.trim()}`);
                      }
                    }}
                  >
                    <ArrowRightLeft strokeWidth={1.7} className="h-3.5 w-3.5" />
                    <span>Move to another company</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className="ed-menu-item"
                    onClick={() => {
                      setRoleMenuId(null);
                      copyRoleAsText(selectedRole);
                    }}
                  >
                    <Clipboard strokeWidth={1.7} className="h-3.5 w-3.5" />
                    <span>Copy as text</span>
                  </button>
                  <div className="ed-menu-sep" role="separator" />
                  <button
                    type="button"
                    role="menuitem"
                    className="ed-menu-item ed-menu-danger"
                    onClick={() => {
                      setRoleMenuId(null);
                      deleteRoleWithUndo(selectedRole);
                    }}
                  >
                    <Trash2 strokeWidth={1.7} className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Role Profile Head (g02-role) */}
        <div className="ed-ios-prof pt-0">
          <div className="ed-ios-co-av">{initialsFrom(selectedRole.company || "CO")}</div>
          <div className="ed-ios-prof-nm">{selectedRole.role || "Role title"}</div>
          <div className="ed-ios-prof-sb">
            {[selectedRole.company || "Company", duration].filter(Boolean).join(" \u00B7 ")}
          </div>
        </div>

        {/* Role Metadata Fields */}
        <div className="ed-ios-g">
          <div className="ed-ios-fld">
            <span className="ed-ios-fld-lb">Role</span>
            <input
              type="text"
              value={selectedRole.role || ""}
              onChange={(e) => updateOneExp(selectedRole.id, { role: e.target.value })}
              placeholder="e.g. Senior Product Designer"
              className="ed-ios-fld-in"
            />
          </div>
          <div className="ed-ios-fld">
            <span className="ed-ios-fld-lb">Company</span>
            <input
              type="text"
              value={selectedRole.company || ""}
              onChange={(e) => updateOneExp(selectedRole.id, { company: e.target.value })}
              placeholder="e.g. Company Name"
              className="ed-ios-fld-in"
            />
          </div>
          <div className="ed-ios-fld">
            <span className="ed-ios-fld-lb">Location</span>
            <input
              type="text"
              value={selectedRole.location || ""}
              onChange={(e) => updateOneExp(selectedRole.id, { location: e.target.value })}
              placeholder="Stockholm \u00B7 Hybrid"
              className="ed-ios-fld-in"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              const parsed = splitPeriod(selectedRole.period, selectedRole.current);
              setDateYearCursor(parsed.start.year || new Date().getFullYear());
              setDateFieldFocus("start");
              setDateSheetRoleId(selectedRole.id);
            }}
            className="ed-ios-c"
          >
            <div className="ed-ios-v">
              <b>{selectedRole.period || "Set dates"}</b>
              <span>dates {"\u00B7"} tap for smart picker</span>
            </div>
            <ChevronRight strokeWidth={2} className="ed-ios-chev" />
          </button>
          <div className="ed-ios-fld">
            <span className="ed-ios-fld-lb">Type</span>
            <select
              aria-label="Employment type"
              value={roleType}
              onChange={(e) => setRoleTypeById({ ...roleTypeById, [selectedRole.id]: e.target.value })}
              className="ed-ios-fld-in bg-transparent"
            >
              <option value="Full-time">Full-time</option>
              <option value="Part-time">Part-time</option>
              <option value="Contract">Contract</option>
              <option value="Internship">Internship</option>
              <option value="Freelance">Freelance</option>
            </select>
          </div>
        </div>

        {/* Role Intro / Show As (g10-role-intro) */}
        <div className="ed-ios-gh">
          <span>ABOUT THIS ROLE</span>
          <span className="ed-ios-gh-r">optional</span>
        </div>
        <div className="ed-ios-seg" role="tablist" aria-label="Role display style">
          {(
            [
              { id: "intro-lines", label: "Intro + lines" },
              { id: "lines-only", label: "Lines only" },
              { id: "paragraph", label: "Paragraph" },
            ] as const
          ).map((mode) => (
            <button
              key={mode.id}
              type="button"
              role="tab"
              aria-selected={introMode === mode.id}
              data-active={introMode === mode.id ? "true" : "false"}
              onClick={() => {
                setIntroModeById({ ...introModeById, [selectedRole.id]: mode.id });
                updateOneExp(selectedRole.id, { showOverview: mode.id !== "lines-only" });
              }}
              className="ed-ios-seg-btn"
            >
              {mode.label}
            </button>
          ))}
        </div>

        {introMode !== "lines-only" && (
          <div className="ed-ios-note mt-2">
            <textarea
              rows={2}
              maxLength={240}
              value={selectedRole.overview || ""}
              onChange={(e) =>
                updateOneExp(selectedRole.id, { overview: e.target.value, showOverview: true })
              }
              placeholder="Summarize the role, team scale, or promotion context\u2026"
              className="ed-ios-textarea"
            />
            <div className="mt-1 flex items-center justify-between text-[11.5px] text-[var(--app-ink-3)]">
              <span>1 sentence {"\u00B7"} scope, team, product</span>
              <span className="app-tnum">{(selectedRole.overview || "").length} / 240</span>
            </div>
          </div>
        )}

        {/* Bullet Bank (03 + g02) */}
        <div className="ed-ios-gh">
          <span>WHAT YOU DID</span>
          <span className="ed-ios-gh-r app-tnum">
            {activeBullets.length} of {Math.max(1, totalBank)} on this version
          </span>
        </div>

        <div className="ed-ios-g">
          {activeBullets.map((bText, bIdx) => {
            const bKey = `${selectedRole.id}:${bIdx}`;
            const isAct = activeBulletKey === bKey;
            const estLines = Math.max(1, Math.ceil(bText.length / 72));
            const hasBlank = /\[_{2,}[^\]]*\]/.test(bText);

            return (
              <div key={bKey} className={`ed-bul-row ${isAct ? "ed-bul-act" : ""}`}>
                <button
                  type="button"
                  onClick={() => toggleBulletInVersion(selectedRole, bText, true, bIdx)}
                  aria-label="Hide bullet from this version"
                  title="Ticked lines print on this version"
                  className="ed-ios-rc-on mt-0.5"
                >
                  <Check strokeWidth={2.8} className="h-3 w-3" />
                </button>

                <div className="min-w-0 flex-1">
                  <textarea
                    rows={Math.min(3, Math.max(1, estLines))}
                    value={bText}
                    onFocus={() => setActiveBulletKey(bKey)}
                    onChange={(e) => {
                      const next = [...activeBullets];
                      next[bIdx] = e.target.value;
                      setRoleBullets(selectedRole, next);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        const next = [...activeBullets];
                        next.splice(bIdx + 1, 0, "");
                        setRoleBullets(selectedRole, next);
                        setActiveBulletKey(`${selectedRole.id}:${bIdx + 1}`);
                      } else if (e.altKey && e.key === "ArrowUp") {
                        e.preventDefault();
                        moveBullet(selectedRole, bIdx, -1);
                      } else if (e.altKey && e.key === "ArrowDown") {
                        e.preventDefault();
                        moveBullet(selectedRole, bIdx, 1);
                      }
                    }}
                    placeholder="Action + scope + measurable result\u2026"
                    className="ed-bul-ta"
                  />

                  {sageSourcesByKey[bKey] && (
                    <div className="ed-src-chip mt-1">
                      <Sparkles strokeWidth={1.7} className="h-3 w-3" />
                      <span>{sageSourcesByKey[bKey]}</span>
                    </div>
                  )}

                  {hasBlank && (
                    <div className="ed-blank-helper mt-1.5">
                      <span className="ed-blank-pill">
                        {bText.match(SAGE_BLANK_PATTERN)?.[0] || "[__%]"}
                      </span>
                      <input
                        type="text"
                        value={blankFillDrafts[bKey] || ""}
                        onChange={(e) =>
                          setBlankFillDrafts({ ...blankFillDrafts, [bKey]: e.target.value })
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && (blankFillDrafts[bKey] || "").trim()) {
                            e.preventDefault();
                            const filled = bText.replace(
                              SAGE_BLANK_PATTERN,
                              (blankFillDrafts[bKey] || "").trim()
                            );
                            const next = [...activeBullets];
                            next[bIdx] = filled;
                            setRoleBullets(selectedRole, next, true);
                            setBlankFillDrafts({ ...blankFillDrafts, [bKey]: "" });
                            toast.success("Blank filled");
                          }
                        }}
                        placeholder="Type real number (e.g. 18%)"
                        aria-label="Fill blank value"
                        className="ed-blank-in"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const val = (blankFillDrafts[bKey] || "").trim();
                          if (!val) return;
                          const filled = bText.replace(SAGE_BLANK_PATTERN, val);
                          const next = [...activeBullets];
                          next[bIdx] = filled;
                          setRoleBullets(selectedRole, next, true);
                          setBlankFillDrafts({ ...blankFillDrafts, [bKey]: "" });
                          toast.success("Blank filled");
                        }}
                        className="ed-blank-apply"
                      >
                        Fill
                      </button>
                      <span className="w-full text-[11px] text-[var(--ed-blank-ink)]">
                        Fill the number, or remove it. Sage never guesses.
                      </span>
                    </div>
                  )}

                  {isAct && (
                    <div className="ed-bul-tools">
                      <span className="ed-bul-len">
                        {estLines <= 2 ? `${estLines} ${estLines === 1 ? "line" : "lines"} \u00B7 good` : `${estLines} lines \u00B7 aim for 1\u20132`}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const tightened = bText
                            .replace(/\b(responsible for|helped with|worked on|assisted with)\b/gi, "Led")
                            .trim();
                          const nextVal = /\d/.test(tightened)
                            ? tightened
                            : `${tightened.replace(/\.$/, "")}, improving outcomes by [__%].`;
                          setSageBulletDraft({
                            roleId: selectedRole.id,
                            bulletIdx: bIdx,
                            text: nextVal,
                            source: "from your line, nothing invented",
                          });
                        }}
                        className="ed-bul-tb ed-bul-tb-sage"
                      >
                        <Wand2 strokeWidth={1.7} className="h-3 w-3" /> Improve
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const words = bText.trim().split(/\s+/);
                          if (words.length > 14) {
                            const shortened = words.slice(0, 14).join(" ").replace(/[,;:]$/, "") + ".";
                            setSageBulletDraft({
                              roleId: selectedRole.id,
                              bulletIdx: bIdx,
                              text: shortened,
                              source: "shortened from your line",
                            });
                          } else {
                            toast.info("Already concise (under 15 words)");
                          }
                        }}
                        className="ed-bul-tb"
                      >
                        <Scissors strokeWidth={1.7} className="h-3 w-3" /> Shorten
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const next = [...activeBullets];
                          next.splice(bIdx + 1, 0, bText);
                          setRoleBullets(selectedRole, next);
                        }}
                        className="ed-bul-tb"
                      >
                        Duplicate
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleBulletInVersion(selectedRole, bText, true, bIdx)}
                        className="ed-bul-tb"
                      >
                        Hide
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {/* Hidden bullets kept safely in the Bullet Bank */}
          {hiddenBullets.map((hText, hIdx) => (
            <div key={`hid-${hIdx}`} className="ed-bul-row ed-bul-off">
              <button
                type="button"
                onClick={() => toggleBulletInVersion(selectedRole, hText, false, hIdx)}
                aria-label="Include bullet on this version"
                className="ed-ios-rc-off mt-0.5"
              />
              <div className="min-w-0 flex-1 text-[13.5px] leading-snug text-[var(--app-ink-3)]">
                {hText}
                <span className="ml-1.5 text-[11px]">{"\u00B7"} not on this version</span>
              </div>
            </div>
          ))}

          {/* Add line + Browse pre-written achievement bullets */}
          <button
            type="button"
            onClick={() => {
              const next = [...activeBullets, ""];
              setRoleBullets(selectedRole, next);
              setActiveBulletKey(`${selectedRole.id}:${next.length - 1}`);
            }}
            className="ed-ios-c ed-ios-add-row"
          >
            <span className="ed-ios-pc">
              <Plus strokeWidth={2.5} className="h-3 w-3" />
            </span>
            <span className="flex-1 font-medium">Add line</span>
            <span className="ed-kbd">Enter</span>
          </button>

          <button
            type="button"
            onClick={() => setPhraseRoleIdx(roleIdx >= 0 ? roleIdx : 0)}
            className="ed-ios-c ed-ios-add-row"
          >
            <BookOpen strokeWidth={1.7} className="h-4 w-4 text-[var(--app-forest)]" />
            <span className="font-medium">Browse achievement examples</span>
          </button>
        </div>

        {/* Grounded Sage rewrite card (Use it · Edit · Keep mine) */}
        {sageBulletDraft && sageBulletDraft.roleId === selectedRole.id && (
          <div className="ed-prop-card">
            <div className="ed-tg-who">
              <Sparkles strokeWidth={1.7} className="h-3 w-3" />
              <span>Sage suggestion</span>
            </div>
            <p className="mt-1.5 text-[13.5px] leading-relaxed text-[var(--app-ink)]">
              {sageBulletDraft.text}
            </p>
            <div className="mt-1 text-[11.5px] text-[var(--app-ink-3)]">{sageBulletDraft.source}</div>
            <div className="ed-prop-acts">
              <button
                type="button"
                onClick={() => {
                  const prev = [...activeBullets];
                  const next = [...activeBullets];
                  next[sageBulletDraft.bulletIdx] = sageBulletDraft.text;
                  const targetKey = `${selectedRole.id}:${sageBulletDraft.bulletIdx}`;
                  setRoleBullets(selectedRole, next, true);
                  setSageSourcesByKey({ ...sageSourcesByKey, [targetKey]: sageBulletDraft.source });
                  setSageBulletDraft(null);
                  toast("Line updated", {
                    action: { label: "Undo", onClick: () => setRoleBullets(selectedRole, prev) },
                  });
                }}
                className="ed-prop-btn ed-prop-btn-pri"
              >
                Use it
              </button>
              <button
                type="button"
                onClick={() => {
                  const next = [...activeBullets];
                  next[sageBulletDraft.bulletIdx] = sageBulletDraft.text;
                  setRoleBullets(selectedRole, next);
                  setActiveBulletKey(`${selectedRole.id}:${sageBulletDraft.bulletIdx}`);
                  setSageBulletDraft(null);
                }}
                className="ed-prop-btn"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => setSageBulletDraft(null)}
                className="ed-prop-btn"
              >
                Keep mine
              </button>
            </div>
          </div>
        )}

        {/* Sage Ask-First Prompt when a bullet lacks a result (g01 / Task 4 preview) */}
        {hasNoMetricBullet >= 0 && !sageBulletDraft && (
          <div className="ed-tg">
            <div className="ed-tg-bub">
              <div className="ed-tg-who">
                <Sparkles strokeWidth={1.7} className="h-3 w-3" />
                <span>Sage</span>
              </div>
              <div>
                Your {selectedRole.company || "role"} line has no result yet. What changed because of your work?
              </div>
              <div className="ed-tg-tm">only asks, never invents</div>
            </div>
            <div className="ed-tg-kbd">
              {[
                { label: "Faster delivery", suffix: "reducing cycle time by [__%]" },
                { label: "Higher adoption", suffix: "lifting adoption by [__%]" },
              ].map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => {
                    const base = activeBullets[hasNoMetricBullet].replace(/\.$/, "");
                    setSageBulletDraft({
                      roleId: selectedRole.id,
                      bulletIdx: hasNoMetricBullet,
                      text: `${base}, ${opt.suffix}.`,
                      source: `from your answer: "${opt.label}"`,
                    });
                  }}
                  className="ed-tg-key"
                >
                  {opt.label}
                </button>
              ))}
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
                  const note = typeOwnNote.trim();
                  if (!note) return;
                  const base = activeBullets[hasNoMetricBullet].replace(/\.$/, "");
                  const hasRealNum = /\d/.test(note);
                  const drafted = hasRealNum
                    ? `${base}, ${note.replace(/\.$/, "")}.`
                    : `${base}, leading to ${note.replace(/\.$/, "")} by [__%].`;
                  setSageBulletDraft({
                    roleId: selectedRole.id,
                    bulletIdx: hasNoMetricBullet,
                    text: drafted,
                    source: `from your note about "${note.slice(0, 42)}"`,
                  });
                  setTypeOwnNote("");
                  setTypeOwnOpen(false);
                }}
                className="ed-type-own-form"
              >
                <input
                  type="text"
                  autoFocus
                  value={typeOwnNote}
                  onChange={(e) => setTypeOwnNote(e.target.value)}
                  placeholder="e.g. cut checkout tickets by 18%, or fewer support calls"
                  className="ed-ios-fld-in text-[13px]"
                />
                <button type="submit" className="ed-ios-go h-7 px-3 text-[12px]">
                  Draft
                </button>
              </form>
            )}
          </div>
        )}

        {inPanelSheets}

        {/* Preserved Pre-Written Experience Bullets Modal */}
        <ResponsiveModal
          open={phraseRoleIdx !== null}
          onOpenChange={(v) => !v && setPhraseRoleIdx(null)}
          title="Pre-Written Achievement Bullets"
          description="Click any recruiter-approved bullet to add it to this role."
        >
          <div className="max-h-[340px] space-y-2 overflow-y-auto pr-1">
            {(PREWRITTEN_PHRASES.experience || []).map((item, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  const next = [...activeBullets, item.text];
                  setRoleBullets(selectedRole, next);
                  setPhraseRoleIdx(null);
                  toast.success("Bullet added");
                }}
                className="block w-full rounded-[12px] bg-[var(--ed-panel-bg)] p-3 text-left transition-colors hover:bg-[var(--app-active)]"
              >
                <div className="mb-1 text-[11px] font-semibold text-[var(--app-forest)]">{item.role}</div>
                <p className="text-xs leading-relaxed text-[var(--app-ink)]">{item.text}</p>
              </button>
            ))}
          </div>
        </ResponsiveModal>
      </div>
    );
  }

  // LEVEL 2: Company -> Roles List (03 + g01-list)
  return (
    <div className="ed-sec-stack">
      {companyGroups.map((grp) => (
        <div key={grp.company}>
          <div className="ed-ios-gh">
            <span className="ed-ios-co-sm">{initialsFrom(grp.company)}</span>
            <span className="truncate">
              {grp.company.toUpperCase()}
              {grp.location ? ` \u00B7 ${grp.location.toUpperCase()}` : ""}
            </span>
          </div>

          <div className="ed-ios-g">
            {grp.roles.map((role) => {
              const bullets = getBullets(role);
              const needsResult = bullets.some((b) => b.trim().length > 10 && !/\d+%|\$\d+|\d+/.test(b));
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => setSelectedRoleId(role.id)}
                  className="ed-ios-c"
                >
                  <div className="ed-ios-v">
                    <b>{role.role || "Untitled Role"}</b>
                    <span>{role.period || "Set dates"}</span>
                  </div>
                  {needsResult ? (
                    <span className="ed-ios-tr-warn">1 to answer</span>
                  ) : (
                    <span className="ed-ios-tr">Ready</span>
                  )}
                  <ChevronRight strokeWidth={2} className="ed-ios-chev" />
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => addRole(grp.company, grp.location)}
              className="ed-ios-c ed-ios-add-row"
            >
              <span className="ed-ios-pc">
                <Plus strokeWidth={2.5} className="h-3 w-3" />
              </span>
              <span className="font-medium">Add another role at {grp.company}</span>
            </button>
          </div>
        </div>
      ))}

      <div className="ed-ios-g mt-3">
        <button
          type="button"
          data-testid="exp-add-company-btn"
          onClick={() => addRole()}
          className="ed-ios-c ed-ios-add-row"
        >
          <span className="ed-ios-pc">
            <Plus strokeWidth={2.5} className="h-3 w-3" />
          </span>
          <span className="flex-1 font-medium">Add company</span>
          <span className="ed-kbd">{"\u2318\u21E7N"}</span>
        </button>
        <button type="button" onClick={onOpenImport} className="ed-ios-c ed-ios-add-row">
          <span className="ed-ios-pc ed-ios-pc-hea">
            <Sparkles strokeWidth={2.2} className="h-3 w-3" />
          </span>
          <span className="font-medium">Import from LinkedIn PDF</span>
        </button>
      </div>

      <p className="ed-ios-gf">
        Newest first. Open any role to toggle which bullets print on this version.
      </p>
      {inPanelSheets}
    </div>
  );
}

// ============================================================================
// 4. EDUCATION SECTION EDITOR (g13-education)
// ============================================================================
export function EducationSectionEditor({ doc }: { doc: Doc }) {
  const { updateDoc } = useStore();
  const c = doc.content;
  const list = c.education || [];
  const [selectedId, setSelectedId] = useState<string | null>(list[0]?.id ?? null);
  const [showGrade, setShowGrade] = useState(true);
  const [gradeDraft, setGradeDraft] = useState("");
  const [extraFieldOpen, setExtraFieldOpen] = useState<Record<string, boolean>>({});

  const patchEdu = (next: Edu[]) => {
    updateDoc(doc.id, { content: { ...c, education: next } });
  };

  const addEdu = () => {
    const created: Edu = {
      id: uid(),
      degree: "Bachelor of Science",
      field: "",
      school: "",
      location: "",
      period: "2020 \u2013 2024",
      current: false,
      description: "",
    };
    patchEdu([...list, created]);
    setSelectedId(created.id);
  };

  const activeEdu = list.find((e) => e.id === selectedId) || list[0] || null;

  const updateActive = (patch: Partial<Edu>) => {
    if (!activeEdu) return;
    patchEdu(list.map((e) => (e.id === activeEdu.id ? { ...e, ...patch } : e)));
  };

  const appendNoteLine = (prefix: string, val: string) => {
    if (!activeEdu) return;
    const lines = (activeEdu.description || "").split("\n").filter((l) => l.trim() && !l.startsWith(prefix));
    if (val.trim()) lines.push(`${prefix} ${val.trim()}`);
    updateActive({ description: lines.join("\n") });
  };

  const readNoteLine = (prefix: string): string => {
    const found = (activeEdu?.description || "").split("\n").find((l) => l.startsWith(prefix));
    return found ? found.slice(prefix.length).trim() : "";
  };

  if (!activeEdu) {
    return (
      <div className="ed-ios-emp-wrap">
        <div className="ed-ios-emp">
          <div className="ed-ios-emp-ill">
            <GraduationCap strokeWidth={1.7} className="h-8 w-8" />
          </div>
          <b>Add your education</b>
          <span>Include your highest degree, school, and graduation year.</span>
        </div>
        <button type="button" onClick={addEdu} className="ed-ios-big-btn">
          <Plus strokeWidth={2} className="h-4 w-4" />
          <span>Add education</span>
        </button>
      </div>
    );
  }

  return (
    <div className="ed-sec-stack">
      {list.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {list.map((ed) => (
            <button
              key={ed.id}
              type="button"
              onClick={() => setSelectedId(ed.id)}
              className={`ed-chip-btn ${ed.id === activeEdu.id ? "ed-chip-on" : ""}`}
            >
              {ed.degree || ed.school || "Education"}
            </button>
          ))}
        </div>
      )}

      {/* Profile Header (g13-education) */}
      <div className="ed-ios-prof pt-0">
        <div className="ed-ios-edu-av">
          <BookOpen strokeWidth={1.7} className="h-6 w-6" />
        </div>
        <div className="ed-ios-prof-nm">
          {[activeEdu.degree, activeEdu.field].filter(Boolean).join(" ") || "Degree"}
        </div>
        <div className="ed-ios-prof-sb">
          {[activeEdu.school || "School", activeEdu.period].filter(Boolean).join(" \u00B7 ")}
        </div>
      </div>

      {/* Core Fields */}
      <div className="ed-ios-g">
        <div className="ed-ios-fld">
          <span className="ed-ios-fld-lb">Degree</span>
          <input
            type="text"
            value={activeEdu.degree || ""}
            onChange={(e) => updateActive({ degree: e.target.value })}
            placeholder="Bachelor of Arts"
            className="ed-ios-fld-in"
          />
        </div>
        <div className="ed-ios-fld">
          <span className="ed-ios-fld-lb">Field</span>
          <input
            type="text"
            value={activeEdu.field || ""}
            onChange={(e) => updateActive({ field: e.target.value })}
            placeholder="Interaction Design"
            className="ed-ios-fld-in"
          />
        </div>
        <div className="ed-ios-fld">
          <span className="ed-ios-fld-lb">School</span>
          <input
            type="text"
            value={activeEdu.school || ""}
            onChange={(e) => updateActive({ school: e.target.value })}
            placeholder="HTW Berlin"
            className="ed-ios-fld-in"
          />
        </div>
        <div className="ed-ios-fld">
          <span className="ed-ios-fld-lb">Dates</span>
          <input
            type="text"
            value={activeEdu.period || ""}
            onChange={(e) => updateActive({ period: e.target.value })}
            placeholder="Oct 2016 \u2013 Jul 2020"
            className="ed-ios-fld-in"
          />
        </div>
      </div>

      {/* Still Studying Switch */}
      <div className="ed-ios-g">
        <button
          type="button"
          role="switch"
          aria-checked={Boolean(activeEdu.current)}
          onClick={() => {
            const nextCur = !activeEdu.current;
            updateActive({
              current: nextCur,
              period: nextCur ? "Expected Jun 2027" : activeEdu.period.replace(/^Expected\s+/i, ""),
            });
          }}
          className="ed-ios-c justify-between"
        >
          <div className="ed-ios-v">
            <b>Still studying</b>
            <span>Shows &ldquo;Expected Jun 2027&rdquo;</span>
          </div>
          <i className="ed-switch" data-on={activeEdu.current ? "true" : "false"} aria-hidden="true" />
        </button>
      </div>

      {/* Optional Fields (Grade with Show switch, Thesis, Honours, Courses) */}
      <div className="ed-ios-gh">
        <span>ADD IF IT HELPS</span>
        <span className="ed-ios-gh-r">optional</span>
      </div>
      <div className="ed-ios-g">
        {[
          { key: "grade", prefix: "Grade:", title: "Grade", sub: "Show only if it\u2019s strong", ph: "3.9 / 4.0 or 1.3 (German scale)" },
          { key: "thesis", prefix: "Thesis:", title: "Thesis or final project", sub: "One line, with the result", ph: "Thesis title or key outcome" },
          { key: "honours", prefix: "Honours:", title: "Honours and awards", sub: "", ph: "Dean\u2019s List, Cum Laude" },
          { key: "courses", prefix: "Courses:", title: "Relevant courses", sub: "Best for first jobs", ph: "Algorithms, Human-Computer Interaction" },
        ].map((item) => {
          const val = readNoteLine(item.prefix);
          const opened = Boolean(extraFieldOpen[item.key] || val);
          return opened ? (
            <div key={item.key} className="ed-ios-fld flex-col items-stretch py-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12.5px] font-medium text-[var(--app-ink)]">{item.title}</span>
                {item.key === "grade" && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showGrade}
                    onClick={() => {
                      const nextShow = !showGrade;
                      setShowGrade(nextShow);
                      if (!nextShow) {
                        setGradeDraft(val);
                        appendNoteLine(item.prefix, "");
                      } else if (gradeDraft) {
                        appendNoteLine(item.prefix, gradeDraft);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 text-[11.5px] text-[var(--app-ink-3)]"
                  >
                    <span>Show grade</span>
                    <i className="ed-switch" data-on={showGrade ? "true" : "false"} aria-hidden="true" />
                  </button>
                )}
              </div>
              <input
                type="text"
                value={item.key === "grade" && !showGrade ? gradeDraft : val}
                onChange={(e) => {
                  if (item.key === "grade" && !showGrade) {
                    setGradeDraft(e.target.value);
                  } else {
                    appendNoteLine(item.prefix, e.target.value);
                  }
                }}
                placeholder={item.ph}
                className="ed-ios-fld-in mt-1"
              />
            </div>
          ) : (
            <button
              key={item.key}
              type="button"
              onClick={() => setExtraFieldOpen({ ...extraFieldOpen, [item.key]: true })}
              className="ed-ios-c ed-ios-add-row"
            >
              <span className="ed-ios-pc">
                <Plus strokeWidth={2.5} className="h-3 w-3" />
              </span>
              <div className="ed-ios-v">
                <b>{item.title}</b>
                {item.sub && <span>{item.sub}</span>}
              </div>
            </button>
          );
        })}
      </div>

      <div className="ed-ios-g">
        <button type="button" onClick={addEdu} className="ed-ios-c ed-ios-add-row">
          <span className="ed-ios-pc">
            <Plus strokeWidth={2.5} className="h-3 w-3" />
          </span>
          <span className="font-medium">Add another degree</span>
        </button>
        {list.length > 1 && (
          <button
            type="button"
            onClick={() => {
              const prev = [...list];
              const next = list.filter((e) => e.id !== activeEdu.id);
              patchEdu(next);
              setSelectedId(next[0]?.id ?? null);
              toast("Education entry removed", {
                action: { label: "Undo", onClick: () => patchEdu(prev) },
              });
            }}
            className="ed-ios-c ed-menu-danger"
          >
            <Trash2 strokeWidth={1.7} className="h-4 w-4" />
            <span className="font-medium">Remove this degree</span>
          </button>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 5. SKILLS SECTION EDITOR (g12-skills)
// Preserves BOTH Professional Skills (c.skills) AND Technical Skills (c.technicalSkills)
// ============================================================================
export function SkillsSectionEditor({ doc }: { doc: Doc }) {
  const { updateDoc } = useStore();
  const c = doc.content;
  const [quickInput, setQuickInput] = useState("");
  const [techInput, setTechInput] = useState("");
  const [hiddenSkills, setHiddenSkills] = useState<string[]>([]);
  const [showAs, setShowAs] = useState<"list" | "inline" | "groups">("list");

  const profSkills = c.skills || [];
  const techSkills = c.technicalSkills || [];

  const experienceBlob = useMemo(() => {
    const texts = [
      c.summary || "",
      ...(c.experience || []).flatMap((e) => [e.role, e.overview || "", ...getBullets(e)]),
    ];
    return texts.join(" ").toLowerCase();
  }, [c.summary, c.experience]);

  const roleSuggestions = useMemo(() => {
    const r = (c.role || "").toLowerCase();
    const pool = r.includes("design")
      ? ["Information Architecture", "A/B Testing", "Design Tokens", "Workshop Facilitation"]
      : r.includes("nurse") || r.includes("clinical")
        ? ["Patient Triage", "Epic EHR", "Care Coordination", "HIPAA Compliance"]
        : r.includes("bio") || r.includes("data")
          ? ["Python", "RNA-Seq", "Statistical Modeling", "Data Visualization"]
          : ["Cross-Functional Leadership", "Stakeholder Management", "System Architecture", "Process Optimization"];
    const existing = new Set([...profSkills, ...techSkills].map((x) => x.toLowerCase()));
    return pool.filter((s) => !existing.has(s.toLowerCase()));
  }, [c.role, profSkills, techSkills]);

  const addSkillsFromInput = (raw: string, bucket: "prof" | "tech") => {
    const parts = raw
      .split(/[,;\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    if (bucket === "prof") {
      const merged = Array.from(new Set([...profSkills, ...parts]));
      updateDoc(doc.id, { content: { ...c, skills: merged, areasOfExpertise: merged } });
      setQuickInput("");
    } else {
      const merged = Array.from(new Set([...techSkills, ...parts]));
      updateDoc(doc.id, { content: { ...c, technicalSkills: merged } });
      setTechInput("");
    }
  };

  const toggleSkillVisibility = (skill: string, bucket: "prof" | "tech", currentlyOn: boolean) => {
    if (currentlyOn) {
      setHiddenSkills((prev) => Array.from(new Set([...prev, skill])));
      if (bucket === "prof") {
        const next = profSkills.filter((s) => s !== skill);
        updateDoc(doc.id, { content: { ...c, skills: next, areasOfExpertise: next } });
      } else {
        updateDoc(doc.id, {
          content: { ...c, technicalSkills: techSkills.filter((s) => s !== skill) },
        });
      }
    } else {
      setHiddenSkills((prev) => prev.filter((s) => s !== skill));
      const next = Array.from(new Set([...profSkills, skill]));
      updateDoc(doc.id, { content: { ...c, skills: next, areasOfExpertise: next } });
    }
  };

  return (
    <div className="ed-sec-stack">
      {/* Quick add or paste a list */}
      <div className="ed-ios-srch">
        <Plus strokeWidth={1.8} className="h-4 w-4 shrink-0 text-[var(--app-forest)]" />
        <input
          type="text"
          value={quickInput}
          onChange={(e) => setQuickInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addSkillsFromInput(quickInput, "prof");
            }
          }}
          placeholder="Add a skill, or paste a list"
          className="ed-ios-srch-in"
        />
        {quickInput.trim() && (
          <button
            type="button"
            onClick={() => addSkillsFromInput(quickInput, "prof")}
            className="ed-ios-go h-6 px-2.5 text-[11.5px]"
          >
            Add
          </button>
        )}
      </div>

      {/* Role-based suggestions */}
      {roleSuggestions.length > 0 && (
        <>
          <div className="ed-ios-gh">SUGGESTED FOR {(c.role || "YOUR ROLE").toUpperCase()}</div>
          <div className="ed-chips-wrap">
            {roleSuggestions.map((sug) => (
              <button
                key={sug}
                type="button"
                onClick={() => addSkillsFromInput(sug, "prof")}
                className="ed-sug-skill"
              >
                + {sug}
              </button>
            ))}
          </div>
        </>
      )}

      {/* Group 1: Professional Skills / Areas of Expertise */}
      <div className="ed-ios-gh">
        <span>CORE SKILLS</span>
        <span className="ed-ios-gh-r app-tnum">{profSkills.length} on this version</span>
      </div>
      <div className="ed-ios-g">
        {profSkills.map((sk) => {
          const proven = experienceBlob.includes(sk.toLowerCase());
          return (
            <div key={sk} className="ed-bul-row items-center">
              <button
                type="button"
                onClick={() => toggleSkillVisibility(sk, "prof", true)}
                aria-label={`Hide ${sk} from this version`}
                className="ed-ios-rc-on"
              >
                <Check strokeWidth={2.8} className="h-3 w-3" />
              </button>
              <div className="min-w-0 flex-1">
                <div className="text-[14px] text-[var(--app-ink)]">{sk}</div>
                {!proven && (
                  <div className="text-[11.5px] text-[var(--app-ink-3)]">
                    Not shown in any role yet
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  const next = profSkills.filter((x) => x !== sk);
                  updateDoc(doc.id, { content: { ...c, skills: next, areasOfExpertise: next } });
                }}
                aria-label={`Remove ${sk}`}
                className="ed-ios-srch-clear"
              >
                <X strokeWidth={1.8} className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}

        {hiddenSkills.map((sk) => (
          <div key={`hid-${sk}`} className="ed-bul-row ed-bul-off items-center">
            <button
              type="button"
              onClick={() => toggleSkillVisibility(sk, "prof", false)}
              aria-label={`Show ${sk} on this version`}
              className="ed-ios-rc-off"
            />
            <span className="flex-1 text-[14px] text-[var(--app-ink-3)]">{sk}</span>
          </div>
        ))}
      </div>

      {/* Group 2: Technical Skills & Tools (Preserved Farnavi feature) */}
      <div className="ed-ios-gh">
        <span>TOOLS &amp; TECHNICAL</span>
        <span className="ed-ios-gh-r app-tnum">{pluralize(techSkills.length, "item")}</span>
      </div>
      <div className="ed-ios-g">
        {techSkills.map((tsk) => (
          <div key={tsk} className="ed-bul-row items-center">
            <button
              type="button"
              onClick={() => toggleSkillVisibility(tsk, "tech", true)}
              aria-label={`Hide ${tsk}`}
              className="ed-ios-rc-on"
            >
              <Check strokeWidth={2.8} className="h-3 w-3" />
            </button>
            <span className="flex-1 text-[14px] text-[var(--app-ink)]">{tsk}</span>
            <button
              type="button"
              onClick={() =>
                updateDoc(doc.id, {
                  content: { ...c, technicalSkills: techSkills.filter((x) => x !== tsk) },
                })
              }
              aria-label={`Remove ${tsk}`}
              className="ed-ios-srch-clear"
            >
              <X strokeWidth={1.8} className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
        <div className="ed-ios-fld">
          <Plus strokeWidth={1.8} className="h-4 w-4 text-[var(--app-forest)]" />
          <input
            type="text"
            value={techInput}
            onChange={(e) => setTechInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addSkillsFromInput(techInput, "tech");
              }
            }}
            placeholder="Add tool or software (Figma, Python, Epic EHR\u2026)"
            className="ed-ios-fld-in"
          />
        </div>
      </div>

      {/* Show As (g12-skills) */}
      <div className="ed-ios-gh">SHOW AS</div>
      <div className="ed-ios-seg" role="tablist" aria-label="Skills display style">
        {(
          [
            { id: "list", label: "List" },
            { id: "inline", label: "One line" },
            { id: "groups", label: "Groups" },
          ] as const
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={showAs === m.id}
            data-active={showAs === m.id ? "true" : "false"}
            onClick={() => {
              setShowAs(m.id);
              updateDoc(doc.id, {
                settings: { ...(doc.settings || {}), hideSkillLevels: true } as any,
              });
            }}
            className="ed-ios-seg-btn"
          >
            {m.label}
          </button>
        ))}
      </div>

      <p className="ed-ios-gf">
        No skill bars or stars. Recruiters can&rsquo;t read them and ATS systems skip them.
      </p>
    </div>
  );
}

// ============================================================================
// 6. LANGUAGES SECTION EDITOR (g14-languages)
// CEFR A1-C2 / Native segmented + optional certificate + format sync
// ============================================================================
interface LangEntry {
  id: string;
  name: string;
  level: CefrId;
  cert: string;
}

function parseLanguagesFromDoc(c: Content): LangEntry[] {
  if (Array.isArray(c.languages) && c.languages.length > 0) {
    return c.languages.map((item: any) => ({
      id: item.id || uid(),
      name: String(item.name || item.language || "English"),
      level: (CEFR_LEVELS.some((l) => l.id === item.level) ? item.level : "C1") as CefrId,
      cert: String(item.cert || item.certificate || ""),
    }));
  }
  const raw = (c.extraDetails?.Languages || "").trim();
  if (!raw) {
    return [{ id: uid(), name: "English", level: "C1", cert: "" }];
  }
  return raw
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split(/\s*(?:\u00B7|\u2014|-)\s*/);
      const foundLevel = CEFR_LEVELS.find(
        (l) => line.toUpperCase().includes(l.id.toUpperCase()) || line.toLowerCase().includes(l.label.toLowerCase())
      );
      return {
        id: uid(),
        name: parts[0] || line,
        level: foundLevel?.id || "C1",
        cert: parts.length >= 3 ? parts.slice(2).join(" \u00B7 ") : "",
      };
    });
}

export function LanguagesSectionEditor({ doc }: { doc: Doc }) {
  const { updateDoc } = useStore();
  const c = doc.content;
  const [entries, setEntries] = useState<LangEntry[]>(() => parseLanguagesFromDoc(c));
  const [editingId, setEditingId] = useState<string | null>(entries[0]?.id ?? null);
  const [displayFmt, setDisplayFmt] = useState<"both" | "word" | "code">("both");

  const formatEntryLine = (entry: LangEntry, fmt: "both" | "word" | "code") => {
    const meta = CEFR_LEVELS.find((l) => l.id === entry.level) || CEFR_LEVELS[4];
    const lvlStr =
      entry.level === "Native"
        ? "Native"
        : fmt === "both"
          ? `${meta.id} \u00B7 ${meta.label}`
          : fmt === "word"
            ? meta.label
            : meta.id;
    return [entry.name, lvlStr, entry.cert].filter(Boolean).join(" \u00B7 ");
  };

  const syncEntries = (next: LangEntry[], fmt: "both" | "word" | "code" = displayFmt) => {
    setEntries(next);
    const lines = next.map((e) => formatEntryLine(e, fmt)).join("\n");
    const nextExtras = Array.from(new Set([...(c.extras || []), "Languages"]));
    updateDoc(doc.id, {
      content: {
        ...c,
        extras: nextExtras,
        languages: next,
        extraDetails: { ...(c.extraDetails || {}), Languages: lines },
      },
    });
  };

  return (
    <div className="ed-sec-stack">
      <div className="ed-ios-g">
        {entries.map((entry) => {
          const isEditing = editingId === entry.id;
          const levelMeta = CEFR_LEVELS.find((l) => l.id === entry.level) || CEFR_LEVELS[4];

          if (isEditing) {
            return (
              <div key={entry.id} className="ed-lang-edit">
                <div className="flex items-center justify-between gap-2">
                  <input
                    type="text"
                    value={entry.name}
                    onChange={(e) =>
                      syncEntries(
                        entries.map((x) => (x.id === entry.id ? { ...x, name: e.target.value } : x))
                      )
                    }
                    placeholder="Language name"
                    className="ed-ios-fld-in font-medium"
                  />
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="text-[13px] font-medium text-[var(--app-forest)]"
                  >
                    Done
                  </button>
                </div>

                {/* CEFR Segmented Control (g14-languages) */}
                <div className="ed-cefr-bar" role="radiogroup" aria-label={`CEFR level for ${entry.name}`}>
                  {CEFR_LEVELS.map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      role="radio"
                      aria-checked={entry.level === lvl.id}
                      data-active={entry.level === lvl.id ? "true" : "false"}
                      onClick={() =>
                        syncEntries(
                          entries.map((x) => (x.id === entry.id ? { ...x, level: lvl.id } : x))
                        )
                      }
                      className="ed-cefr-btn"
                    >
                      {lvl.id}
                    </button>
                  ))}
                </div>

                <p className="mt-2 text-[12px] leading-relaxed text-[var(--app-ink-3)]">
                  <b className="font-semibold text-[var(--app-ink)]">
                    {levelMeta.id === "Native" ? "Native." : `${levelMeta.id} \u00B7 ${levelMeta.label}.`}
                  </b>{" "}
                  {levelMeta.desc}
                </p>

                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span className="text-[13px] text-[var(--app-ink-2)]">Certificate</span>
                  <input
                    type="text"
                    value={entry.cert}
                    onChange={(e) =>
                      syncEntries(
                        entries.map((x) => (x.id === entry.id ? { ...x, cert: e.target.value } : x))
                      )
                    }
                    placeholder="Optional (e.g. IELTS 7.5, Goethe B2)"
                    className="ed-ios-fld-in text-right text-[13px]"
                  />
                </div>
              </div>
            );
          }

          return (
            <button
              key={entry.id}
              type="button"
              onClick={() => setEditingId(entry.id)}
              className="ed-ios-c"
            >
              <div className="ed-ios-v">
                <b>{entry.name}</b>
                <span>
                  {[
                    entry.level === "Native" ? "Native" : `${levelMeta.id} \u00B7 ${levelMeta.label}`,
                    entry.cert,
                  ]
                    .filter(Boolean)
                    .join(" \u00B7 ")}
                </span>
              </div>
              <ChevronRight strokeWidth={2} className="ed-ios-chev" />
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            const added: LangEntry = { id: uid(), name: "German", level: "B2", cert: "" };
            const next = [...entries, added];
            syncEntries(next);
            setEditingId(added.id);
          }}
          className="ed-ios-c ed-ios-add-row"
        >
          <span className="ed-ios-pc">
            <Plus strokeWidth={2.5} className="h-3 w-3" />
          </span>
          <span className="font-medium">Add language</span>
        </button>
      </div>

      <div className="ed-ios-gh">SHOW ON RESUME AS</div>
      <div className="ed-ios-seg" role="tablist" aria-label="Language display format">
        {(
          [
            { id: "both", label: "C1 \u00B7 Advanced" },
            { id: "word", label: "Advanced" },
            { id: "code", label: "C1" },
          ] as const
        ).map((f) => (
          <button
            key={f.id}
            type="button"
            role="tab"
            aria-selected={displayFmt === f.id}
            data-active={displayFmt === f.id ? "true" : "false"}
            onClick={() => {
              setDisplayFmt(f.id);
              syncEntries(entries, f.id);
            }}
            className="ed-ios-seg-btn"
          >
            {f.label}
          </button>
        ))}
      </div>

      <p className="ed-ios-gf">
        Levels follow the European scale (CEFR) that recruiters use. Plain words under each level, so nobody guesses.
      </p>
    </div>
  );
}