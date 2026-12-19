export type ResumeDateFormat = "Jan YYYY" | "MM/YYYY" | "January YYYY" | "YYYY";

export interface DateFormatOption {
  value: ResumeDateFormat;
  label: string;
  example: string;
}

export const DATE_FORMAT_OPTIONS: ReadonlyArray<DateFormatOption> = [
  { value: "Jan YYYY", label: "Jan 2026", example: "Jan 2026" },
  { value: "MM/YYYY", label: "01/2026", example: "01/2026" },
  { value: "January YYYY", label: "January 2026", example: "January 2026" },
  { value: "YYYY", label: "2026", example: "2026" },
];

const SHORT_MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
] as const;

const LONG_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
] as const;

const MONTH_LOOKUP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const PREFIX_RE = /^(Expected|Est\.?|Estimated|Anticipated|Graduating|Since|From|c\.?)\s+/i;
const KEYWORD_RE = /^(present|current|now|ongoing|today)$/i;
const RANGE_SPLIT_RE = /\s*(?:\u2013|\u2014)\s*|\s+-\s+|\s+to\s+|(?<=\d{4})-(?=\d{4}|present|current|now)/i;

interface ParsedDateToken {
  prefix: string;
  year: number;
  month: number | null;
}

function parseSingleDate(token: string): ParsedDateToken | null {
  const trimmed = token.trim();
  if (!trimmed || KEYWORD_RE.test(trimmed)) return null;

  let prefix = "";
  let body = trimmed;
  const prefMatch = trimmed.match(PREFIX_RE);
  if (prefMatch) {
    prefix = prefMatch[0];
    body = trimmed.slice(prefix.length).trim();
  }
  if (!body || KEYWORD_RE.test(body)) return null;

  const yearOnly = body.match(/^(\d{4})$/);
  if (yearOnly) {
    return { prefix, year: Number(yearOnly[1]), month: null };
  }

  const mmYyyy = body.match(/^(\d{1,2})\/(\d{4})$/);
  if (mmYyyy) {
    const m = Number(mmYyyy[1]);
    if (m >= 1 && m <= 12) return { prefix, year: Number(mmYyyy[2]), month: m };
    return null;
  }

  const yyyyMm = body.match(/^(\d{4})[-/](\d{1,2})$/);
  if (yyyyMm) {
    const m = Number(yyyyMm[2]);
    if (m >= 1 && m <= 12) return { prefix, year: Number(yyyyMm[1]), month: m };
    return null;
  }

  const wordMonth = body.match(/^([A-Za-z]+\.?)\s*,?\s*(\d{4})$/);
  if (wordMonth) {
    const key = wordMonth[1].replace(/\.$/, "").toLowerCase();
    const m = MONTH_LOOKUP[key];
    if (m) return { prefix, year: Number(wordMonth[2]), month: m };
  }

  return null;
}

function renderParsedDate(parsed: ParsedDateToken, format: ResumeDateFormat): string {
  const { prefix, year, month } = parsed;
  if (month === null || format === "YYYY") {
    return `${prefix}${year}`;
  }
  if (format === "MM/YYYY") {
    return `${prefix}${String(month).padStart(2, "0")}/${year}`;
  }
  if (format === "January YYYY") {
    return `${prefix}${LONG_MONTHS[month - 1]} ${year}`;
  }
  return `${prefix}${SHORT_MONTHS[month - 1]} ${year}`;
}

export function formatPeriodString(rawPeriod: string, format: ResumeDateFormat): string {
  if (typeof rawPeriod !== "string") return "";
  const trimmed = rawPeriod.trim();
  if (!trimmed) return "";

  const parts = trimmed.split(RANGE_SPLIT_RE);
  if (parts.length === 2) {
    const left = parseSingleDate(parts[0]);
    const right = parseSingleDate(parts[1]);
    if (!left && !right) return rawPeriod;
    const leftStr = left ? renderParsedDate(left, format) : parts[0].trim();
    const rightStr = right ? renderParsedDate(right, format) : parts[1].trim();
    return `${leftStr} \u2013 ${rightStr}`;
  }

  const single = parseSingleDate(trimmed);
  return single ? renderParsedDate(single, format) : rawPeriod;
}

export function getReverseChronologicalYears(
  maxYear?: number,
  minYear = 1970
): number[] {
  const currentYear = new Date().getFullYear();
  const end =
    typeof maxYear === "number" && Number.isFinite(maxYear)
      ? Math.floor(maxYear)
      : currentYear;
  const start =
    typeof minYear === "number" && Number.isFinite(minYear)
      ? Math.floor(minYear)
      : 1970;
  if (end < start) return [end];
  const years: number[] = [];
  for (let y = end; y >= start; y -= 1) {
    years.push(y);
  }
  return years;
}

export const FONT_EQUIVALENT_HINTS: Record<string, string> = {
  merriweather: "similar to Georgia",
  "playfair display": "similar to Georgia / Didot",
  inter: "similar to Calibri / Arial",
  poppins: "similar to Avenir",
  "work sans": "similar to Helvetica",
  "libre baskerville": "similar to Times New Roman",
  lato: "similar to Calibri / Arial",
  "source sans 3": "similar to Calibri / Arial",
  manrope: "similar to Helvetica / Arial",
  "dm sans": "similar to Helvetica / Arial",
  montserrat: "similar to Century Gothic / Avenir",
  "plus jakarta sans": "similar to Helvetica / Calibri",
  raleway: "similar to Century Gothic",
  "open sans": "similar to Calibri / Arial",
  roboto: "similar to Arial / Helvetica",
  rubik: "similar to Calibri / Helvetica",
  nunito: "similar to Calibri / Trebuchet MS",
  "pt serif": "similar to Times New Roman / Georgia",
  "eb garamond": "similar to Garamond / Times New Roman",
  "crimson pro": "similar to Georgia / Garamond",
  lora: "similar to Georgia",
  calibri: "similar to Arial / Inter",
  georgia: "similar to Merriweather",
  arial: "similar to Helvetica / Inter",
  helvetica: "similar to Arial / Work Sans",
  "times new roman": "similar to Libre Baskerville",
};

export function getFontEquivalentHint(fontName: string): string {
  const clean = String(fontName || "")
    .replace(/\s+\d+pt\b/gi, "")
    .replace(/\s+(light|regular|medium|semibold|bold|italic)\b/gi, "")
    .trim()
    .toLowerCase();
  if (clean && FONT_EQUIVALENT_HINTS[clean]) {
    return FONT_EQUIVALENT_HINTS[clean];
  }
  return "similar to Arial / Georgia (ATS-safe)";
}