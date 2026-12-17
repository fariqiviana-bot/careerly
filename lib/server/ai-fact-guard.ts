export const BANNED_AI_CLICHES_RULE =
  "STYLE RULE: Write in plain, concrete human prose. NEVER use overused AI resume cliches such as spearheaded, spearheading, leveraging, leveraged, utilizing, utilized, orchestrated, delved into, tapestry of, testament to, synergy, synergistic, proven track record of, proven ability to, results-focused, results-driven, impact-driven, fast-paced environments, game-changing, transformative, or thrive in collaborative environments. Prefer crisp direct verbs like led, built, cut, shipped, grew, designed, and reduced.";

export interface FactCheckResult {
  text: string;
  unverifiedMetricsFound: string[];
  clichesReplaced: string[];
  hadHallucinatedMetrics: boolean;
}

export interface AggregatedFactCheck {
  unverifiedMetricsQuarantined: string[];
  clichesCleaned: string[];
}

const UNIT_MULT: Record<string, number> = {
  k: 1_000,
  thousand: 1_000,
  m: 1_000_000,
  million: 1_000_000,
  b: 1_000_000_000,
  billion: 1_000_000_000,
};

function stripTrailingZeros(n: number): string {
  if (!Number.isFinite(n)) return "";
  if (Math.abs(n - Math.round(n)) < 1e-9) return String(Math.round(n));
  return String(Number(n.toFixed(4)));
}

function addNumberForms(set: Set<string>, rawNum: string, rawSuffix?: string, prefix = ""): void {
  const cleanNum = rawNum.replace(/,/g, "").trim();
  const base = Number(cleanNum);
  if (!Number.isFinite(base)) return;

  const baseStr = stripTrailingZeros(base);
  const suf = (rawSuffix || "").trim().toLowerCase();
  const mult = suf ? UNIT_MULT[suf] : undefined;

  if (mult) {
    const shortUnit = suf[0]; // k | m | b
    set.add(`${prefix}${baseStr}${shortUnit}`);
    const expanded = base * mult;
    const expandedStr = stripTrailingZeros(expanded);
    if (expandedStr) set.add(`${prefix}${expandedStr}`);
    if (prefix) {
      set.add(`${baseStr}${shortUnit}`);
      if (expandedStr) set.add(expandedStr);
    }
  } else {
    set.add(`${prefix}${baseStr}`);
    if (prefix) set.add(baseStr);
    if (base >= 1_000_000_000) {
      const scaled = stripTrailingZeros(base / 1_000_000_000);
      set.add(`${prefix}${scaled}b`);
      if (prefix) set.add(`${scaled}b`);
    } else if (base >= 1_000_000) {
      const scaled = stripTrailingZeros(base / 1_000_000);
      set.add(`${prefix}${scaled}m`);
      if (prefix) set.add(`${scaled}m`);
    } else if (base >= 1_000 && base % 100 === 0) {
      const scaled = stripTrailingZeros(base / 1_000);
      set.add(`${prefix}${scaled}k`);
      if (prefix) set.add(`${scaled}k`);
    }
  }
}

export function extractNumericFactTokens(sourceText: string): Set<string> {
  const tokens = new Set<string>();
  const text = String(sourceText || "");
  if (!text.trim()) return tokens;

  // 1. Percentages (e.g. 40%, 99.9%, 40 percent)
  const pctRe = /(?<![A-Za-z0-9_])(\d+(?:,\d{3})*(?:\.\d+)?)\s*(%|percent\b)/gi;
  for (const m of text.matchAll(pctRe)) {
    const n = Number(m[1].replace(/,/g, ""));
    if (Number.isFinite(n)) tokens.add(`${stripTrailingZeros(n)}%`);
  }

  // 2. Currency figures (e.g. $2M, $2,000,000, $450k, USD 500k)
  const curRe =
    /(?<![A-Za-z0-9_])(?:(?:USD|EUR|GBP|CAD|AUD)\s*[$]?|[$])\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k|m|b|thousand|million|billion)?\b\+?/gi;
  for (const m of text.matchAll(curRe)) {
    addNumberForms(tokens, m[1], m[2], "$");
  }

  // 3. Multipliers (e.g. 3x, 2.5x)
  const multRe = /(?<![A-Za-z0-9_])(\d+(?:\.\d+)?)\s*x(?![A-Za-z0-9_])/gi;
  for (const m of text.matchAll(multRe)) {
    const n = Number(m[1]);
    if (Number.isFinite(n)) tokens.add(`${stripTrailingZeros(n)}x`);
  }

  // 4. Standalone / scaled numbers (e.g. 15, 50k, 2.5m, 2024, 10+), excluding bare %/x prefixes
  const numRe =
    /(?<![A-Za-z0-9_$.])(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k|m|b|thousand|million|billion)?(?![A-Za-z0-9_%.x])/gi;
  for (const m of text.matchAll(numRe)) {
    addNumberForms(tokens, m[1], m[2], "");
  }

  return tokens;
}

const SCALE_NOUNS = [
  "engineers?",
  "developers?",
  "designers?",
  "analysts?",
  "managers?",
  "members?",
  "reports?",
  "people",
  "employees?",
  "staff",
  "clients?",
  "customers?",
  "users?",
  "accounts?",
  "stakeholders?",
  "projects?",
  "initiatives?",
  "deliverables?",
  "products?",
  "features?",
  "services?",
  "systems?",
  "microservices?",
  "pipelines?",
  "applications?",
  "apps?",
  "platforms?",
  "deployments?",
  "releases?",
  "teams?",
  "departments?",
  "squads?",
  "orgs?",
  "organizations?",
  "tickets?",
  "issues?",
  "bugs?",
  "incidents?",
  "requests?",
  "transactions?",
  "orders?",
  "campaigns?",
  "markets?",
  "countries?",
  "regions?",
  "cities",
  "offices",
  "locations?",
  "stores?",
  "warehouses?",
  "partners?",
  "vendors?",
  "suppliers?",
  "enterprises?",
  "companies",
  "brands?",
  "minutes?",
  "mins?",
  "hours?",
  "hrs?",
  "days?",
  "weeks?",
  "months?",
  "quarters?",
  "years?",
  "yrs?",
].join("|");

const SCALE_MODIFIERS = [
  "cross-functional",
  "enterprise",
  "global",
  "active",
  "monthly",
  "daily",
  "annual",
  "new",
  "key",
  "priority",
  "direct",
  "senior",
  "junior",
  "full-time",
  "remote",
  "core",
  "production",
  "unique",
  "paying",
  "internal",
  "external",
].join("|");

const NON_METRIC_PREFIX_RE =
  /\b(?:iso|soc|tier|phase|level|stage|step|version|v|http|https|tls|ssl|oauth|web|react|vue|node|python|java|es|series|quarter|q|fy|p|l)\s*$/i;

const CLICHE_RULES: Array<{ pattern: RegExp; replacement: string }> = [
  {
    pattern: /\bthrive in collaborative environments\b/gi,
    replacement: "work closely with cross-functional teams",
  },
  { pattern: /\bproven track record of\b/gi, replacement: "experience" },
  { pattern: /\bproven ability to\b/gi, replacement: "experience" },
  { pattern: /\bfast-paced environments\b/gi, replacement: "high-velocity teams" },
  { pattern: /\bresults-(?:focused|driven)\b/gi, replacement: "focused" },
  { pattern: /\bimpact-driven\b/gi, replacement: "focused" },
  { pattern: /\bgame-changing\b/gi, replacement: "high-impact" },
  { pattern: /\btransformative\b/gi, replacement: "high-impact" },
  { pattern: /\bdelved into\b/gi, replacement: "analyzed" },
  { pattern: /\btapestry of\b/gi, replacement: "range of" },
  { pattern: /\btestament to\b/gi, replacement: "evidence of" },
  { pattern: /\bspearheading\b/gi, replacement: "leading" },
  { pattern: /\bspearheaded\b/gi, replacement: "led" },
  { pattern: /\bleveraging\b/gi, replacement: "using" },
  { pattern: /\bleveraged\b/gi, replacement: "used" },
  { pattern: /\butilizing\b/gi, replacement: "using" },
  { pattern: /\butilized\b/gi, replacement: "used" },
  { pattern: /\borchestrated\b/gi, replacement: "coordinated" },
  { pattern: /\bsynergistic\b/gi, replacement: "coordinated" },
  { pattern: /\bsynergy\b/gi, replacement: "alignment" },
];

function applyCase(matched: string, replacement: string): string {
  if (!matched) return replacement;
  if (matched === matched.toUpperCase() && matched !== matched.toLowerCase()) {
    return replacement.toUpperCase();
  }
  const first = matched[0];
  if (first === first.toUpperCase() && first !== first.toLowerCase()) {
    return replacement[0].toUpperCase() + replacement.slice(1);
  }
  return replacement;
}

function hasAnyForm(sourceTokens: Set<string>, rawNum: string, rawSuffix?: string, prefix = ""): boolean {
  const probe = new Set<string>();
  addNumberForms(probe, rawNum, rawSuffix, prefix);
  for (const candidate of probe) {
    if (sourceTokens.has(candidate)) return true;
  }
  return false;
}

export function verifyAndSanitizeAiText(
  text: string,
  sourceContext: string,
  opts?: { stripCliches?: boolean }
): FactCheckResult {
  const input = String(text ?? "");
  if (!input.trim()) {
    return {
      text: input,
      unverifiedMetricsFound: [],
      clichesReplaced: [],
      hadHallucinatedMetrics: false,
    };
  }

  const stripCliches = opts?.stripCliches !== false;
  const sourceTokens = extractNumericFactTokens(sourceContext);
  const unverifiedMetricsFound: string[] = [];
  const clichesReplaced: string[] = [];

  // Mask existing bracketed placeholders so they are never modified or double-bracketed
  const placeholders: string[] = [];
  let work = input.replace(/\[[^\[\]]{1,40}\]/g, (m) => {
    const idx = placeholders.push(m) - 1;
    return `__FARNAVI_PH_${idx}__`;
  });

  // 1. Percentages -> [X%]
  work = work.replace(
    /(?<![A-Za-z0-9_])(\d+(?:,\d{3})*(?:\.\d+)?)\s*(%|percent\b)/gi,
    (full, numStr: string) => {
      const n = Number(numStr.replace(/,/g, ""));
      const norm = Number.isFinite(n) ? `${stripTrailingZeros(n)}%` : "";
      if (norm && sourceTokens.has(norm)) return full;
      unverifiedMetricsFound.push(full.trim());
      return "[X%]";
    }
  );

  // 2. Currency amounts -> [$X]
  work = work.replace(
    /(?<![A-Za-z0-9_])(?:(?:USD|EUR|GBP|CAD|AUD)\s*[$]?|[$])\s*(\d+(?:,\d{3})*(?:\.\d+)?)\s*(k|m|b|thousand|million|billion)?\b\+?/gi,
    (full, numStr: string, suf?: string) => {
      if (hasAnyForm(sourceTokens, numStr, suf, "$")) return full;
      unverifiedMetricsFound.push(full.trim());
      return "[$X]";
    }
  );

  // 3. Multipliers -> [Nx]
  work = work.replace(
    /(?<![A-Za-z0-9_])(\d+(?:\.\d+)?)\s*x(?![A-Za-z0-9_])/gi,
    (full, numStr: string) => {
      const n = Number(numStr);
      const norm = Number.isFinite(n) ? `${stripTrailingZeros(n)}x` : "";
      if (norm && sourceTokens.has(norm)) return full;
      unverifiedMetricsFound.push(full.trim());
      return "[Nx]";
    }
  );

  // 4. Quantified counts before scale/outcome nouns -> [N] <noun>
  const countRe = new RegExp(
    `(?<![A-Za-z0-9_$/.-])(\\d+(?:,\\d{3})*(?:\\.\\d+)?)\\s*(k|m|b|thousand|million|billion)?(\\+)?(\\s+(?:(?:${SCALE_MODIFIERS})\\s+)?)\\b(${SCALE_NOUNS})\\b`,
    "gi"
  );
  work = work.replace(
    countRe,
    (full, numStr: string, suf: string | undefined, plus: string | undefined, gap: string, noun: string, offset: number, whole: string) => {
      const before = whole.slice(Math.max(0, offset - 20), offset);
      if (NON_METRIC_PREFIX_RE.test(before)) return full;

      const numericVal = Number(numStr.replace(/,/g, ""));
      const isTimeNoun = /^(?:years?|yrs?|months?|weeks?|days?|hours?|hrs?|minutes?|mins?)$/i.test(noun);
      if (
        !suf &&
        !plus &&
        !isTimeNoun &&
        Number.isInteger(numericVal) &&
        numericVal >= 1900 &&
        numericVal <= 2099
      ) {
        return full;
      }

      if (hasAnyForm(sourceTokens, numStr, suf, "")) return full;
      unverifiedMetricsFound.push(full.trim());
      return `[N]${gap}${noun}`;
    }
  );

  // 5. 2026 AI-Slop Cliche Cleaner
  if (stripCliches) {
    for (const rule of CLICHE_RULES) {
      work = work.replace(rule.pattern, (matched) => {
        clichesReplaced.push(matched);
        return applyCase(matched, rule.replacement);
      });
    }
    work = work
      .replace(/[ \t]{2,}/g, " ")
      .replace(/\s+([,.;:!?])/g, "$1")
      .replace(/(^|[.!?]\s+)([a-z])/g, (_m, lead: string, ch: string) => `${lead}${ch.toUpperCase()}`)
      .trim();
  }

  // Restore original bracketed placeholders verbatim
  work = work.replace(/__FARNAVI_PH_(\d+)__/g, (_m, idxStr: string) => placeholders[Number(idxStr)] ?? "");

  return {
    text: work,
    unverifiedMetricsFound,
    clichesReplaced,
    hadHallucinatedMetrics: unverifiedMetricsFound.length > 0,
  };
}

export function mergeFactCheckResults(results: FactCheckResult[]): AggregatedFactCheck {
  const metrics = new Set<string>();
  const cliches = new Set<string>();
  for (const r of results) {
    for (const m of r.unverifiedMetricsFound) metrics.add(m);
    for (const c of r.clichesReplaced) cliches.add(c);
  }
  return {
    unverifiedMetricsQuarantined: Array.from(metrics),
    clichesCleaned: Array.from(cliches),
  };
}
