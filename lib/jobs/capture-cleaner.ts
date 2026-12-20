export const CAPTURE_TAILOR_HANDOFF_KEY = "farnavi:capture-tailor-handoff";
export const CAPTURE_MAX_TEXT_LENGTH = 12_000;
export const CAPTURE_BOOKMARKLET_TEXT_LENGTH = 3_200;
export const CAPTURE_TRACKER_URL_MAX_LENGTH = 500;
export const CAPTURE_TRACKER_NOTES_MAX_LENGTH = 5_000;

export interface CapturedJobMeta {
  title: string;
  company: string;
  location: string;
  cleanedText: string;
  url: string | null;
}

export interface CaptureTailorHandoff {
  title: string;
  company: string;
  jd: string;
  url?: string;
  capturedAt?: string;
}

const DEFAULT_BOOKMARKLET_ORIGIN = "https://www.farnavi.com";

const BOILERPLATE_LINES = new Set([
  "accept all cookies",
  "accept cookies",
  "accept all",
  "reject all",
  "reject all cookies",
  "reject non-essential",
  "manage cookies",
  "manage cookie preferences",
  "cookie preferences",
  "cookie settings",
  "sign in to save",
  "sign in to apply",
  "sign in",
  "log in to apply",
  "log in",
  "join now",
  "join or sign in",
  "forgot password?",
  "report this job",
  "report job",
  "flag this job",
  "save job",
  "save",
  "saved",
  "share",
  "show more",
  "show less",
  "see more",
  "see less",
  "easy apply",
  "apply now",
  "apply on company site",
  "quick apply",
  "skip to main content",
  "skip to content",
  "back to search results",
  "show more options",
]);

const BOARD_SUFFIX_RE =
  /\s*(?:\||—|–|-)\s*(?:linkedin(?:\s+jobs)?|indeed(?:\.com)?|glassdoor|greenhouse|lever|ashby|workday|wellfound|angel\.?co|ziprecruiter|built\s*in|monster|dice|simplyhired|careerbuilder|hired|otta|jobs|careers)\s*$/i;

function decodeSafeEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&ndash;/gi, "–")
    .replace(/&mdash;/gi, "—");
}

function stripInlineHtml(raw: unknown, maxLen: number): string {
  if (typeof raw !== "string") return "";
  const noBlocks = raw
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, " ")
    .replace(/<(?:script|style)\b[^>]*>[\s\S]*$/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<[^>]*>/g, " ");
  return decodeSafeEntities(noBlocks)
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

/**
 * Strictly permits only http: and https: URLs.
 * Rejects javascript:, data:, vbscript:, file:, control chars, and invalid URLs.
 */
export function normalizeCapturedUrl(raw: string): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || /[\u0000-\u001f\u007f]/.test(trimmed)) return null;
  if (/^(?:javascript|data|vbscript|file):/i.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (!parsed.hostname) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Canonical comparison key for duplicate-URL detection (ignores hash and trailing slash).
 */
export function canonicalCapturedUrlKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const normalized = normalizeCapturedUrl(raw);
  if (!normalized) return null;
  try {
    const u = new URL(normalized);
    u.hash = "";
    const pathname = u.pathname.length > 1 ? u.pathname.replace(/\/+$/, "") : u.pathname;
    return `${u.protocol.toLowerCase()}//${u.host.toLowerCase()}${pathname}${u.search}`;
  } catch {
    return null;
  }
}

/**
 * Returns a tracker-safe URL within CreateTrackSchema's 500-char limit.
 */
export function toTrackerSafeUrl(raw: string | null | undefined): string {
  if (!raw) return "";
  const normalized = normalizeCapturedUrl(raw);
  if (!normalized) return "";
  if (normalized.length <= CAPTURE_TRACKER_URL_MAX_LENGTH) return normalized;
  try {
    const u = new URL(normalized);
    const stripped = `${u.origin}${u.pathname}`;
    return stripped.length <= CAPTURE_TRACKER_URL_MAX_LENGTH ? stripped : "";
  } catch {
    return "";
  }
}

/**
 * Strips scripts/styles/HTML tags safely, removes common job-board boilerplate lines,
 * collapses excessive whitespace, and caps output at 12,000 characters.
 */
export function cleanCapturedJobText(raw: string): string {
  if (typeof raw !== "string" || !raw) return "";
  const bounded = raw.length > 200_000 ? raw.slice(0, 200_000) : raw;
  const withoutScripts = bounded
    .replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, "\n")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, "\n")
    .replace(/<(?:script|style)\b[^>]*>[\s\S]*$/gi, "\n")
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript\s*>/gi, "\n")
    .replace(/<!--[\s\S]*?-->/g, " ");

  const withBreaks = withoutScripts
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(?:p|div|li|tr|h[1-6]|section|article|header|footer|blockquote)>/gi, "\n")
    .replace(/<[^>]*>/g, " ");

  const decoded = decodeSafeEntities(withBreaks)
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "");

  const keptLines: string[] = [];
  for (const rawLine of decoded.split("\n")) {
    const line = rawLine.replace(/[ \t\f\v]+/g, " ").trim();
    if (!line) {
      keptLines.push("");
      continue;
    }
    if (BOILERPLATE_LINES.has(line.toLowerCase())) continue;
    keptLines.push(line);
  }

  return keptLines
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, CAPTURE_MAX_TEXT_LENGTH);
}

function inferCompanyFromUrl(normalizedUrl: string | null): string {
  if (!normalizedUrl) return "";
  try {
    const u = new URL(normalizedUrl);
    const host = u.hostname.toLowerCase();
    const parts = u.pathname.split("/").filter(Boolean);
    if (
      (host === "boards.greenhouse.io" ||
        host === "job-boards.greenhouse.io" ||
        host === "jobs.lever.co" ||
        host === "jobs.ashbyhq.com") &&
      parts[0]
    ) {
      return parts[0]
        .replace(/[-_]+/g, " ")
        .replace(/\b\w/g, (ch) => ch.toUpperCase())
        .slice(0, 120);
    }
  } catch {
    return "";
  }
  return "";
}

function inferLocationFromText(cleanedText: string): string {
  if (!cleanedText) return "";
  const lines = cleanedText.split("\n").slice(0, 8);
  for (const line of lines) {
    const m = line.match(/^location\s*:\s*(.+)$/i);
    if (m && m[1]?.trim()) return m[1].trim().slice(0, 160);
  }
  return "";
}

/**
 * Deterministically infers title, company, location, cleanedText, and normalized URL
 * from job-board <title> patterns without requiring an LLM call.
 */
export function extractQuickJobMeta(input: {
  url?: string;
  title?: string;
  text?: string;
}): CapturedJobMeta {
  const url = typeof input?.url === "string" ? normalizeCapturedUrl(input.url) : null;
  const cleanedText = cleanCapturedJobText(typeof input?.text === "string" ? input.text : "");

  let rawTitle = stripInlineHtml(input?.title || "", 320);
  // Strip leading browser notification badge counts such as "(2) "
  rawTitle = rawTitle.replace(/^\(\d+\)\s+/, "").trim();
  // Strip trailing board suffixes (e.g. "| LinkedIn", "— Greenhouse")
  for (let i = 0; i < 3; i++) {
    const next = rawTitle.replace(BOARD_SUFFIX_RE, "").trim();
    if (next === rawTitle) break;
    rawTitle = next;
  }
  // Strip Greenhouse prefix "Job Application for ..."
  rawTitle = rawTitle.replace(/^job\s+application\s+for\s+/i, "").trim();

  let title = rawTitle;
  let company = "";
  let location = "";

  const atMatch = rawTitle.match(/^(.+?)\s+at\s+(.+)$/i);
  if (atMatch && atMatch[1].trim() && atMatch[2].trim()) {
    title = atMatch[1].trim();
    const rightParts = atMatch[2].split(/\s+(?:-|\||—|–)\s+/).map((s) => s.trim()).filter(Boolean);
    company = rightParts[0] || atMatch[2].trim();
    if (rightParts.length >= 2) location = rightParts[1];
  } else if (rawTitle.includes(" | ")) {
    const parts = rawTitle.split(/\s+\|\s+/).map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
      title = parts[0];
      company = parts[1];
      if (parts.length >= 3) location = parts[2];
    }
  } else if (/\s+(?:-|—|–)\s+/.test(rawTitle)) {
    const parts = rawTitle.split(/\s+(?:-|—|–)\s+/).map((s) => s.trim()).filter(Boolean);
    if (parts.length >= 2) {
      title = parts[0];
      company = parts[1];
      if (parts.length >= 3) location = parts[2];
    }
  }

  if (!company) company = inferCompanyFromUrl(url);
  if (!location) location = inferLocationFromText(cleanedText);

  return {
    title: title.slice(0, 200),
    company: company.slice(0, 200),
    location: location.slice(0, 160),
    cleanedText,
    url,
  };
}

/**
 * Generates a compact, self-contained, zero-external-script javascript: bookmarklet
 * opening ${safeOrigin}/capture?url=...&title=...&text=... in a new tab.
 */
export function buildJobCaptureBookmarklet(origin: string): string {
  let safeOrigin = DEFAULT_BOOKMARKLET_ORIGIN;
  const normalized = normalizeCapturedUrl(origin);
  if (normalized) {
    try {
      safeOrigin = new URL(normalized).origin;
    } catch {
      safeOrigin = DEFAULT_BOOKMARKLET_ORIGIN;
    }
  }
  const target = `${safeOrigin}/capture`;
  const cap = CAPTURE_BOOKMARKLET_TEXT_LENGTH;
  return (
    `javascript:(function(){` +
    `var s=(window.getSelection&&window.getSelection().toString())||(document.body&&document.body.innerText)||"";` +
    `s=s.trim().slice(0,${cap});` +
    `var u=${JSON.stringify(target)}+"?url="+encodeURIComponent(location.href)+` +
    `"&title="+encodeURIComponent((document.title||"").slice(0,300))+` +
    `"&text="+encodeURIComponent(s);` +
    `window.open(u,"_blank","noopener,noreferrer");` +
    `})();`
  );
}

/**
 * Safely parses and sanitizes the one-shot sessionStorage handoff payload.
 * Returns null on missing, oversized, or corrupt JSON without throwing.
 */
export function parseCaptureTailorHandoff(raw: string | null | undefined): CaptureTailorHandoff | null {
  if (typeof raw !== "string" || !raw || raw.length > 40_000) return null;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const obj = parsed as Record<string, unknown>;
    const title = stripInlineHtml(obj.title, 200);
    const company = stripInlineHtml(obj.company, 200);
    const jd = cleanCapturedJobText(typeof obj.jd === "string" ? obj.jd : "");
    if (!title && !company && !jd) return null;
    const url = typeof obj.url === "string" ? normalizeCapturedUrl(obj.url) || undefined : undefined;
    const capturedAt = typeof obj.capturedAt === "string" ? obj.capturedAt.slice(0, 64) : undefined;
    return { title, company, jd, ...(url ? { url } : {}), ...(capturedAt ? { capturedAt } : {}) };
  } catch {
    return null;
  }
}
