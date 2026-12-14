/**
 * FARNAVI EDITOR — LIVE MULTI-PAGE FIT & OVERFLOW ESTIMATOR (Task 5)
 * Client-safe estimator aligned with lib/server/smart-fit.ts.
 * Computes live overflow lines, page 2 fill fraction, and a concrete
 * non-destructive Sage cut suggestion (never deletes content automatically).
 */
import type { Content } from "@/lib/store";
import { getBullets } from "@/components/render/series-all";

export const MIN_SAFE_FONT_PT = 9;

const TWO_COL_SERIES = new Set(["2", "3", "4", "22", "24"]);

export interface LivePageFitInfo {
  fillPercent: number;
  overflowLines: number;
  page2FractionLabel: string | null;
  statusText: string;
  isOverflowing: boolean;
  recommendedPages: 1 | 2 | 3;
  fitActionTarget: 1 | 2 | null;
  sageCutSuggestion: {
    roleId: string;
    company: string;
    bulletCountToHide: number;
    text: string;
  } | null;
}

function countWords(text: string): number {
  return (text || "").trim().split(/\s+/).filter(Boolean).length;
}

export function estimateLivePageFit(
  content: Content | null | undefined,
  seriesId: string,
  pageSize: "A4" | "Letter",
  targetPages: 1 | 2 | 3
): LivePageFitInfo {
  const c = content || ({} as Content);
  const isTwoCol = TWO_COL_SERIES.has(String(seriesId || "11"));
  const isLetter = pageSize === "Letter";
  const experience = (c.experience || []).filter((e) => !e?.hidden);
  const education = c.education || [];
  const skills = c.skills || [];
  const techSkills = c.technicalSkills || [];
  const certs = c.certifications || [];

  let bulletCount = 0;
  let expWords = 0;
  for (const e of experience) {
    const bl = getBullets(e);
    bulletCount += bl.length;
    expWords += countWords(`${e.role || ""} ${e.company || ""} ${e.overview || ""} ${bl.join(" ")}`);
  }

  const summaryWords = countWords(c.summary || "");
  const extraWords = Object.values(c.extraDetails || {}).reduce((acc, v) => acc + countWords(v || ""), 0);
  const skillCount = skills.length + techSkills.length;
  const wordCount = summaryWords + expWords + extraWords + education.length * 14 + skillCount * 2 + certs.length * 10;

  const baseCapacityPerPage = (isTwoCol ? 540 : 490) * (isLetter ? 0.94 : 1.0);
  const effectiveLoad = wordCount + experience.length * 22 + bulletCount * 6;
  const rawFillRatio = effectiveLoad / (baseCapacityPerPage * targetPages);
  const fillPercent = Math.round(rawFillRatio * 100);

  const recommendedPages: 1 | 2 | 3 =
    effectiveLoad <= baseCapacityPerPage * 1.08
      ? 1
      : effectiveLoad <= baseCapacityPerPage * 2.08
        ? 2
        : 3;

  const isOverflowing = rawFillRatio > 1.03;
  const overflowLines = isOverflowing
    ? Math.max(1, Math.min(28, Math.round((rawFillRatio - 1) * 44)))
    : 0;

  let page2FractionLabel: string | null = null;
  if (targetPages >= 2 && !isOverflowing) {
    const p2Ratio = Math.max(0.1, Math.min(1, (effectiveLoad - baseCapacityPerPage) / baseCapacityPerPage));
    if (p2Ratio < 0.4) page2FractionLabel = "Page 2 is \u2153 full";
    else if (p2Ratio < 0.78) page2FractionLabel = "Page 2 is \u2154 full";
    else page2FractionLabel = "Page 2 is nearly full";
  }

  let statusText = `Fits on ${targetPages} ${targetPages === 1 ? "page" : "pages"}`;
  if (isOverflowing) {
    statusText = `Page ${targetPages} runs over by ${overflowLines} ${overflowLines === 1 ? "line" : "lines"}`;
  } else if (page2FractionLabel) {
    statusText = page2FractionLabel;
  }

  // Fit button suggestion: offer Fit to 1 page when on 2p (or overflowing 1p), or Fit to 2 pages when overflowing 2p
  const fitActionTarget: 1 | 2 | null =
    targetPages === 1 && isOverflowing
      ? 1
      : targetPages >= 2
        ? 1
        : null;

  // Concrete non-destructive Sage cut suggestion on oldest role with >= 2 bullets
  let sageCutSuggestion: LivePageFitInfo["sageCutSuggestion"] = null;
  if (experience.length > 0) {
    const reversed = [...experience].reverse();
    const oldestWithBullets = reversed.find((r) => getBullets(r).length >= 2);
    if (oldestWithBullets) {
      const blCount = getBullets(oldestWithBullets).length;
      const toHide = Math.min(2, blCount - 1);
      const co = oldestWithBullets.company || oldestWithBullets.role || "your oldest role";
      sageCutSuggestion = {
        roleId: oldestWithBullets.id,
        company: co,
        bulletCountToHide: toHide,
        text: `To fit 1 page: hide ${toHide} oldest ${toHide === 1 ? "line" : "lines"} at ${co} and use compact spacing. Text stays 10 pt.`,
      };
    }
  }

  return {
    fillPercent,
    overflowLines,
    page2FractionLabel,
    statusText,
    isOverflowing,
    recommendedPages,
    fitActionTarget,
    sageCutSuggestion,
  };
}