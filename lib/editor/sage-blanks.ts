/**
 * FARNAVI EDITOR — SAGE BLANKS GUARD (Task 4)
 * Pure helpers to locate unfilled Sage placeholders ([__%], [__], [___])
 * and optionally strip those lines at export time ("Export without that line")
 * without silently mutating the user's saved draft.
 */
import type { Content } from "@/lib/store";
import { getBullets } from "@/components/render/series-all";

export const SAGE_BLANK_PATTERN = /\[_{2,}[^\]]*\]/;
export const SAGE_BLANK_PATTERN_GLOBAL = /\[_{2,}[^\]]*\]/g;

export interface UnfilledBlankItem {
  id: string;
  section: string;
  sectionLabel: string;
  token: string;
  linePreview: string;
  expId?: string;
  bulletIndex?: number;
}

export function hasUnfilledBlank(text?: string | null): boolean {
  if (!text) return false;
  return SAGE_BLANK_PATTERN.test(text);
}

export function findUnfilledBlanks(content: Content | null | undefined): UnfilledBlankItem[] {
  if (!content) return [];
  const items: UnfilledBlankItem[] = [];

  if (hasUnfilledBlank(content.summary)) {
    const match = content.summary.match(SAGE_BLANK_PATTERN);
    items.push({
      id: "summary-blank",
      section: "summary",
      sectionLabel: "Summary",
      token: match?.[0] || "[__%]",
      linePreview: content.summary.trim(),
    });
  }

  for (const exp of content.experience || []) {
    if (exp.hidden) continue;
    if (hasUnfilledBlank(exp.overview)) {
      const match = (exp.overview || "").match(SAGE_BLANK_PATTERN);
      items.push({
        id: `exp-ov-${exp.id}`,
        section: "experience",
        sectionLabel: `${exp.company || exp.role || "Experience"} · Intro`,
        token: match?.[0] || "[__%]",
        linePreview: (exp.overview || "").trim(),
        expId: exp.id,
      });
    }
    const bullets = getBullets(exp);
    bullets.forEach((b, idx) => {
      if (hasUnfilledBlank(b)) {
        const match = b.match(SAGE_BLANK_PATTERN);
        items.push({
          id: `exp-${exp.id}-${idx}`,
          section: "experience",
          sectionLabel: `${exp.company || exp.role || "Experience"} · Line ${idx + 1}`,
          token: match?.[0] || "[__%]",
          linePreview: b.trim(),
          expId: exp.id,
          bulletIndex: idx,
        });
      }
    });
  }

  for (const [secName, text] of Object.entries(content.extraDetails || {})) {
    if (hasUnfilledBlank(text)) {
      const lines = (text || "").split("\n");
      lines.forEach((line, idx) => {
        if (hasUnfilledBlank(line)) {
          const match = line.match(SAGE_BLANK_PATTERN);
          items.push({
            id: `extra-${secName}-${idx}`,
            section: `extra:${secName}`,
            sectionLabel: secName,
            token: match?.[0] || "[__%]",
            linePreview: line.trim(),
          });
        }
      });
    }
  }

  if (hasUnfilledBlank(content.letter?.body)) {
    const match = content.letter.body.match(SAGE_BLANK_PATTERN);
    items.push({
      id: "cover-blank",
      section: "cover",
      sectionLabel: "Cover letter",
      token: match?.[0] || "[__%]",
      linePreview: content.letter.body.trim(),
    });
  }

  return items;
}

/**
 * Returns a clean cloned Content with any lines containing unfilled blanks removed
 * for the "Export without that line" escape hatch. Never modifies the live draft.
 */
export function stripLinesWithBlanks(content: Content): Content {
  const next: Content = JSON.parse(JSON.stringify(content));

  if (hasUnfilledBlank(next.summary)) {
    next.summary = next.summary
      .split(/(?<=[.!?])\s+/)
      .filter((s) => !hasUnfilledBlank(s))
      .join(" ")
      .trim();
  }

  next.experience = (next.experience || []).map((exp) => {
    const cleanBullets = getBullets(exp).filter((b) => !hasUnfilledBlank(b));
    return {
      ...exp,
      overview: hasUnfilledBlank(exp.overview) ? "" : exp.overview,
      bullets: cleanBullets,
      description: cleanBullets.map((b) => `\u2022 ${b}`).join("\n"),
    };
  });

  if (next.extraDetails) {
    const cleanDetails: Record<string, string> = {};
    for (const [k, v] of Object.entries(next.extraDetails)) {
      cleanDetails[k] = (v || "")
        .split("\n")
        .filter((l) => !hasUnfilledBlank(l))
        .join("\n");
    }
    next.extraDetails = cleanDetails;
  }

  if (next.letter && hasUnfilledBlank(next.letter.body)) {
    next.letter = {
      ...next.letter,
      body: next.letter.body
        .split("\n")
        .filter((l) => !hasUnfilledBlank(l))
        .join("\n"),
    };
  }

  return next;
}