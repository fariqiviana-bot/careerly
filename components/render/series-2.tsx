"use client";

import React, { useEffect, useRef, useState } from "react";
import { EditableBulletList, BulletStylesOnce } from "./bullet-list";
import type {
  ResumeContent,
  DocumentStyleSettings,
  SectionLayoutItem,
} from "@/lib/store";

const S2_FONT_CSS = `
@font-face {
  font-family: "S2Lumanosimo";
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url("/fonts/Lumanosimo-Regular.ttf") format("truetype");
}
@font-face {
  font-family: "S2LibreBaskerville";
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url("/fonts/LibreBaskerville/LibreBaskerville-400-normal.ttf") format("truetype");
}
@font-face {
  font-family: "S2Manrope";
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url("/fonts/Manrope-Regular.ttf") format("truetype");
}
@font-face {
  font-family: "S2Lato";
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url("/fonts/Lato-Regular.ttf") format("truetype");
}
@font-face {
  font-family: "S2Rubik";
  font-style: normal;
  font-weight: 400;
  font-display: swap;
  src: url("/fonts/Rubik/Rubik-400-normal.ttf") format("truetype");
}
@font-face {
  font-family: "S2Rubik";
  font-style: normal;
  font-weight: 700;
  font-display: swap;
  src: url("/fonts/Rubik/Rubik-700-normal.ttf") format("truetype");
}
.s2-page {
  color: #000000;
  background-color: #FFFFFF;
  box-sizing: border-box;
  position: relative;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}
.s2-page * {
  box-sizing: border-box;
}
.s2-ed {
  border-radius: 2px;
  transition: background-color 0.12s ease, box-shadow 0.12s ease;
}
.s2-ed:hover {
  background-color: rgba(31, 60, 136, 0.08);
  box-shadow: 0 0 0 1px rgba(31, 60, 136, 0.35);
}
.s2-ed:focus {
  outline: none;
  background-color: rgba(31, 60, 136, 0.06);
  box-shadow: 0 0 0 1.5px #1F3C88;
}
.s2-ed:empty::before {
  content: attr(data-ph);
  opacity: 0.35;
}
@media print {
  .s2-ed,
  .s2-ed:hover,
  .s2-ed:focus {
    background-color: transparent !important;
    box-shadow: none !important;
    outline: none !important;
  }
}
`;

// Exact Word/PDF colors for Series 2
const S2_COLORS = {
  ink: "#000000",
  topBar: "#002060",
  accent: "#1F3C88",
  profession: "#44546A",
  rule: "#DDE0F7",
  page: "#FFFFFF",
} as const;

const F_BASK = '"S2LibreBaskerville", "Libre Baskerville", Georgia, serif';
const F_MANROPE = '"S2Manrope", "Manrope", Arial, sans-serif';
const F_LATO = '"S2Lato", "Lato", Arial, sans-serif';
const F_RUBIK = '"S2Rubik", "Rubik", Arial, sans-serif';
const F_SCRIPT = '"S2Lumanosimo", "Lumanosimo", cursive';

// Exact Page 1 experience defaults (3 jobs) from authoritative Series 2 PDFs
const S2_P1_EXPERIENCE = [
  {
    id: "e1",
    title: "ENTER YOUR JOB TITLE HERE",
    company: "Company Name / Location",
    period: "Date \u2013 Present",
    summaryParagraph:
      "Start with a short overview of your role and main responsibilities. Then add 3\u20134 strong achievement bullets below.",
    bullets: [
      "Describe a key achievement using numbers (e.g. reduced costs by X%, improved speed by Y%, increased revenue).",
      "Highlight leadership or project results. Include team size, timeline, and measurable outcome whenever possible.",
      "Show how you improved a process or system. Quantify the impact (time saved, productivity gain, error reduction).",
      "Mention collaboration with leadership or other departments and the positive result it created.",
    ],
  },
  {
    id: "e2",
    title: "ENTER YOUR JOB TITLE HERE",
    company: "Company Name / Location",
    period: "Date \u2013 Date",
    bullets: [
      "Explain how you improved efficiency or quality. Add a clear metric if available.",
      "Describe how you supported or developed others (mentoring, training, coaching) and the outcome.",
      "Share a tool, system, or process you introduced and the benefit it delivered.",
    ],
  },
  {
    id: "e3",
    title: "ENTER YOUR JOB TITLE HERE",
    company: "Company Name / Location",
    period: "Date \u2013 Date",
    bullets: [
      "Show your ability to handle multiple priorities while maintaining quality and meeting deadlines.",
      "Describe a problem you identified and fixed. Include the improvement it created.",
      "Highlight cross-functional collaboration and how it helped the team or company succeed.",
    ],
  },
];

// Exact 2-Page Page 2 experience defaults (2 jobs) from 02-Resume-2Page PDFs
const S2_2P_P2_EXPERIENCE = [
  {
    id: "s2-2p-exp-4",
    title: "ENTER YOUR JOB TITLE HERE",
    company: "Company Name / Location",
    period: "Date \u2013 Date",
    summaryParagraph:
      "Open with a short statement about how you successfully handled change, transitions, or uncertain situations while keeping results strong.",
    bullets: [
      "Explain how you quickly adapted to new tools, policies, or ways of working and helped others do the same.",
      "Give an example of guiding your team through a difficult transition while maintaining focus and morale.",
      "Describe how you maintained consistent results despite shifting priorities or limited resources.",
      "Mention how you kept communication open and addressed concerns during periods of change.",
    ],
  },
  {
    id: "s2-2p-exp-5",
    title: "ENTER YOUR JOB TITLE HERE",
    company: "Company Name / Location",
    period: "Date \u2013 Date",
    summaryParagraph:
      "Start with a short statement about your creativity, commitment to learning, and contribution to continuous improvement.",
    bullets: [
      "Provide an example of an innovative idea or process improvement you implemented and the measurable impact it had.",
      "Note how you actively built new skills through courses, workshops, projects, or mentorship and applied them.",
      "Describe how you spotted and acted on new opportunities that improved performance or created growth.",
    ],
  },
];

// Exact 3-Page Page 2 (3 jobs) + Page 3 (2 jobs) defaults from 03-Resume-3Page PDFs
const S2_3P_EXTRA_EXPERIENCE = [
  {
    id: "e4",
    title: "ENTER YOUR JOB TITLE HERE",
    company: "Company Name / Location",
    period: "Date \u2013 Date",
    summaryParagraph:
      "Open with a short statement about how you successfully handled change, multiple projects, or fast-paced environments while delivering consistent results.",
    bullets: [
      "Explain how you organized, prioritized, and tracked multiple projects or shifting priorities to keep everything on schedule.",
      "Give a clear example of quickly learning or implementing a new tool, process, or technology and the positive impact it created.",
      "Describe how you improved communication or collaboration between teams and the measurable benefit that resulted.",
    ],
  },
  {
    id: "e5",
    title: "ENTER YOUR JOB TITLE HERE",
    company: "Company Name / Location",
    period: "Date \u2013 Date",
    summaryParagraph:
      "Start with a brief statement about your approach to leading teams and developing people to achieve strong results.",
    bullets: [
      "Share a clear leadership result that includes team size, targets exceeded, and the quality level you maintained.",
      "Explain how you mentored or supported the professional growth of colleagues and the outcome of that support.",
      "Mention training sessions, workshops, or knowledge-sharing activities you designed or led and who benefited from them.",
      "Describe how you identified and solved a team or process problem and successfully restored progress or momentum.",
    ],
  },
  {
    id: "e6",
    title: "ENTER YOUR JOB TITLE HERE",
    company: "Company Name / Location",
    period: "Date \u2013 Date",
    summaryParagraph:
      "Write a short introduction about your commitment to continuous learning and professional growth and how it benefits your work.",
    bullets: [
      "List relevant courses, certifications, or training programs and briefly explain how you applied what you learned.",
      "Share a new method, tool, or practice you introduced that led to improved results or clearer goals.",
      "Explain how you stayed current with industry trends and actively shared useful knowledge with your colleagues.",
      "Mention professional groups, events, or networks you participated in and the practical value you brought back to your work.",
    ],
  },
  {
    id: "e7",
    title: "ENTER YOUR JOB TITLE HERE",
    company: "Company Name / Location",
    period: "Date \u2013 Date",
    summaryParagraph:
      "Open with how you contributed to strategy or long-term goals.",
    bullets: [
      "Describe your involvement in shaping vision, goals, or strategic plans.",
      "Give an example of supporting or leading a significant change or transformation.",
      "Highlight cross-functional projects or partnerships you drove and their impact.",
      "Explain how you identified risks early and helped the organization manage them.",
    ],
  },
  {
    id: "e8",
    title: "ENTER YOUR JOB TITLE HERE",
    company: "Company Name / Location",
    period: "Date \u2013 Date",
    summaryParagraph:
      "Start with your approach to innovation and continuous improvement.",
    bullets: [
      "Describe a new product, process, or service you developed or launched and the result.",
      "Share an example of solving a difficult problem with a creative or resourceful solution.",
      "Explain how you found and captured opportunities for greater efficiency or growth.",
      "Describe how you encouraged new ideas and innovation within your team.",
      "Mention how you measured and tracked the long-term success of the changes you made.",
    ],
  },
];

const S2_COVER_DEFAULTS = {
  intro1:
    "Opening paragraph: Capture attention. Explain why this role excites you and how your background makes you a strong fit. Be confident, personal, and genuine.",
  intro2:
    "Share why this specific role and company excite you. Connect your experience to their needs and show genuine interest.",
  p1: "I\u2019ve always been driven by curiosity and the desire to create meaningful results. The role of [Job Title] at [Company Name] feels like a natural next step that aligns with my passion for growth and delivering measurable impact.",
  bodyIntro:
    "Body paragraph: Highlight 3\u20135 strong results with numbers or clear outcomes that prove your value.",
  highlightsIntro: "Key accomplishments include:",
  bullets: [
    "Consistently exceeded sales targets by up to 35% year-over-year",
    "Guided cross-functional teams to deliver strategic client solutions",
    "Developed and implemented a new onboarding program that increased retention by 20%",
    "Built strong client partnerships resulting in long-term contracts",
  ],
  close1:
    "Closing paragraph: Focus on what you will bring to the company. Emphasize your strengths, mindset, and unique contribution.",
  close2: "End with a confident call to action and your contact details.",
  close3:
    "I believe success comes from listening deeply and acting decisively. I\u2019m confident my mix of strategy, creativity, and leadership can make an immediate impact at [Company Name].",
  close4:
    "I\u2019d love to discuss how my experience can support your team\u2019s success. Reach me at youremail@mail.com or (555)-555-5555.",
};

const pt = (val: number, scale = 1) => `${(val * scale).toFixed(2)}pt`;

function InlineEd({
  value,
  onCommit,
  editable = false,
  multiline = false,
  inline = false,
  style,
  className,
  placeholder,
}: {
  value: string;
  onCommit?: (next: string) => void;
  editable?: boolean;
  multiline?: boolean;
  inline?: boolean;
  style?: React.CSSProperties;
  className?: string;
  placeholder?: string;
}) {
  const divRef = useRef<HTMLDivElement>(null);
  const spanRef = useRef<HTMLSpanElement>(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const el = inline ? spanRef.current : divRef.current;
    if (el && !focused && el.innerText !== (value || "")) {
      el.innerText = value || "";
    }
  }, [value, focused, inline]);

  const finalStyle: React.CSSProperties = {
    ...style,
    whiteSpace: style?.whiteSpace ?? (multiline ? "pre-wrap" : undefined),
  };

  if (!editable || !onCommit) {
    return inline ? (
      <span style={finalStyle} className={className}>
        {value}
      </span>
    ) : (
      <div style={finalStyle} className={className}>
        {value}
      </div>
    );
  }

  const handlePaste = (e: React.ClipboardEvent<HTMLElement>) => {
    e.preventDefault();
    const text = e.clipboardData.getData("text/plain");
    const clean = multiline ? text : text.replace(/[\r\n]+/g, " ");
    document.execCommand("insertText", false, clean);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.currentTarget.innerText = value || "";
      e.currentTarget.blur();
      return;
    }
    if (!multiline && e.key === "Enter") {
      e.preventDefault();
      e.currentTarget.blur();
    }
  };

  const handleBlur = (e: React.FocusEvent<HTMLElement>) => {
    setFocused(false);
    const raw = (e.currentTarget.innerText || "").replace(/\r/g, "");
    const next = multiline ? raw.replace(/\n$/, "") : raw.replace(/\n+/g, " ");
    if (next !== (value || "")) {
      onCommit(next);
    }
  };

  const mergedClass = ["s2-ed", className].filter(Boolean).join(" ");
  const editStyle: React.CSSProperties = {
    ...finalStyle,
    cursor: "text",
  };

  if (inline) {
    return (
      <span
        ref={spanRef}
        contentEditable
        suppressContentEditableWarning
        spellCheck={false}
        role="textbox"
        data-ph={placeholder || ""}
        className={mergedClass}
        style={editStyle}
        onFocus={() => setFocused(true)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
      />
    );
  }

  return (
    <div
      ref={divRef}
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      role="textbox"
      data-ph={placeholder || ""}
      className={mergedClass}
      style={editStyle}
      onFocus={() => setFocused(true)}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      onPaste={handlePaste}
    />
  );
}

// Exact extracted Word contact badges (~19.2pt x 19.2pt)
function S2ContactBadge({ kind }: { kind: "phone" | "email" | "linkedin" | "location" }) {
  return (
    <img
      src={`/templates/2/icon-${kind}.png`}
      alt={kind}
      style={{
        width: "19.2pt",
        height: "19.2pt",
        objectFit: "contain",
        display: "block",
        flexShrink: 0,
      }}
    />
  );
}

function S2Heading({
  lines,
  continued = false,
  fontScale = 1,
  lineHeightPt = 18.7,
}: {
  lines: string[];
  continued?: boolean;
  fontScale?: number;
  lineHeightPt?: number;
}) {
  return (
    <div
      style={{
        fontFamily: F_LATO,
        fontSize: pt(12.96, fontScale),
        fontWeight: 400,
        lineHeight: pt(lineHeightPt, fontScale),
        letterSpacing: pt(2.5, fontScale),
        color: S2_COLORS.accent,
        textTransform: "uppercase",
      }}
    >
      {lines.map((ln, idx) => (
        <div key={idx}>
          <span>{ln}</span>
          {continued && idx === lines.length - 1 && (
            <span
              style={{
                fontFamily: F_LATO,
                fontSize: pt(9.96, fontScale),
                fontStyle: "italic",
                fontWeight: 400,
                letterSpacing: pt(2.0, fontScale),
                textTransform: "none",
                marginLeft: pt(10.0, fontScale),
              }}
            >
              Continued
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

// Identical Header across ALL 10 PDFs (1P, 2P P1-P2, 3P P1-P3, Cover, References)
function S2Header({
  content,
  isLetter,
  fontScale = 1,
  editable = false,
  onPatch,
}: {
  content: any;
  isLetter: boolean;
  fontScale?: number;
  editable?: boolean;
  onPatch?: (patch: Partial<ResumeContent>) => void;
}) {
  const fullName = (
    content?.fullName ||
    content?.name ||
    content?.personal?.fullName ||
    "JENNIFER DAVIS"
  ).toUpperCase();
  const profession = (
    content?.profession ||
    content?.title ||
    content?.personal?.title ||
    "YOUR PROFESSION"
  ).toUpperCase();

  const hRuleLeft = isLetter ? 29.65 : 29.9;
  const rightEdge = isLetter ? 582.35 : 564.2;
  const vRuleX = isLetter ? 195.75 : 194.1;
  const vRuleEnd = isLetter ? 777.0 : 827.25;

  const nameRatio = fullName.length > 22 ? Math.max(0.52, Math.min(1, 21 / fullName.length)) : 1;
  const nameFs = fullName.length > 22 ? +(26.04 * nameRatio).toFixed(2) : 26.04;
  const nameLs = fullName.length > 22 ? +(Math.max(1.0, 6.5 * nameRatio * nameRatio)).toFixed(2) : 6.5;

  return (
    <>
      {/* Top solid navy bar (#002060, 11.25pt) */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: "100%",
          height: "11.25pt",
          backgroundColor: S2_COLORS.topBar,
        }}
      />

      {/* Centered Name */}
      <div
        style={{
          position: "absolute",
          left: `${hRuleLeft}pt`,
          top: "33.06pt",
          width: `${(rightEdge - hRuleLeft).toFixed(2)}pt`,
          textAlign: "center",
        }}
      >
        <InlineEd
          value={fullName}
          editable={editable}
          placeholder="JENNIFER DAVIS"
          onCommit={(v) => onPatch?.({ fullName: v })}
          style={{
            fontFamily: F_BASK,
            fontSize: pt(nameFs, fontScale),
            fontWeight: 400,
            lineHeight: pt(32.5, fontScale),
            letterSpacing: pt(nameLs, fontScale),
            color: S2_COLORS.ink,
            textTransform: "uppercase",
            textAlign: "center",
            whiteSpace: fullName.length > 44 ? "normal" : "nowrap",
          }}
        />
      </div>

      {/* Centered Profession */}
      <div
        style={{
          position: "absolute",
          left: `${hRuleLeft}pt`,
          top: isLetter ? "81.43pt" : "81.31pt",
          width: `${(rightEdge - hRuleLeft).toFixed(2)}pt`,
          textAlign: "center",
        }}
      >
        <InlineEd
          value={profession}
          editable={editable}
          placeholder="YOUR PROFESSION"
          onCommit={(v) => onPatch?.({ profession: v })}
          style={{
            fontFamily: F_MANROPE,
            fontSize: pt(profession.length > 42 ? 9.5 : 12.0, fontScale),
            fontWeight: 400,
            lineHeight: pt(profession.length > 42 ? 12.5 : 16.4, fontScale),
            letterSpacing: pt(profession.length > 42 ? 1.2 : 2.95, fontScale),
            color: S2_COLORS.profession,
            textTransform: "uppercase",
            textAlign: "center",
          }}
        />
      </div>

      {/* Horizontal divider (#DDE0F7, 1.25pt, stroke centered at y=114.75pt) */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          left: `${hRuleLeft}pt`,
          top: "114.13pt",
          width: `${(rightEdge - hRuleLeft).toFixed(2)}pt`,
          height: 0,
          borderTop: `1.25pt solid ${S2_COLORS.rule}`,
        }}
      />

      {/* Vertical column divider (#DDE0F7, 1.25pt, stroke centered at vRuleX) */}
      <div
        aria-hidden="true"
        style={{
          position: "absolute",
          left: `${(vRuleX - 0.625).toFixed(3)}pt`,
          top: "122.25pt",
          width: 0,
          height: `${(vRuleEnd - 122.25).toFixed(2)}pt`,
          borderLeft: `1.25pt solid ${S2_COLORS.rule}`,
        }}
      />
    </>
  );
}

function S2ContactBlock({
  content,
  isLetter = false,
  fontScale = 1,
  editable = false,
  inFlow = false,
  onPatch,
}: {
  content: any;
  isLetter?: boolean;
  fontScale?: number;
  editable?: boolean;
  inFlow?: boolean;
  onPatch?: (patch: Partial<ResumeContent>) => void;
}) {
  const phone = content?.phone ?? content?.personal?.phone ?? "(555) 555-5555";
  const email = content?.email ?? content?.personal?.email ?? "youremail@mail.com";
  const linkedin = content?.linkedin ?? content?.personal?.linkedin ?? "Linkedin.com/name";
  const location = content?.location ?? content?.personal?.location ?? "City, State/Province";

  const rows: Array<{
    key: "phone" | "email" | "linkedin" | "location";
    val: string;
    ph: string;
  }> = [
    { key: "phone", val: phone, ph: "(555) 555-5555" },
    { key: "email", val: email, ph: "youremail@mail.com" },
    { key: "linkedin", val: linkedin, ph: "Linkedin.com/name" },
    { key: "location", val: location, ph: "City, State/Province" },
  ];

  const lh = pt(13.62, fontScale);
  const fs = pt(9.96, fontScale);
  const iconTextGap = isLetter ? "10.6pt" : "10.95pt";

  return (
    <div
      style={
        inFlow
          ? {
              width: "156pt",
              display: "flex",
              flexDirection: "column",
              gap: "6.56pt",
            }
          : {
              position: "absolute",
              left: "31.3pt",
              top: "122.8pt",
              width: "156pt",
              display: "flex",
              flexDirection: "column",
              gap: "6.56pt",
            }
      }
    >
      {rows.map((row) => (
        <div
          key={row.key}
          style={{
            display: "flex",
            alignItems: "center",
            gap: iconTextGap,
          }}
        >
          <S2ContactBadge kind={row.key} />
          <InlineEd
            value={row.val}
            editable={editable}
            placeholder={row.ph}
            onCommit={(v) => onPatch?.({ [row.key]: v } as Partial<ResumeContent>)}
            style={{
              flex: 1,
              minWidth: 0,
              fontFamily: F_RUBIK,
              fontSize: fs,
              fontWeight: 400,
              lineHeight: lh,
              color: S2_COLORS.ink,
              overflowWrap: "anywhere",
            }}
          />
        </div>
      ))}
    </div>
  );
}

function normalizeBullets(exp: any): string[] {
  if (Array.isArray(exp?.bullets)) {
    return exp.bullets.filter((b: any) => typeof b === "string" && b.trim().length > 0);
  }
  if (typeof exp?.bullets === "string" && exp.bullets.trim()) {
    return exp.bullets
      .split("\n")
      .map((s: string) => s.replace(/^[\u2022\-*]\s*/, "").trim())
      .filter(Boolean);
  }
  return [];
}

function formatCompanyLine(exp: any): string {
  const company = (exp?.company || "").trim();
  const location = (exp?.location || "").trim();
  if (!location) return company;
  if (!company) return location;
  if (company.toLowerCase().includes(location.toLowerCase())) return company;
  return `${company} / ${location}`;
}

function S2ExperienceItem({
  exp,
  fontScale,
  marginBottomPt,
  bodyMaxW,
  editable = false,
  onUpdateExp,
}: {
  exp: any;
  fontScale: number;
  marginBottomPt: number;
  bodyMaxW?: number;
  editable?: boolean;
  onUpdateExp?: (nextExp: any) => void;
}) {
  const title = exp?.title || exp?.role || "ENTER YOUR JOB TITLE HERE";
  const period = exp?.period || exp?.date || "Date \u2013 Date";
  const companyLine = formatCompanyLine(exp) || "Company Name / Location";
  const overview = (
    exp?.summaryParagraph ||
    exp?.overview ||
    exp?.description ||
    ""
  ).trim();
  const bullets = normalizeBullets(exp);
  const lh = pt(13.57, fontScale);
  const fs = pt(9.96, fontScale);

  return (
    <div style={{ marginBottom: pt(marginBottomPt, fontScale) }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "baseline",
          gap: "10pt",
          fontFamily: F_RUBIK,
          fontSize: fs,
          fontWeight: 700,
          lineHeight: lh,
          color: S2_COLORS.ink,
        }}
      >
        <InlineEd
          inline
          value={title}
          editable={editable}
          placeholder="ENTER YOUR JOB TITLE HERE"
          onCommit={(v) => onUpdateExp?.({ ...exp, title: v, role: v })}
        />
        <InlineEd
          inline
          value={period}
          editable={editable}
          placeholder="Date - Present"
          onCommit={(v) => onUpdateExp?.({ ...exp, period: v, date: v })}
          style={{ whiteSpace: "nowrap", flexShrink: 0 }}
        />
      </div>

      <InlineEd
        value={companyLine}
        editable={editable}
        placeholder="Company Name / Location"
        onCommit={(v) => onUpdateExp?.({ ...exp, company: v, location: "" })}
        style={{
          fontFamily: F_RUBIK,
          fontSize: fs,
          fontWeight: 400,
          lineHeight: lh,
          color: S2_COLORS.ink,
        }}
      />

      <div style={bodyMaxW ? { maxWidth: `${bodyMaxW}pt` } : undefined}>
      {overview && (
        <InlineEd
          value={overview}
          editable={editable}
          multiline
          placeholder="Role overview..."
          onCommit={(v) =>
            onUpdateExp?.({
              ...exp,
              summaryParagraph: v,
              overview: v,
              description: v,
              showOverview: Boolean(v.trim()),
            })
          }
          style={{
            marginTop: pt(8.1, fontScale),
            fontFamily: F_RUBIK,
            fontSize: fs,
            fontWeight: 400,
            lineHeight: lh,
            color: S2_COLORS.ink,
          }}
        />
      )}

      {(bullets.length > 0 || editable) && (
        <EditableBulletList
          bullets={bullets}
          editable={editable}
          onChange={(next) => onUpdateExp?.({ ...exp, bullets: next })}
          fontFamily={F_RUBIK}
          fontSize={fs}
          lineHeight={lh}
          fontWeight={400}
          color={S2_COLORS.ink}
          marginTop={pt(8.85, fontScale)}
          markerSizePt={10.5 * fontScale}
          ulPaddingLeftPt={29.5}
          liPaddingLeftPt={6.5}
          itemGapPt={0.76 * fontScale}
        />
      )}
      </div>
    </div>
  );
}

function S2CoursesBlock({
  courses,
  fontScale,
  editable,
  onPatchCourses,
}: {
  courses: any[];
  fontScale: number;
  editable: boolean;
  onPatchCourses: (next: any[]) => void;
}) {
  const lh = pt(13.62, fontScale);
  const fs = pt(9.96, fontScale);

  return (
    <div>
      {courses.map((crs, idx) => (
        <div key={crs.id || idx} style={{ marginTop: idx === 0 ? "0pt" : pt(8.2, fontScale) }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              gap: "10pt",
              fontFamily: F_RUBIK,
              fontSize: fs,
              fontWeight: 700,
              lineHeight: lh,
              color: S2_COLORS.ink,
            }}
          >
            <InlineEd
              inline
              value={crs.title || crs.name || "COURSE / WORKSHOP / CLASS"}
              editable={editable}
              onCommit={(v) => {
                const next = courses.map((it, i) => (i === idx ? { ...it, title: v, name: v } : it));
                onPatchCourses(next);
              }}
            />
            <InlineEd
              inline
              value={(crs.date || "DATE").toUpperCase()}
              editable={editable}
              onCommit={(v) => {
                const next = courses.map((it, i) => (i === idx ? { ...it, date: v } : it));
                onPatchCourses(next);
              }}
              style={{ whiteSpace: "nowrap", flexShrink: 0 }}
            />
          </div>
          <InlineEd
            value={crs.institution || crs.provider || "UNIVERSITY / COMPANY / PLATFORM / LOCATION"}
            editable={editable}
            onCommit={(v) => {
              const next = courses.map((it, i) => (i === idx ? { ...it, institution: v } : it));
              onPatchCourses(next);
            }}
            style={{
              fontFamily: F_RUBIK,
              fontSize: fs,
              fontWeight: 400,
              lineHeight: lh,
              color: S2_COLORS.ink,
            }}
          />
        </div>
      ))}
    </div>
  );
}

function s2EstimateExpLines(exps: any[]): number {
  return exps.reduce((sum, e) => {
    const bs = Array.isArray(e?.bullets) ? e.bullets : [];
    const bulletLines = bs.reduce((acc: number, b: any) => {
      const len = String(b || "").trim().length;
      return acc + Math.max(1, Math.ceil(len / 62)) + 0.32;
    }, 0);
    return sum + 2.8 + bulletLines;
  }, 0);
}

export function Series2Exact({
  content,
  style,
  sectionOrder,
  pageIndex = 0,
  totalPages = 1,
  editable = false,
  onContentChange,
}: {
  content: ResumeContent;
  style?: DocumentStyleSettings;
  sectionOrder?: SectionLayoutItem[];
  pageIndex?: number;
  totalPages?: number;
  editable?: boolean;
  onContentChange?: (next: ResumeContent) => void;
}) {
  const c: any = content || {};
  const isLetter = style?.pageSize === "Letter";
  const fontScale = style?.fontScale ? style.fontScale / 100 : 1;
  const rightX = isLetter ? 208.01 : 207.05;
  const rightEdge = isLetter ? 582.8 : 566.36;
  const rightTextW = rightEdge - rightX;
  const resumeBodyMaxW = isLetter ? 369.0 : 355.0;
  const lh = pt(13.62, fontScale);
  const fs = pt(9.96, fontScale);

  const isVisible = (id: string) => {
    if (!sectionOrder || sectionOrder.length === 0) return true;
    const found = sectionOrder.find((s) => s.id === id);
    return found ? found.visible !== false : true;
  };

  const patch = (partial: Partial<ResumeContent>) => {
    if (!onContentChange) return;
    onContentChange({ ...c, ...partial });
  };

  const is3P = totalPages >= 3;
  const is2P = totalPages === 2;

  const hasExplicitExp = Array.isArray(c.experience);
  const rawExp: any[] = hasExplicitExp ? c.experience : [];
  // In 2-Page mode, if user hasn't customized Page 2 jobs, use exact 2P PDF jobs
  const isDefault3PJob4 =
    rawExp.length >= 5 &&
    (rawExp[3]?.summaryParagraph || "").includes("multiple projects, or fast-paced environments");

  let effectiveExp: any[];
  if (!hasExplicitExp) {
    effectiveExp = is3P
      ? [...S2_P1_EXPERIENCE, ...S2_3P_EXTRA_EXPERIENCE]
      : is2P
      ? [...S2_P1_EXPERIENCE, ...S2_2P_P2_EXPERIENCE]
      : S2_P1_EXPERIENCE;
  } else if (is2P && isDefault3PJob4) {
    effectiveExp = [...rawExp.slice(0, 3), ...S2_2P_P2_EXPERIENCE];
  } else {
    effectiveExp = rawExp;
  }

  const updateExperienceAt = (globalIdx: number, nextItem: any) => {
    const nextList = effectiveExp.map((item, i) => (i === globalIdx ? nextItem : item));
    patch({ experience: nextList });
  };

  const coursesList: any[] =
    Array.isArray(c.courses) && c.courses.length > 0
      ? c.courses.slice(0, 4)
      : [
          { id: "cr1", title: "COURSE / WORKSHOP / CLASS", institution: "UNIVERSITY / COMPANY / PLATFORM / LOCATION", date: "DATE" },
          { id: "cr2", title: "COURSE / WORKSHOP / CLASS", institution: "UNIVERSITY / COMPANY / PLATFORM / LOCATION", date: "DATE" },
          { id: "cr3", title: "COURSE / WORKSHOP / CLASS", institution: "UNIVERSITY / COMPANY / PLATFORM / LOCATION", date: "DATE" },
          { id: "cr4", title: "COURSE / WORKSHOP / CLASS", institution: "UNIVERSITY / COMPANY / PLATFORM / LOCATION", date: "DATE" },
        ];

  // Page 1 capacity: reference 3 jobs = 31.60 estimated lines; only compact/spill above 36 (Letter) / 41 (A4)
  const p1LineBudget = isLetter ? 36 : 41;
  const p1ThreeLines = s2EstimateExpLines(effectiveExp.slice(0, 3));
  const hasNextPage = totalPages >= 2;
  const p1Count = hasNextPage && effectiveExp.length >= 3 && p1ThreeLines > p1LineBudget ? 2 : 3;
  const p2End = p1Count + (is3P ? 3 : 2);

  // =========================================================================
  // PAGE 3 (3P: Memberships & References left | Jobs 7-8 & Prof Dev right)
  // =========================================================================
  if (pageIndex >= 2) {
    const refHeadY = isLetter ? 365.5 : 389.62;
    const devHeadY = isLetter ? 595.95 : 645.87;
    const p3Exp = effectiveExp.slice(p2End, p2End + 2);
    const leftX = isLetter ? 32.04 : 32.28;

    const membershipsList: any[] =
      Array.isArray(c.memberships) && c.memberships.length > 0
        ? c.memberships.slice(0, 3)
        : [
            { id: "mb1", organization: "NAME OF ORGANIZATION", role: "Your Role", description: "Description or Location", date: "Date Range" },
            { id: "mb2", organization: "NAME OF ORGANIZATION", role: "Your Role", description: "Description or Location", date: "Date Range" },
            { id: "mb3", organization: "NAME OF ORGANIZATION", role: "Your Role", description: "Description or Location", date: "Date Range" },
          ];

    const refsList: any[] =
      Array.isArray(c.references) && c.references.length > 0
        ? c.references.slice(0, 4)
        : [
            { id: "rf1", name: "REFERENCE NAME HERE", title: "Job Title", company: "Company or Institution", phone: "(555) 555-5555", email: "reference@mail.com" },
            { id: "rf2", name: "REFERENCE NAME HERE", title: "Job Title", company: "Company or Institution", phone: "(555) 555-5555", email: "reference@mail.com" },
            { id: "rf3", name: "REFERENCE NAME HERE", title: "Job Title", company: "Company or Institution", phone: "(555) 555-5555", email: "reference@mail.com" },
            { id: "rf4", name: "REFERENCE NAME HERE", title: "Job Title", company: "Company or Institution", phone: "(555) 555-5555", email: "reference@mail.com" },
          ];

    return (
      <div className="s2-page" style={{ width: "100%", height: "100%", fontFamily: F_RUBIK }}>
        <style dangerouslySetInnerHTML={{ __html: S2_FONT_CSS }} />
        <BulletStylesOnce />
        <S2Header content={c} isLetter={isLetter} fontScale={fontScale} editable={editable} onPatch={patch} />

        {/* LEFT TOP: MEMBERSHIPS */}
        <div style={{ position: "absolute", left: `${leftX}pt`, top: "126.19pt", width: "152pt" }}>
          <S2Heading lines={["MEMBERSHIPS"]} fontScale={fontScale} />
          <div style={{ marginTop: pt(isLetter ? 6.5 : 7.2, fontScale) }}>
            {membershipsList.map((m, idx) => (
              <div
                key={m.id || idx}
                style={{
                  marginTop: idx === 0 ? "0pt" : pt(8.16, fontScale),
                  fontFamily: F_RUBIK,
                  fontSize: fs,
                  lineHeight: lh,
                  color: S2_COLORS.ink,
                }}
              >
                <InlineEd
                  value={(m.organization || "NAME OF ORGANIZATION").toUpperCase()}
                  editable={editable}
                  onCommit={(v) => {
                    const next = membershipsList.map((it, i) => (i === idx ? { ...it, organization: v } : it));
                    patch({ memberships: next });
                  }}
                  style={{ fontWeight: 700, textTransform: "uppercase" }}
                />
                <InlineEd
                  value={m.role || "Your Role"}
                  editable={editable}
                  onCommit={(v) => {
                    const next = membershipsList.map((it, i) => (i === idx ? { ...it, role: v } : it));
                    patch({ memberships: next });
                  }}
                />
                <InlineEd
                  value={m.description || "Description or Location"}
                  editable={editable}
                  onCommit={(v) => {
                    const next = membershipsList.map((it, i) => (i === idx ? { ...it, description: v } : it));
                    patch({ memberships: next });
                  }}
                />
                <InlineEd
                  value={m.date || m.period || "Date Range"}
                  editable={editable}
                  onCommit={(v) => {
                    const next = membershipsList.map((it, i) => (i === idx ? { ...it, date: v, period: v } : it));
                    patch({ memberships: next });
                  }}
                />
              </div>
            ))}
          </div>
        </div>

        {/* LEFT BOTTOM: REFERENCES */}
        <div style={{ position: "absolute", left: `${leftX}pt`, top: `${refHeadY}pt`, width: "152pt" }}>
          <S2Heading lines={["REFERENCES"]} fontScale={fontScale} />
          <div style={{ marginTop: pt(isLetter ? 5.9 : 6.6, fontScale) }}>
            {refsList.map((ref, idx) => (
              <div
                key={ref.id || idx}
                style={{
                  marginTop: idx === 0 ? "0pt" : pt(27.3, fontScale),
                  fontFamily: F_RUBIK,
                  fontSize: fs,
                  lineHeight: lh,
                  color: S2_COLORS.ink,
                }}
              >
                <InlineEd
                  value={(ref.name || "REFERENCE NAME HERE").toUpperCase()}
                  editable={editable}
                  onCommit={(v) => {
                    const next = refsList.map((it, i) => (i === idx ? { ...it, name: v } : it));
                    patch({ references: next });
                  }}
                  style={{ fontWeight: 700, textTransform: "uppercase" }}
                />
                <InlineEd
                  value={ref.title || ref.role || "Job Title"}
                  editable={editable}
                  onCommit={(v) => {
                    const next = refsList.map((it, i) => (i === idx ? { ...it, title: v, role: v } : it));
                    patch({ references: next });
                  }}
                />
                <InlineEd
                  value={ref.company || ref.organization || "Company or Institution"}
                  editable={editable}
                  onCommit={(v) => {
                    const next = refsList.map((it, i) => (i === idx ? { ...it, company: v, organization: v } : it));
                    patch({ references: next });
                  }}
                />
                <InlineEd
                  value={ref.phone || "(555) 555-5555"}
                  editable={editable}
                  onCommit={(v) => {
                    const next = refsList.map((it, i) => (i === idx ? { ...it, phone: v } : it));
                    patch({ references: next });
                  }}
                />
                <InlineEd
                  value={ref.email || "reference@mail.com"}
                  editable={editable}
                  onCommit={(v) => {
                    const next = refsList.map((it, i) => (i === idx ? { ...it, email: v } : it));
                    patch({ references: next });
                  }}
                />
              </div>
            ))}
          </div>
        </div>

        {/* RIGHT TOP: PROFESSIONAL EXPERIENCE Continued */}
        <div style={{ position: "absolute", left: `${rightX}pt`, top: "126.19pt", width: `${rightTextW}pt` }}>
          <S2Heading lines={["PROFESSIONAL EXPERIENCE"]} continued fontScale={fontScale} />
          <div style={{ marginTop: pt(6.5, fontScale) }}>
            {p3Exp.map((exp, idx) => (
              <S2ExperienceItem
                key={exp.id || `p3-exp-${idx}`}
                exp={exp}
                fontScale={fontScale}
                marginBottomPt={idx === p3Exp.length - 1 ? 0 : 24.54}
                bodyMaxW={resumeBodyMaxW}
                editable={editable}
                onUpdateExp={(nextExp) => updateExperienceAt(idx + p2End, nextExp)}
              />
            ))}
          </div>
        </div>

        {/* RIGHT BOTTOM: PROFESSIONAL DEVELOPMENT */}
        <div style={{ position: "absolute", left: `${rightX}pt`, top: `${devHeadY}pt`, width: `${rightTextW}pt` }}>
          <S2Heading lines={["PROFESSIONAL DEVELOPMENT"]} fontScale={fontScale} />
          <div style={{ marginTop: pt(isLetter ? 7.4 : 7.1, fontScale) }}>
            <S2CoursesBlock
              courses={coursesList}
              fontScale={fontScale}
              editable={editable}
              onPatchCourses={(next) => patch({ courses: next })}
            />
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // PAGE 2 (Left: Achievements & Awards, Volunteer Experience)
  // Right: 2P -> 2 jobs + Prof Dev | 3P -> 3 jobs
  // =========================================================================
  if (pageIndex === 1) {
    const volHeadY = isLetter ? 468.72 : 501.96;
    const devHeadY = isLetter ? 596.55 : 646.35;
    const p2Exp = effectiveExp.slice(p1Count, p2End);
    const leftX = isLetter ? 32.04 : 32.28;

    const awardsList: any[] =
      Array.isArray(c.awards) && c.awards.length > 0
        ? c.awards.slice(0, 4)
        : [
            { id: "aw1", title: "AWARD/ACHIEVEMENT", issuer: "Organization Name", date: "Date" },
            { id: "aw2", title: "AWARD/ACHIEVEMENT", issuer: "Organization Name", date: "Date" },
            { id: "aw3", title: "AWARD/ACHIEVEMENT", issuer: "Organization Name", date: "Date" },
            { id: "aw4", title: "AWARD/ACHIEVEMENT", issuer: "Organization Name", date: "Date" },
          ];

    const volunteerList: any[] =
      Array.isArray(c.volunteering) && c.volunteering.length > 0
        ? c.volunteering.slice(0, 4)
        : [
            { id: "vl1", organization: "NAME OF ORGANIZATION", role: "Your Role", description: "Description or Location", date: "Date Range" },
            { id: "vl2", organization: "NAME OF ORGANIZATION", role: "Your Role", description: "Description or Location", date: "Date Range" },
            { id: "vl3", organization: "NAME OF ORGANIZATION", role: "Your Role", description: "Description or Location", date: "Date Range" },
            { id: "vl4", organization: "NAME OF ORGANIZATION", role: "Your Role", description: "Description or Location", date: "Date Range" },
          ];

    return (
      <div className="s2-page" style={{ width: "100%", height: "100%", fontFamily: F_RUBIK }}>
        <style dangerouslySetInnerHTML={{ __html: S2_FONT_CSS }} />
        <BulletStylesOnce />
        <S2Header content={c} isLetter={isLetter} fontScale={fontScale} editable={editable} onPatch={patch} />

        {/* LEFT TOP: ACHIEVEMENTS & AWARDS */}
        <div style={{ position: "absolute", left: `${leftX}pt`, top: "126.19pt", width: "152pt" }}>
          <S2Heading lines={["ACHIEVEMENTS", "& AWARDS"]} fontScale={fontScale} lineHeightPt={18.72} />
          <div style={{ marginTop: pt(8.28, fontScale) }}>
            {awardsList.map((aw, idx) => (
              <div
                key={aw.id || idx}
                style={{
                  marginTop: idx === 0 ? "0pt" : pt(8.22, fontScale),
                  fontFamily: F_RUBIK,
                  fontSize: fs,
                  lineHeight: lh,
                  color: S2_COLORS.ink,
                }}
              >
                <InlineEd
                  value={(aw.title || "AWARD/ACHIEVEMENT").toUpperCase()}
                  editable={editable}
                  onCommit={(v) => {
                    const next = awardsList.map((it, i) => (i === idx ? { ...it, title: v } : it));
                    patch({ awards: next });
                  }}
                  style={{ fontWeight: 700, textTransform: "uppercase" }}
                />
                <InlineEd
                  value={aw.issuer || aw.organization || "Organization Name"}
                  editable={editable}
                  onCommit={(v) => {
                    const next = awardsList.map((it, i) => (i === idx ? { ...it, issuer: v, organization: v } : it));
                    patch({ awards: next });
                  }}
                />
                <InlineEd
                  value={aw.date || "Date"}
                  editable={editable}
                  onCommit={(v) => {
                    const next = awardsList.map((it, i) => (i === idx ? { ...it, date: v } : it));
                    patch({ awards: next });
                  }}
                />
              </div>
            ))}
          </div>
        </div>

        {/* LEFT BOTTOM: VOLUNTEER EXPERIENCE */}
        <div style={{ position: "absolute", left: `${leftX}pt`, top: `${volHeadY}pt`, width: "152pt" }}>
          <S2Heading lines={["VOLUNTEER", "EXPERIENCE"]} fontScale={fontScale} lineHeightPt={is3P ? 15.6 : 16.26} />
          <div style={{ marginTop: pt(is3P ? 9.25 : 7.9, fontScale) }}>
            {volunteerList.map((vol, idx) => (
              <div
                key={vol.id || idx}
                style={{
                  marginTop: idx === 0 ? "0pt" : pt(8.16, fontScale),
                  fontFamily: F_RUBIK,
                  fontSize: fs,
                  lineHeight: lh,
                  color: S2_COLORS.ink,
                }}
              >
                <InlineEd
                  value={(vol.organization || "NAME OF ORGANIZATION").toUpperCase()}
                  editable={editable}
                  onCommit={(v) => {
                    const next = volunteerList.map((it, i) => (i === idx ? { ...it, organization: v } : it));
                    patch({ volunteering: next });
                  }}
                  style={{ fontWeight: 700, textTransform: "uppercase" }}
                />
                <InlineEd
                  value={vol.role || "Your Role"}
                  editable={editable}
                  onCommit={(v) => {
                    const next = volunteerList.map((it, i) => (i === idx ? { ...it, role: v } : it));
                    patch({ volunteering: next });
                  }}
                />
                <InlineEd
                  value={vol.description || "Description or Location"}
                  editable={editable}
                  onCommit={(v) => {
                    const next = volunteerList.map((it, i) => (i === idx ? { ...it, description: v } : it));
                    patch({ volunteering: next });
                  }}
                />
                <InlineEd
                  value={vol.date || vol.period || "Date Range"}
                  editable={editable}
                  onCommit={(v) => {
                    const next = volunteerList.map((it, i) => (i === idx ? { ...it, date: v, period: v } : it));
                    patch({ volunteering: next });
                  }}
                />
              </div>
            ))}
          </div>
        </div>

        {/* RIGHT TOP: PROFESSIONAL EXPERIENCE Continued */}
        <div style={{ position: "absolute", left: `${isLetter ? 208.6 : rightX}pt`, top: "126.19pt", width: `${rightTextW}pt` }}>
          <S2Heading lines={["PROFESSIONAL EXPERIENCE"]} continued fontScale={fontScale} />
          <div style={{ marginTop: pt(isLetter ? 7.2 : 7.5, fontScale) }}>
            {p2Exp.map((exp, idx) => (
              <S2ExperienceItem
                key={exp.id || `p2-exp-${idx}`}
                exp={exp}
                fontScale={fontScale}
                marginBottomPt={idx === p2Exp.length - 1 ? 0 : 24.54}
                bodyMaxW={resumeBodyMaxW}
                editable={editable}
                onUpdateExp={(nextExp) => updateExperienceAt(idx + p1Count, nextExp)}
              />
            ))}
          </div>
        </div>

        {/* RIGHT BOTTOM (2P only): PROFESSIONAL DEVELOPMENT */}
        {!is3P && (
          <div style={{ position: "absolute", left: `${rightX}pt`, top: `${devHeadY}pt`, width: `${rightTextW}pt` }}>
            <S2Heading lines={["PROFESSIONAL DEVELOPMENT"]} fontScale={fontScale} />
            <div style={{ marginTop: pt(isLetter ? 6.75 : 7.1, fontScale) }}>
              <S2CoursesBlock
                courses={coursesList}
                fontScale={fontScale}
                editable={editable}
                onPatchCourses={(next) => patch({ courses: next })}
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // PAGE 1 (Identical across 1P, 2P P1, 3P P1)
  // =========================================================================
  const skillsY = isLetter ? 261.1 : 259.54;
  const eduY = isLetter ? 564.72 : 586.44;
  const page1Exp = effectiveExp.slice(0, p1Count);
  const p1ActualLines = s2EstimateExpLines(page1Exp);
  const p1CompactRatio = p1ActualLines > p1LineBudget ? Math.max(0.76, Math.min(1, p1LineBudget / p1ActualLines)) : 1;
  const p1ExpFontScale = +(fontScale * p1CompactRatio).toFixed(4);
  const p1ExpGapPt = p1CompactRatio < 1 ? +(24.54 * p1CompactRatio * 0.58).toFixed(2) : 24.54;

  const summaryText =
    (c.summary || "").trim() ||
    "Write 3\u20135 sentences that clearly summarize your strongest professional skills and the value you bring to an employer. Focus on the results you deliver and how your expertise helps organizations achieve their goals. Avoid outdated objective statements and keep the tone confident and results-oriented.";

  const proSkills: string[] =
    Array.isArray(c.professionalSkills) && c.professionalSkills.length > 0
      ? c.professionalSkills
      : ["Time Management", "Critical Thinking", "Leadership", "Problem Solving", "Creativity", "Attention to Detail"];

  const techSkills: string[] = Array.isArray(c.technicalSkills)
    ? c.technicalSkills
    : ["Microsoft Office Suite", "Canva & Adobe Photoshop", "WordPress Basics", "SEO"];

  const eduList: any[] =
    Array.isArray(c.education) && c.education.length > 0
      ? c.education.slice(0, 3)
      : [
          { id: "ed1", degree: "DEGREE TITLE", school: "University Name - Location", date: "Graduation Year" },
          { id: "ed2", degree: "CERTIFICATION NAME", school: "Issuing Organization", date: "Year Earned" },
          { id: "ed3", degree: "COURSE OR PROGRAM", school: "Institution or Platform", date: "Completion Year" },
        ];

  const totalSkillCount = proSkills.length + techSkills.length;
  const denseLeft = totalSkillCount > 12;
  const contactMinH = (skillsY - 122.8 - (isLetter && denseLeft ? 14 : 0)).toFixed(2);
  const skillsMinH = (eduY - skillsY - (isLetter && denseLeft ? 34 : 0)).toFixed(2);
  const summaryMinH = (skillsY - 126.19).toFixed(2);
  const compactSkillGap = totalSkillCount > 14 ? (isLetter ? 0.6 : 1.8) : denseLeft ? 2.6 : 5.64;
  const skillLineH = totalSkillCount > 14 && isLetter ? pt(11.0, fontScale) : lh;
  const leftBlockPad = isLetter && denseLeft ? "7pt" : "14pt";
  const leftSubPad = isLetter ? "0.74pt" : "0.86pt";

  return (
    <div className="s2-page" style={{ width: "100%", height: "100%", fontFamily: F_RUBIK, overflow: "hidden" }}>
      <style dangerouslySetInnerHTML={{ __html: S2_FONT_CSS }} />
      <BulletStylesOnce />
      <S2Header content={c} isLetter={isLetter} fontScale={fontScale} editable={editable} onPatch={patch} />

      {/* LEFT FLOW COLUMN (Zero-Overlap: Contact -> Skills -> Education & Certifications) */}
      <div
        style={{
          position: "absolute",
          left: "31.3pt",
          top: "122.8pt",
          width: "156pt",
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div style={{ minHeight: `${contactMinH}pt`, paddingBottom: leftBlockPad }}>
          <S2ContactBlock content={c} isLetter={isLetter} fontScale={fontScale} editable={editable} inFlow onPatch={patch} />
        </div>

        {isVisible("skills") && (
          <div style={{ paddingLeft: leftSubPad, minHeight: `${skillsMinH}pt`, paddingBottom: leftBlockPad }}>
            <S2Heading lines={["SKILLS"]} fontScale={fontScale} />

            {/* PROFESSIONAL (bullet flush left at x=32.04pt, label at x=50.04pt -> +18pt) */}
            <ul
              className="tpl-bullet-list"
              style={{
                paddingLeft: "11.5pt",
                marginTop: pt(isLetter ? 9.1 : 8.4, fontScale),
                fontFamily: F_RUBIK,
                fontSize: fs,
                fontWeight: 700,
                lineHeight: lh,
                color: S2_COLORS.ink,
                "--bl-marker-size": `${(10.2 * fontScale).toFixed(2)}pt`,
                "--bl-marker-color": S2_COLORS.ink,
              } as React.CSSProperties}
            >
              <li style={{ paddingLeft: "6.5pt" }}>PROFESSIONAL</li>
            </ul>
            <div style={{ marginTop: pt(compactSkillGap, fontScale) }}>
              {proSkills.map((sk, idx) => (
                <InlineEd
                  key={idx}
                  value={sk}
                  editable={editable}
                  onCommit={(v) => {
                    const next = proSkills.map((it, i) => (i === idx ? v : it));
                    patch({ professionalSkills: next });
                  }}
                  style={{
                    fontFamily: F_RUBIK,
                    fontSize: fs,
                    fontWeight: 400,
                    lineHeight: skillLineH,
                    marginTop: idx === 0 ? "0pt" : pt(compactSkillGap, fontScale),
                    color: S2_COLORS.ink,
                  }}
                />
              ))}
            </div>

            {/* TECHNICAL (only rendered if present) */}
            {techSkills.length > 0 && (
              <>
                <ul
              className="tpl-bullet-list"
              style={{
                paddingLeft: "11.5pt",
                marginTop: pt(isLetter && denseLeft ? 7.0 : proSkills.length > 8 ? 14.0 : 25.65, fontScale),
                    fontFamily: F_RUBIK,
                    fontSize: fs,
                    fontWeight: 700,
                    lineHeight: lh,
                    color: S2_COLORS.ink,
                "--bl-marker-size": `${(10.2 * fontScale).toFixed(2)}pt`,
                "--bl-marker-color": S2_COLORS.ink,
              } as React.CSSProperties}
            >
              <li style={{ paddingLeft: "6.5pt" }}>TECHNICAL</li>
            </ul>
                <div style={{ marginTop: pt(compactSkillGap, fontScale) }}>
                  {techSkills.map((sk, idx) => (
                    <InlineEd
                      key={idx}
                      value={sk}
                      editable={editable}
                      onCommit={(v) => {
                        const next = techSkills.map((it, i) => (i === idx ? v : it));
                        patch({ technicalSkills: next });
                      }}
                      style={{
                        fontFamily: F_RUBIK,
                        fontSize: fs,
                        fontWeight: 400,
                        lineHeight: lh,
                        marginTop: idx === 0 ? "0pt" : pt(compactSkillGap, fontScale),
                        color: S2_COLORS.ink,
                      }}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        )}

        {isVisible("education") && (
          <div style={{ paddingLeft: leftSubPad }}>
            <S2Heading lines={["EDUCATION &", "CERTIFICATIONS"]} fontScale={fontScale} lineHeightPt={19.11} />
            <div style={{ marginTop: pt(6.45, fontScale) }}>
              {eduList.map((ed, idx) => (
                <div
                  key={ed.id || idx}
                  style={{
                    marginTop: idx === 0 ? "0pt" : pt(isLetter && denseLeft ? 4.5 : 8.22, fontScale),
                    fontFamily: F_RUBIK,
                    fontSize: fs,
                    lineHeight: lh,
                    color: S2_COLORS.ink,
                  }}
                >
                  <InlineEd
                    value={(ed.degree || "DEGREE TITLE").toUpperCase()}
                    editable={editable}
                    onCommit={(v) => {
                      const next = eduList.map((it, i) => (i === idx ? { ...it, degree: v } : it));
                      patch({ education: next });
                    }}
                    style={{ fontWeight: 700, textTransform: "uppercase" }}
                  />
                  <InlineEd
                    value={ed.school || "University Name - Location"}
                    editable={editable}
                    onCommit={(v) => {
                      const next = eduList.map((it, i) => (i === idx ? { ...it, school: v } : it));
                      patch({ education: next });
                    }}
                  />
                  <InlineEd
                    value={ed.date || ed.period || "Graduation Year"}
                    editable={editable}
                    onCommit={(v) => {
                      const next = eduList.map((it, i) => (i === idx ? { ...it, date: v, period: v } : it));
                      patch({ education: next });
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* RIGHT FLOW COLUMN (Zero-Overlap: Professional Summary -> Professional Experience) */}
      <div
        style={{
          position: "absolute",
          left: `${rightX}pt`,
          top: "126.19pt",
          width: `${rightTextW}pt`,
          display: "flex",
          flexDirection: "column",
        }}
      >
        {isVisible("summary") && (
          <div style={{ minHeight: `${summaryMinH}pt`, paddingBottom: "14pt" }}>
            <S2Heading lines={["PROFESSIONAL SUMMARY"]} fontScale={fontScale} />
            <InlineEd
              value={summaryText}
              editable={editable}
              multiline
              placeholder="Professional summary..."
              onCommit={(v) => patch({ summary: v })}
              style={{
                marginTop: pt(6.6, fontScale),
                maxWidth: `${resumeBodyMaxW}pt`,
                fontFamily: F_RUBIK,
                fontSize: fs,
                fontWeight: 400,
                lineHeight: lh,
                color: S2_COLORS.ink,
              }}
            />
          </div>
        )}

        {isVisible("experience") && (
          <div>
            <S2Heading lines={["PROFESSIONAL EXPERIENCE"]} fontScale={fontScale} />
            <div style={{ marginTop: pt(isLetter ? 8.3 : 7.6, fontScale) }}>
              {page1Exp.map((exp, idx) => (
                <S2ExperienceItem
                  key={exp.id || `p1-exp-${idx}`}
                  exp={exp}
                  fontScale={p1ExpFontScale}
                  marginBottomPt={idx === page1Exp.length - 1 ? 0 : p1ExpGapPt}
                  bodyMaxW={resumeBodyMaxW}
                  editable={editable}
                  onUpdateExp={(nextExp) => updateExperienceAt(idx, nextExp)}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// =========================================================================
// COVER LETTER (Exact PDF metrics from 04-Cover-Letter A4 & US Letter)
// =========================================================================
export function Series2CoverLetter({
  content,
  style,
  editable = false,
  onContentChange,
}: {
  content: ResumeContent;
  style?: DocumentStyleSettings;
  editable?: boolean;
  onContentChange?: (next: ResumeContent) => void;
}) {
  const c: any = content || {};
  const cl: any = c.coverLetter || {};
  const isLetter = style?.pageSize === "Letter";
  const fontScale = style?.fontScale ? style.fontScale / 100 : 1;
  const rightX = isLetter ? 207.77 : 207.05;
  const rightEdge = isLetter ? 582.88 : 566.68;
  const rightTextW = rightEdge - rightX;
  const coverBodyMaxW = isLetter ? 367.0 : 352.5;
  const lh = pt(13.64, fontScale);
  const fs = pt(9.96, fontScale);

  const patchRoot = (partial: Partial<ResumeContent>) => onContentChange?.({ ...c, ...partial });
  const patchCL = (partial: Record<string, any>) =>
    onContentChange?.({ ...c, coverLetter: { ...cl, ...partial } });

  const dateText = cl.date || "[Date]";
  const reSubject = cl.reSubject || cl.subjectLine || "RE: [Job Title]";
  const recipientName = cl.recipientName || "[Hiring Manager Name]";
  const companyName = cl.companyName || "Company Name";
  const greeting = cl.greeting || cl.salutation || "Dear [Hiring Manager],";

  const userEmail2 = String(c.email || c.personal?.email || "").trim();
  const userPhone2 = String(c.phone || c.personal?.phone || "").trim();
  const isRealEmail2 = Boolean(userEmail2) && userEmail2.toLowerCase() !== "youremail@mail.com";
  const isRealPhone2 = Boolean(userPhone2) && !/^\(555\)[-\s]*555-5555$/.test(userPhone2);
  const subContact2 = (txt: string) => {
    let out = txt;
    if (isRealEmail2) out = out.replace(/youremail@mail\.com/gi, userEmail2);
    if (isRealPhone2) out = out.replace(/\(555\)[-\s]*555-5555/g, userPhone2);
    return out;
  };

  const intro1 = cl.s2Intro1 ?? subContact2(S2_COVER_DEFAULTS.intro1);
  const intro2 = cl.s2Intro2 ?? (cl.bodyParagraph || subContact2(S2_COVER_DEFAULTS.intro2));
  const p1 = cl.s2P1 ?? (cl.openingParagraph || subContact2(S2_COVER_DEFAULTS.p1));
  const bodyIntro = cl.s2BodyIntro ?? subContact2(S2_COVER_DEFAULTS.bodyIntro);
  const highlightsIntro = cl.highlightsIntro || subContact2(S2_COVER_DEFAULTS.highlightsIntro);
  const bullets: string[] =
    Array.isArray(cl.bulletHighlights) && cl.bulletHighlights.length > 0
      ? cl.bulletHighlights
      : Array.isArray(cl.highlights) && cl.highlights.length > 0
      ? cl.highlights
      : S2_COVER_DEFAULTS.bullets;
  const close1 = cl.s2Close1 ?? subContact2(S2_COVER_DEFAULTS.close1);
  const close2 = cl.s2Close2 ?? subContact2(S2_COVER_DEFAULTS.close2);
  const close3 = cl.s2Close3 ?? (cl.closingParagraph || subContact2(S2_COVER_DEFAULTS.close3));
  const close4 = cl.s2Close4 ?? subContact2(S2_COVER_DEFAULTS.close4);
  const signOff = cl.signOff || "Sincerely,";
  const signatureText =
    cl.signatureText ||
    (c.fullName
      ? c.fullName.toLowerCase().replace(/\b\w/g, (ch: string) => ch.toUpperCase())
      : "Jennifer Davis");

  const bodyStyle: React.CSSProperties = {
    fontFamily: F_RUBIK,
    fontSize: fs,
    fontWeight: 400,
    lineHeight: lh,
    color: S2_COLORS.ink,
    margin: 0,
  };

  return (
    <div className="s2-page" style={{ width: "100%", height: "100%", fontFamily: F_RUBIK }}>
      <style dangerouslySetInnerHTML={{ __html: S2_FONT_CSS }} />
      <BulletStylesOnce />
      <S2Header content={c} isLetter={isLetter} fontScale={fontScale} editable={editable} onPatch={patchRoot} />
      <S2ContactBlock content={c} isLetter={isLetter} fontScale={fontScale} editable={editable} onPatch={patchRoot} />

      <div style={{ position: "absolute", left: `${rightX}pt`, top: "126.19pt", width: `${rightTextW}pt` }}>
        <InlineEd value={dateText} editable={editable} onCommit={(v) => patchCL({ date: v })} style={{ ...bodyStyle, textAlign: "right" }} />
        <InlineEd value={reSubject} editable={editable} onCommit={(v) => patchCL({ reSubject: v, subjectLine: v })} style={bodyStyle} />

        <div style={{ width: `${coverBodyMaxW}pt` }}>
        <div style={{ marginTop: pt(13.64, fontScale) }}>
          <InlineEd value={recipientName} editable={editable} onCommit={(v) => patchCL({ recipientName: v })} style={bodyStyle} />
          <InlineEd value={companyName} editable={editable} onCommit={(v) => patchCL({ companyName: v })} style={bodyStyle} />
        </div>

        <InlineEd value={greeting} editable={editable} onCommit={(v) => patchCL({ greeting: v, salutation: v })} style={{ ...bodyStyle, marginTop: pt(27.28, fontScale) }} />

        <InlineEd value={intro1} editable={editable} multiline onCommit={(v) => patchCL({ s2Intro1: v })} style={{ ...bodyStyle, marginTop: pt(13.64, fontScale) }} />
        <InlineEd value={intro2} editable={editable} multiline onCommit={(v) => patchCL({ s2Intro2: v, bodyParagraph: v })} style={bodyStyle} />
        <InlineEd value={p1} editable={editable} multiline onCommit={(v) => patchCL({ s2P1: v, openingParagraph: v })} style={{ ...bodyStyle, marginTop: pt(13.64, fontScale) }} />

        <InlineEd value={bodyIntro} editable={editable} multiline onCommit={(v) => patchCL({ s2BodyIntro: v })} style={{ ...bodyStyle, marginTop: pt(13.64, fontScale) }} />
        <InlineEd value={highlightsIntro} editable={editable} onCommit={(v) => patchCL({ highlightsIntro: v })} style={bodyStyle} />

        <EditableBulletList
          bullets={bullets}
          editable={editable}
          onChange={(next) => patchCL({ bulletHighlights: next, highlights: next })}
          fontFamily={F_RUBIK}
          fontSize={fs}
          lineHeight={lh}
          fontWeight={400}
          color={S2_COLORS.ink}
          marginTop={pt(10.28, fontScale)}
          markerSizePt={10.5 * fontScale}
          ulPaddingLeftPt={29.5}
          liPaddingLeftPt={6.5}
          itemGapPt={0.78 * fontScale}
        />

        <InlineEd value={close1} editable={editable} multiline onCommit={(v) => patchCL({ s2Close1: v })} style={{ ...bodyStyle, marginTop: pt(13.64, fontScale) }} />
        <InlineEd value={close2} editable={editable} multiline onCommit={(v) => patchCL({ s2Close2: v })} style={bodyStyle} />
        <InlineEd value={close3} editable={editable} multiline onCommit={(v) => patchCL({ s2Close3: v, closingParagraph: v })} style={{ ...bodyStyle, marginTop: pt(13.64, fontScale) }} />
        <InlineEd value={close4} editable={editable} multiline onCommit={(v) => patchCL({ s2Close4: v })} style={{ ...bodyStyle, marginTop: pt(13.64, fontScale) }} />

        <InlineEd value={signOff} editable={editable} onCommit={(v) => patchCL({ signOff: v })} style={{ ...bodyStyle, marginTop: pt(13.64, fontScale) }} />
        </div>

        <InlineEd
          value={signatureText}
          editable={editable}
          onCommit={(v) => patchCL({ signatureText: v })}
          style={{
            marginTop: pt(14.15, fontScale),
            fontFamily: F_SCRIPT,
            fontSize: pt(20.04, fontScale),
            fontWeight: 400,
            lineHeight: pt(27.0, fontScale),
            color: S2_COLORS.ink,
          }}
        />
        <InlineEd value={signatureText} editable={editable} onCommit={(v) => patchCL({ signatureText: v })} style={{ ...bodyStyle, marginTop: pt(4.24, fontScale) }} />
      </div>
    </div>
  );
}

// =========================================================================
// REFERENCES (Exact PDF metrics from 05-References A4 & US Letter)
// =========================================================================
export function Series2References({
  content,
  style,
  editable = false,
  onContentChange,
}: {
  content: ResumeContent;
  style?: DocumentStyleSettings;
  editable?: boolean;
  onContentChange?: (next: ResumeContent) => void;
}) {
  const c: any = content || {};
  const isLetter = style?.pageSize === "Letter";
  const fontScale = style?.fontScale ? style.fontScale / 100 : 1;
  const rightX = isLetter ? 207.77 : 207.05;
  const rightEdge = isLetter ? 582.0 : 566.0;
  const lh = pt(13.62, fontScale);
  const fs = pt(9.96, fontScale);

  const patchRoot = (partial: Partial<ResumeContent>) => onContentChange?.({ ...c, ...partial });

  const refs: any[] =
    Array.isArray(c.references) && c.references.length > 0
      ? c.references.slice(0, 4)
      : [
          { id: "rf1", name: "REFERENCE NAME HERE", title: "Job Title", company: "Company or Institution", phone: "(555) 555-5555", email: "reference@mail.com" },
          { id: "rf2", name: "REFERENCE NAME HERE", title: "Job Title", company: "Company or Institution", phone: "(555) 555-5555", email: "reference@mail.com" },
          { id: "rf3", name: "REFERENCE NAME HERE", title: "Job Title", company: "Company or Institution", phone: "(555) 555-5555", email: "reference@mail.com" },
          { id: "rf4", name: "REFERENCE NAME HERE", title: "Job Title", company: "Company or Institution", phone: "(555) 555-5555", email: "reference@mail.com" },
        ];

  const updateRefAt = (idx: number, patchItem: any) => {
    const next = refs.map((r, i) => (i === idx ? { ...r, ...patchItem } : r));
    patchRoot({ references: next });
  };

  return (
    <div className="s2-page" style={{ width: "100%", height: "100%", fontFamily: F_RUBIK }}>
      <style dangerouslySetInnerHTML={{ __html: S2_FONT_CSS }} />
      <S2Header content={c} isLetter={isLetter} fontScale={fontScale} editable={editable} onPatch={patchRoot} />
      <S2ContactBlock content={c} isLetter={isLetter} fontScale={fontScale} editable={editable} onPatch={patchRoot} />

      <div style={{ position: "absolute", left: `${rightX}pt`, top: "126.19pt", width: `${(rightEdge - rightX).toFixed(2)}pt` }}>
        <S2Heading lines={["REFERENCES"]} fontScale={fontScale} />
        <div style={{ marginTop: pt(6.5, fontScale), display: "flex", flexDirection: "column", gap: pt(27.3, fontScale) }}>
          {refs.map((ref, idx) => (
            <div key={ref.id || idx} style={{ fontFamily: F_RUBIK, fontSize: fs, lineHeight: lh, color: S2_COLORS.ink }}>
              <InlineEd
                value={(ref.name || "REFERENCE NAME HERE").toUpperCase()}
                editable={editable}
                onCommit={(v) => updateRefAt(idx, { name: v })}
                style={{ fontWeight: 700, textTransform: "uppercase" }}
              />
              <InlineEd value={ref.title || ref.role || "Job Title"} editable={editable} onCommit={(v) => updateRefAt(idx, { title: v, role: v })} />
              <InlineEd value={ref.company || ref.organization || "Company or Institution"} editable={editable} onCommit={(v) => updateRefAt(idx, { company: v, organization: v })} />
              <InlineEd value={ref.phone || "(555) 555-5555"} editable={editable} onCommit={(v) => updateRefAt(idx, { phone: v })} />
              <InlineEd value={ref.email || "reference@mail.com"} editable={editable} onCommit={(v) => updateRefAt(idx, { email: v })} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
