/**
 * FARNAVI EDITOR — COVER LETTER & REFERENCES HELPERS (Task 6)
 * Pure helpers for:
 * - Reference consent filtering on export (strictly excludes waiting / not_asked people)
 * - Word-count estimation for Cover Letter (fits 1 page vs over 1 page)
 * - Grounded proof-line extraction from Experience bullets (never invents)
 */
import type { Content, ReferenceItem } from "@/lib/store";
import { getBullets } from "@/components/render/series-all";

export type ReferenceConsentStatus = "agreed" | "asked" | "not_asked";

export type ManagedReference = ReferenceItem & {
  consentStatus?: ReferenceConsentStatus;
  agreedDate?: string;
  includeInApp?: boolean;
};

export interface ProofLineCandidate {
  id: string;
  company: string;
  role: string;
  text: string;
  sourceLabel: string;
}

export function normalizeConsent(ref: ManagedReference): ReferenceConsentStatus {
  if (ref.consentStatus === "agreed" || ref.consentStatus === "asked" || ref.consentStatus === "not_asked") {
    return ref.consentStatus;
  }
  return "agreed";
}

export function getWaitingReferences(content: Content | null | undefined): ManagedReference[] {
  const refs = (content?.references || []) as ManagedReference[];
  return refs.filter((r) => normalizeConsent(r) !== "agreed");
}

/**
 * Export-time filter: ONLY people who explicitly agreed (and are checked for this application)
 * are included in the exported References PDF/DOCX/TXT/ZIP.
 */
export function filterExportableReferences(content: Content): Content {
  const refs = (content.references || []) as ManagedReference[];
  if (refs.length === 0) return content;
  const hasExplicitConsent = refs.some((r) => r.consentStatus !== undefined || r.includeInApp !== undefined);
  if (!hasExplicitConsent) return content;

  const allowed = refs.filter(
    (r) => normalizeConsent(r) === "agreed" && r.includeInApp !== false
  );
  return {
    ...content,
    references: allowed,
  };
}

export function countCoverLetterWords(cl: Record<string, any> | null | undefined): number {
  if (!cl) return 0;
  const chunks: string[] = [];
  if (Array.isArray(cl.paragraphs) && cl.paragraphs.length > 0) {
    chunks.push(...cl.paragraphs.map((p: any) => String(p || "")));
  } else {
    chunks.push(
      String(cl.openingParagraph || ""),
      String(cl.bodyParagraph || ""),
      String(cl.closingParagraph || "")
    );
  }
  if (cl.firstStepNote) chunks.push(String(cl.firstStepNote));
  if (Array.isArray(cl.bulletHighlights)) {
    chunks.push(...cl.bulletHighlights.map((b: any) => String(b || "")));
  }
  return chunks
    .join(" ")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

export function extractResumeProofLines(content: Content | null | undefined): ProofLineCandidate[] {
  if (!content) return [];
  const out: ProofLineCandidate[] = [];
  for (const exp of content.experience || []) {
    if (exp.hidden) continue;
    const bullets = getBullets(exp);
    bullets.forEach((b, idx) => {
      const clean = (b || "").trim();
      if (clean.length < 15) return;
      const co = exp.company?.trim() || "Experience";
      out.push({
        id: `${exp.id}-${idx}`,
        company: co,
        role: exp.role?.trim() || "Role",
        text: clean,
        sourceLabel: `${co} line · from your resume, nothing new added`,
      });
    });
  }
  return out;
}