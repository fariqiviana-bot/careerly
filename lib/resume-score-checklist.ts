import type { ResumeContent } from "@/lib/store";

export type ChecklistCategory = "ats" | "length" | "hygiene" | "impact";
export type ChecklistStatus = "pass" | "warning" | "fail";

export interface ChecklistItem {
  id: string;
  category: ChecklistCategory;
  title: string;
  status: ChecklistStatus;
  detail: string;
  matches?: string[];
  weight: number;
}

export interface ChecklistCategorySummary {
  id: ChecklistCategory;
  label: string;
  passed: number;
  warnings: number;
  fails: number;
  total: number;
  score: number;
}

export interface ResumeScoreChecklistReport {
  score: number;
  totalCount: number;
  passedCount: number;
  issueCount: number;
  warningCount: number;
  failCount: number;
  wordCount: number;
  isSeniorProfile: boolean;
  recommendedWordRange: [number, number];
  categories: Record<ChecklistCategory, ChecklistCategorySummary>;
  items: ChecklistItem[];
}

export const CHECKLIST_CRITERIA_COUNT = 26 as const;

export const CHECKLIST_CATEGORY_LABELS: Record<ChecklistCategory, string> = {
  ats: "ATS & Structure",
  length: "Length",
  hygiene: "Writing Hygiene",
  impact: "Impact",
};

const ATS_SINGLE_COLUMN_SERIES = new Set(["11", "12", "14"]);

// Precompiled linear module-level RegExps (no nested quantifiers)
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,24}$/;
const PHONE_DIGIT_RE = /\d/g;
const PLACEHOLDER_EMAIL_RE = /^(?:your\.?email|name|email|hello|contact|user|jane\.?doe|john\.?doe|alex\.?rivera)@(?:example\.com|domain\.com|email\.com|mail\.com|company\.com)$/i;
const PLACEHOLDER_PHONE_RE = /^(?:1?5551234567|1?5555555555|1?0000000000|1?1234567890|5550000000|0000000000)$/;
const PLACEHOLDER_LOCATION_RE = /^(?:city,\s*(?:state(?:\s*\/\s*province)?|country|region)|your\s+city|location|city\s*\/\s*country)$/i;
const PLACEHOLDER_LINK_RE = /(?:linkedin\.com\/(?:in\/)?(?:name|your-?name|username|jane-?doe|john-?doe|example)|^(?:https?:\/\/)?(?:www\.)?example\.com\/?)$/i;
const CLEAN_URL_RE = /^(?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+(?:\/[^\s]*)?$/i;
const WORD_RE = /[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g;
const LEADING_BULLET_RE = /^[•▪▫◦‣⁃\-*+]+\s*/;
const LEADING_WORD_RE = /^[^A-Za-z]*([A-Za-z]{2,})/;
const SENIOR_TITLE_RE =
  /\b(?:senior|sr\.?|lead|principal|staff|director|vp|vice\s+president|head\s+of|chief|ceo|cto|cfo|coo|cmo|cpo|architect|fellow|distinguished|partner|executive)\b/i;

const MONTH_NAME_YEAR_RE =
  /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?\s+(\d{4})\b/gi;
const SLASH_MONTH_YEAR_RE = /\b(0?[1-9]|1[0-2])\/(\d{4})\b/g;
const ISO_MONTH_YEAR_RE = /\b(\d{4})-(0[1-9]|1[0-2])\b/g;
const ANY_YEAR_RE = /\b(19\d{2}|20\d{2})\b/g;
const PRESENT_RE = /\b(?:present|current|now|ongoing|today)\b/i;

const MONTH_INDEX: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

// Personal pronouns (handled case-aware in scanner so "US" country code is not flagged)
const PRONOUN_RE = /\b(I|me|Me|my|My|mine|Mine|myself|Myself|we|We|our|Our|ours|Ours|us|Us)\b/g;
const ROMAN_I_PREFIX_RE = /\b(?:Level|Tier|Phase|Part|Grade|Engineer|Analyst|Specialist|Nurse|Technician|Associate|Stage|Class|Type)\s+$/i;

const BUZZWORD_RE =
  /\b(?:synergy|synergize|synergistic|hardworking|hard-working|go-getter|results-driven|results-oriented|team\s+players?|detail-oriented|self-starter|spearheaded|spearheading|spearhead|delve|delved|delving|tapestry|leverage|leveraged|leveraging|thought\s+leader|passionate|dynamic|proactive|rockstar|ninja|guru|disruptive|cutting-edge|best-in-class|game-changer|value-add|fast-paced|outside\s+the\s+box|proven\s+track\s+record|seasoned|world-class|utilize|utilized|utilizing)\b/gi;

const PASSIVE_RE =
  /\b(?:was|were|is|are|been|being)\s+(?:responsible\s+for|tasked\s+with|in\s+charge\s+of|involved\s+in|assigned\s+to|expected\s+to|required\s+to|managed|handled|led|created|developed|built|implemented|designed|maintained|completed|delivered|executed|overseen|conducted|performed|produced|operated|supported|monitored|reviewed|approved|prepared|tracked|organized|coordinated|resolved|tested|deployed|written|updated)(?:\s+by)?\b/gi;

const FILLER_RE =
  /\b(?:basically|actually|very|really|just|simply|literally|various|helped\s+with|assisted\s+with|kind\s+of|sort\s+of|quite|pretty\s+much|things|stuff|etc|a\s+lot\s+of|multiple\s+different|somewhat|fairly|rather)\b/gi;

const ALL_CAPS_WORD_RE = /\b[A-Z]{5,}\b/g;
const METRIC_RE =
  /(?:[$€£¥]\s*\d[\d,.]*[KMBkmb]?|\b\d[\d,.]*\s*(?:%|percent|x|X|\+|ms|sec|seconds|min|minutes|hrs|hours|days|weeks|months|years|yrs|KB|MB|GB|TB|PB|K|M|B)\b|\b(?:two|three|four|five|ten)fold\b)/;

const STRONG_ACTION_VERBS = new Set([
  "accelerated", "achieved", "acquired", "adapted", "administered", "advanced", "advised",
  "aligned", "allocated", "analyzed", "architected", "assembled", "assessed", "audited",
  "authored", "automated", "balanced", "benchmarked", "boosted", "budgeted", "built",
  "calculated", "captured", "centralized", "championed", "clarified", "closed", "coached",
  "collaborated", "collected", "commissioned", "compiled", "completed", "composed", "computed",
  "conceived", "conducted", "configured", "consolidated", "constructed", "consulted",
  "contracted", "converted", "coordinated", "created", "cultivated", "cut", "debugged",
  "decreased", "defined", "delegated", "delivered", "demonstrated", "deployed", "designed",
  "detected", "devised", "diagnosed", "directed", "discovered", "documented", "doubled",
  "drafted", "drove", "earned", "edited", "educated", "elevated", "eliminated", "enabled",
  "enforced", "engineered", "enhanced", "established", "estimated", "evaluated", "exceeded",
  "executed", "expanded", "expedited", "extracted", "facilitated", "finalized", "financed",
  "forecasted", "formulated", "founded", "generated", "governed", "grew", "guided", "halved",
  "headed", "hired", "hosted", "identified", "illustrated", "implemented", "improved",
  "increased", "indexed", "influenced", "initiated", "innovated", "inspected", "installed",
  "instituted", "instructed", "integrated", "interviewed", "introduced", "investigated",
  "launched", "led", "licensed", "localized", "lowered", "maintained", "managed", "mapped",
  "marketed", "maximized", "measured", "mediated", "mentored", "merged", "migrated",
  "minimized", "modeled", "modernized", "monitored", "motivated", "navigated", "negotiated",
  "onboarded", "operated", "optimized", "orchestrated", "organized", "originated", "overhauled",
  "oversaw", "partnered", "patched", "performed", "persuaded", "piloted", "pioneered",
  "planned", "positioned", "prepared", "presented", "prevented", "prioritized", "processed",
  "procured", "produced", "profiled", "programmed", "projected", "promoted", "proposed",
  "protected", "prototyped", "proved", "provisioned", "published", "qualified", "quantified",
  "raised", "ranked", "rebuilt", "reconciled", "recorded", "recovered", "recruited",
  "redesigned", "reduced", "reengineered", "refactored", "refined", "reformed", "regulated",
  "rehabilitated", "remediated", "remodeled", "renegotiated", "reorganized", "repaired",
  "replaced", "reported", "represented", "researched", "resolved", "restored", "restructured",
  "retained", "revamped", "reviewed", "revised", "revitalized", "saved", "scaled", "scheduled",
  "screened", "secured", "segmented", "selected", "shaped", "shipped", "simplified",
  "simulated", "slashed", "solved", "sourced", "stabilized", "staffed", "standardized",
  "steered", "streamlined", "strengthened", "structured", "styled", "submitted", "succeeded",
  "summarized", "supervised", "supplied", "supported", "surpassed", "surveyed", "sustained",
  "synthesized", "systematized", "targeted", "taught", "tested", "tracked", "trained",
  "transcribed", "transformed", "translated", "triaged", "tripled", "troubleshot", "tuned",
  "unified", "updated", "upgraded", "validated", "verified", "visualized", "won", "wrote",
]);

const ALLOWED_CAPS_WORDS = new Set([
  "HTTPS", "MYSQL", "REDIS", "KAFKA", "NGINX", "LINUX", "MACOS", "OAUTH", "HIPAA", "OWASP",
  "DICOM", "CRISPR", "FASTA", "FASTQ", "NUMPY", "SCIPY", "KERAS", "NOSQL", "MSSQL", "PGSQL",
  "PLSQL", "JSONL", "DEVOPS", "MLOPS", "FINOPS", "RDBMS", "ARIMA", "EBITDA", "SCORM", "TABLEAU",
  "EXCEL", "FIGMA", "ADOBE", "CANVA", "SLACK", "AZURE", "SENTRY", "SPLUNK", "MONGO", "PRISMA",
  "COBOL", "MATLAB", "STATA", "SPARK", "FLINK", "LOOKML", "OPENCL", "VULKAN", "UNITY", "REVIT",
  "ARCGIS", "FEDEX", "LATAM", "NORAM", "ASEAN", "BRICS", "CISSP", "TOGAF", "SCRUM", "KANBAN",
  "ASCII", "GRAPHQL", "NEXTJS", "NODEJS", "PYTORCH", "PANDAS", "DJANGO", "KOTLIN", "GOLANG",
  "ELIXIR", "DOCKER", "GITHUB", "GITLAB", "STRIPE", "PAYPAL", "TWILIO", "KIBANA", "GRAFANA",
  "ELASTIC", "DATADOG", "POSTGRES", "TERRAFORM", "ANSIBLE", "JENKINS", "VERCEL", "NETLIFY",
  "SNOWFLAKE", "BIGQUERY", "REDSHIFT", "AIRFLOW", "HADOOP", "NOTION", "OPENAI", "CLAUDE",
  "GEMINI", "LLAMA", "REACT", "PYTHON", "SWIFT", "SCALA", "FLASK", "MAVEN", "GRADLE", "REDIS",
  "UNREAL", "AUTOCAD", "SOLIDWORKS", "CERNER", "NASDAQ", "UNESCO", "PRINCE", "SHRM", "POWER",
]);

const TOOL_KEYWORD_RE =
  /\b(?:python|typescript|javascript|java|c\+\+|c#|go|golang|rust|ruby|php|swift|kotlin|scala|sql|postgresql|postgres|mysql|mongodb|redis|sqlite|graphql|rest|react|next\.js|nextjs|vue|angular|svelte|node\.js|nodejs|express|django|flask|fastapi|spring|docker|kubernetes|k8s|terraform|ansible|aws|azure|gcp|linux|git|github|gitlab|jenkins|kafka|spark|airflow|dbt|snowflake|bigquery|redshift|tableau|power\s*bi|looker|excel|google\s+analytics|salesforce|hubspot|jira|confluence|figma|sketch|adobe|photoshop|illustrator|notion|slack|asana|trello|sap|oracle|workday|quickbooks|netsuite|stripe|datadog|prometheus|grafana|sentry|splunk|elasticsearch|pytorch|tensorflow|scikit-learn|pandas|numpy|r|matlab|spss|stata|stata|autocad|solidworks|revit|arcgis|epic|cerner|meditech|hl7|fhir|shopify|wordpress|zendesk|intercom|amplitude|mixpanel|prisma|tailwind|playwright|cypress|jest|vitest|pytest|webpack|vite|nginx|cloudflare|vercel|netlify)\b/gi;

interface NormalizedExp {
  title: string;
  company: string;
  period: string;
  bullets: string[];
}

interface NormalizedEdu {
  degree: string;
  school: string;
  date: string;
}

function clampStr(v: unknown, max: number): string {
  return typeof v === "string" ? v.slice(0, max).trim() : "";
}

function countWords(text: string): number {
  if (!text) return 0;
  const m = text.match(WORD_RE);
  return m ? m.length : 0;
}

function collectUniqueMatches(text: string, re: RegExp, limit = 12): string[] {
  re.lastIndex = 0;
  const seen = new Set<string>();
  const out: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    const raw = match[0].trim();
    const key = raw.toLowerCase();
    if (raw && !seen.has(key)) {
      seen.add(key);
      out.push(raw);
      if (out.length >= limit) break;
    }
    if (match.index === re.lastIndex) re.lastIndex++;
  }
  return out;
}

function collectPronouns(text: string, limit = 12): string[] {
  PRONOUN_RE.lastIndex = 0;
  const seen = new Set<string>();
  const out: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = PRONOUN_RE.exec(text)) !== null) {
    const raw = match[0];
    if (raw === "I") {
      const before = text.slice(Math.max(0, match.index - 20), match.index);
      if (ROMAN_I_PREFIX_RE.test(before)) continue;
    }
    const key = raw.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(raw);
      if (out.length >= limit) break;
    }
    if (match.index === PRONOUN_RE.lastIndex) PRONOUN_RE.lastIndex++;
  }
  return out;
}

function collectAllCaps(text: string, limit = 10): string[] {
  ALL_CAPS_WORD_RE.lastIndex = 0;
  const seen = new Set<string>();
  const out: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = ALL_CAPS_WORD_RE.exec(text)) !== null) {
    const word = match[0];
    if (!ALLOWED_CAPS_WORDS.has(word) && !seen.has(word)) {
      seen.add(word);
      out.push(word);
      if (out.length >= limit) break;
    }
    if (match.index === ALL_CAPS_WORD_RE.lastIndex) ALL_CAPS_WORD_RE.lastIndex++;
  }
  return out;
}

function parsePeriodEndKey(period: string): number | null {
  if (!period) return null;
  if (PRESENT_RE.test(period)) return 999912;

  let best: number | null = null;

  MONTH_NAME_YEAR_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = MONTH_NAME_YEAR_RE.exec(period)) !== null) {
    const mon = MONTH_INDEX[m[0].slice(0, 3).toLowerCase()] || 12;
    const yr = Number(m[1]);
    const key = yr * 100 + mon;
    if (best === null || key > best) best = key;
  }

  SLASH_MONTH_YEAR_RE.lastIndex = 0;
  while ((m = SLASH_MONTH_YEAR_RE.exec(period)) !== null) {
    const key = Number(m[2]) * 100 + Number(m[1]);
    if (best === null || key > best) best = key;
  }

  ISO_MONTH_YEAR_RE.lastIndex = 0;
  while ((m = ISO_MONTH_YEAR_RE.exec(period)) !== null) {
    const key = Number(m[1]) * 100 + Number(m[2]);
    if (best === null || key > best) best = key;
  }

  if (best !== null) return best;

  ANY_YEAR_RE.lastIndex = 0;
  while ((m = ANY_YEAR_RE.exec(period)) !== null) {
    const key = Number(m[1]) * 100;
    if (best === null || key > best) best = key;
  }
  return best;
}

function detectDateStyle(period: string): "month-name" | "slash" | "iso" | "year-only" | "none" {
  MONTH_NAME_YEAR_RE.lastIndex = 0;
  if (MONTH_NAME_YEAR_RE.test(period)) return "month-name";
  SLASH_MONTH_YEAR_RE.lastIndex = 0;
  if (SLASH_MONTH_YEAR_RE.test(period)) return "slash";
  ISO_MONTH_YEAR_RE.lastIndex = 0;
  if (ISO_MONTH_YEAR_RE.test(period)) return "iso";
  ANY_YEAR_RE.lastIndex = 0;
  if (ANY_YEAR_RE.test(period)) return "year-only";
  return "none";
}

function normalizeInput(rawContent: Partial<ResumeContent> | undefined | null) {
  const c = (rawContent && typeof rawContent === "object" ? rawContent : {}) as Record<string, unknown>;

  const fullName = clampStr(c.fullName ?? c.name, 160);
  const role = clampStr(c.profession ?? c.role, 180);
  const email = clampStr(c.email, 260);
  const phone = clampStr(c.phone, 80);
  const location = clampStr(c.location, 180);
  const linkedin = clampStr(c.linkedin, 300);
  const website = clampStr(c.website, 300);
  const photoUrl = clampStr(c.photoUrl ?? c.photo, 400);
  const summary = clampStr(c.summary, 5000);

  const skillSet = new Set<string>();
  const skills: string[] = [];
  for (const key of ["skills", "professionalSkills", "technicalSkills", "areasOfExpertise"]) {
    const arr = c[key];
    if (!Array.isArray(arr)) continue;
    for (const item of arr.slice(0, 80)) {
      const s = clampStr(typeof item === "string" ? item : (item as Record<string, unknown>)?.name, 80);
      if (s && !skillSet.has(s.toLowerCase())) {
        skillSet.add(s.toLowerCase());
        skills.push(s);
      }
    }
  }

  const rawExp = Array.isArray(c.experience) ? c.experience.slice(0, 50) : [];
  const experience: NormalizedExp[] = [];
  for (const entry of rawExp) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    if (e.hidden === true) continue;
    const title = clampStr(e.title ?? e.role, 180);
    const company = clampStr(e.company, 180);
    const period = clampStr(e.period, 100);
    let bullets: string[] = [];
    if (Array.isArray(e.bullets) && e.bullets.length > 0) {
      bullets = e.bullets
        .slice(0, 30)
        .map((b) => clampStr(b, 1000).replace(LEADING_BULLET_RE, "").trim())
        .filter(Boolean);
    } else if (typeof e.description === "string" && e.description.trim().length > 0) {
      bullets = e.description
        .slice(0, 12000)
        .split(/\r?\n/)
        .slice(0, 30)
        .map((line) => line.replace(LEADING_BULLET_RE, "").trim().slice(0, 1000))
        .filter(Boolean);
    }
    const overview = e.showOverview && typeof e.overview === "string"
      ? clampStr(e.overview, 1000)
      : clampStr(e.summaryParagraph, 1000);
    if (overview && bullets.length === 0) {
      bullets = [overview];
    }
    if (title || company || period || bullets.length > 0) {
      experience.push({ title, company, period, bullets });
    }
  }

  const rawEdu = Array.isArray(c.education) ? c.education.slice(0, 20) : [];
  const education: NormalizedEdu[] = [];
  for (const entry of rawEdu) {
    if (!entry || typeof entry !== "object") continue;
    const ed = entry as Record<string, unknown>;
    const degree = clampStr(ed.degree, 180);
    const school = clampStr(ed.school, 180);
    const date = clampStr(ed.date ?? ed.period, 80);
    if (degree || school || date) {
      education.push({ degree, school, date });
    }
  }

  return {
    fullName,
    role,
    email,
    phone,
    location,
    linkedin,
    website,
    photoUrl,
    summary,
    skills,
    experience,
    education,
  };
}

export function evaluateResumeScoreChecklist(input: {
  content: Partial<ResumeContent>;
  seriesId?: string;
}): ResumeScoreChecklistReport {
  const seriesId = String(input?.seriesId || "11").trim() || "11";
  const d = normalizeInput(input?.content);

  const allBullets: string[] = [];
  for (const exp of d.experience) {
    for (const b of exp.bullets) allBullets.push(b);
  }

  const proseParts: string[] = [];
  if (d.summary) proseParts.push(d.summary);
  for (const b of allBullets) proseParts.push(b);
  const proseText = proseParts.join("\n").slice(0, 40000);

  const fullTextParts: string[] = [
    d.fullName,
    d.role,
    d.summary,
    d.skills.join(" "),
  ];
  for (const exp of d.experience) {
    fullTextParts.push(exp.title, exp.company, exp.period, exp.bullets.join(" "));
  }
  for (const ed of d.education) {
    fullTextParts.push(ed.degree, ed.school, ed.date);
  }
  const wordCount = countWords(fullTextParts.join(" "));
  const summaryWords = countWords(d.summary);
  const hasProse = countWords(proseText) >= 10;

  const isSeniorProfile =
    d.experience.length >= 4 ||
    SENIOR_TITLE_RE.test(d.role) ||
    d.experience.some((e) => SENIOR_TITLE_RE.test(e.title));
  const recommendedWordRange: [number, number] = isSeniorProfile ? [400, 1599] : [400, 800];

  const items: ChecklistItem[] = [];
  const push = (item: ChecklistItem) => items.push(item);

  // =========================================================================
  // 1. ESSENTIALS & ATS PARSING (10 checks, weight = 40)
  // =========================================================================

  // 1.1 Email present & valid
  const isPlaceholderEmail = Boolean(d.email && PLACEHOLDER_EMAIL_RE.test(d.email.trim()));
  push({
    id: "ats-email",
    category: "ats",
    title: "Valid email address",
    status:
      d.email && EMAIL_RE.test(d.email)
        ? isPlaceholderEmail
          ? "warning"
          : "pass"
        : "fail",
    detail:
      d.email && EMAIL_RE.test(d.email)
        ? isPlaceholderEmail
          ? "Replace the starter placeholder email with your real contact email."
          : `Contact email detected (${d.email}).`
        : d.email
        ? "Email looks malformed — use a standard address like name@domain.com."
        : "Add a professional email address in your header so recruiters and ATS can reach you.",
    weight: 5,
  });

  // 1.2 Phone present
  const phoneDigitsArr = d.phone.match(PHONE_DIGIT_RE) || [];
  const phoneDigits = phoneDigitsArr.length;
  const isPlaceholderPhone = PLACEHOLDER_PHONE_RE.test(phoneDigitsArr.join(""));
  push({
    id: "ats-phone",
    category: "ats",
    title: "Phone number included",
    status:
      phoneDigits >= 7
        ? isPlaceholderPhone
          ? "warning"
          : "pass"
        : d.phone
        ? "warning"
        : "fail",
    detail:
      phoneDigits >= 7
        ? isPlaceholderPhone
          ? "Replace the starter placeholder phone number with your real number."
          : "Reachable phone number included."
        : d.phone
        ? "Phone number looks incomplete — include area/country code."
        : "Add a phone number so recruiters can schedule screening calls quickly.",
    weight: 3,
  });

  // 1.3 Location present
  const isPlaceholderLocation = Boolean(d.location && PLACEHOLDER_LOCATION_RE.test(d.location.trim()));
  push({
    id: "ats-location",
    category: "ats",
    title: "City / location listed",
    status: d.location.length >= 2 && !isPlaceholderLocation ? "pass" : "warning",
    detail:
      d.location.length >= 2
        ? isPlaceholderLocation
          ? "Replace the starter placeholder location with your real city or 'Remote'."
          : `Location listed (${d.location}).`
        : "Add your city, region, or 'Remote' for ATS location filters (no street address needed).",
    weight: 3,
  });

  // 1.4 LinkedIn / portfolio URL clean
  const links = [d.linkedin, d.website].filter(Boolean);
  const invalidLinks = links.filter((l) => !CLEAN_URL_RE.test(l));
  const placeholderLinks = links.filter((l) => PLACEHOLDER_LINK_RE.test(l.trim()));
  const messyLinks = links.filter((l) => /\?/.test(l) || l.length > 90);
  push({
    id: "ats-links",
    category: "ats",
    title: "Clean LinkedIn or portfolio URL",
    status:
      links.length === 0
        ? "warning"
        : invalidLinks.length > 0
        ? "fail"
        : placeholderLinks.length > 0 || messyLinks.length > 0
        ? "warning"
        : "pass",
    detail:
      links.length === 0
        ? "Add a clean LinkedIn profile or portfolio URL (e.g. linkedin.com/in/your-name)."
        : invalidLinks.length > 0
        ? "One or more links contain spaces or an invalid format."
        : placeholderLinks.length > 0
        ? "Replace the starter placeholder profile link with your real LinkedIn or portfolio URL."
        : messyLinks.length > 0
        ? "Remove tracking query parameters (?...) so your URL reads cleanly on paper."
        : "Clean, recruiter-ready profile link detected.",
    matches: [...invalidLinks, ...placeholderLinks, ...messyLinks].slice(0, 4),
    weight: 3,
  });

  // 1.5 Target role / headline present
  push({
    id: "ats-role",
    category: "ats",
    title: "Target role headline present",
    status: d.role.length >= 3 ? "pass" : "fail",
    detail:
      d.role.length >= 3
        ? `Headline clearly states "${d.role}".`
        : "Add a clear target role headline beneath your name (e.g. Senior Product Manager).",
    weight: 4,
  });

  // 1.6 Skills section present (>= 6 skills)
  push({
    id: "ats-skills",
    category: "ats",
    title: "Skills section (6+ relevant skills)",
    status: d.skills.length >= 6 ? "pass" : d.skills.length >= 1 ? "warning" : "fail",
    detail:
      d.skills.length >= 6
        ? `${d.skills.length} distinct skills listed for ATS keyword indexing.`
        : d.skills.length >= 1
        ? `Only ${d.skills.length} skill(s) listed — aim for at least 6 concrete, role-relevant skills.`
        : "Add a dedicated Skills section with at least 6 concrete skills.",
    weight: 5,
  });

  // 1.7 Full Month-Year date consistency
  if (d.experience.length === 0) {
    push({
      id: "ats-dates",
      category: "ats",
      title: "Consistent Month-Year dates",
      status: "fail",
      detail: "Add experience entries with Month-Year dates (e.g. Jan 2024 – Present).",
      weight: 4,
    });
  } else {
    const styles = new Set<string>();
    const missingMonthYear: string[] = [];
    for (const exp of d.experience) {
      const style = detectDateStyle(exp.period);
      if (style === "month-name" || style === "slash" || style === "iso") {
        styles.add(style);
      } else {
        missingMonthYear.push(exp.period || exp.title || "Untitled role");
      }
    }
    const isConsistent = missingMonthYear.length === 0 && styles.size <= 1;
    push({
      id: "ats-dates",
      category: "ats",
      title: "Consistent Month-Year dates",
      status: isConsistent ? "pass" : missingMonthYear.length > 0 && styles.size === 0 ? "fail" : "warning",
      detail: isConsistent
        ? "All roles use one consistent Month-Year format."
        : missingMonthYear.length > 0
        ? "Include full Month-Year dates (e.g. Jan 2024 – Present or 01/2024) on every role."
        : "Mixed date formats detected — standardize all roles to one style (e.g. Jan 2024).",
      matches: missingMonthYear.slice(0, 5),
      weight: 4,
    });
  }

  // 1.8 No profile photo on ATS-safe single-column templates
  const isSingleColAts = ATS_SINGLE_COLUMN_SERIES.has(seriesId);
  const hasPhoto = Boolean(d.photoUrl);
  push({
    id: "ats-photo",
    category: "ats",
    title: "No photo on ATS single-column layout",
    status: isSingleColAts && hasPhoto ? "fail" : "pass",
    detail:
      isSingleColAts && hasPhoto
        ? "Remove the profile photo on single-column ATS templates to avoid parser and bias issues."
        : isSingleColAts
        ? "Photo-free single-column layout maximizes ATS compatibility."
        : "Visual multi-column template selected (photo check applies strictly to ATS single-column templates).",
    weight: 3,
  });

  // 1.9 Standard ATS-friendly section coverage
  const missingSections: string[] = [];
  if (!d.summary) missingSections.push("Summary");
  if (d.experience.length === 0) missingSections.push("Experience");
  if (d.education.length === 0) missingSections.push("Education");
  if (d.skills.length === 0) missingSections.push("Skills");
  push({
    id: "ats-sections",
    category: "ats",
    title: "Core ATS sections present",
    status: missingSections.length === 0 ? "pass" : missingSections.length === 1 ? "warning" : "fail",
    detail:
      missingSections.length === 0
        ? "All 4 standard sections found: Summary, Experience, Education, and Skills."
        : `Missing standard section(s): ${missingSections.join(", ")}.`,
    matches: missingSections.length > 0 ? missingSections : undefined,
    weight: 6,
  });

  // 1.10 Reverse-chronological ordering
  if (d.experience.length === 0) {
    push({
      id: "ats-chronology",
      category: "ats",
      title: "Reverse-chronological order",
      status: "fail",
      detail: "Add experience roles ordered from most recent to oldest.",
      weight: 4,
    });
  } else if (d.experience.length === 1) {
    push({
      id: "ats-chronology",
      category: "ats",
      title: "Reverse-chronological order",
      status: "pass",
      detail: "Single role listed — add future roles above older ones.",
      weight: 4,
    });
  } else {
    const outOfOrder: string[] = [];
    let prevKey: number | null = null;
    for (const exp of d.experience) {
      const key = parsePeriodEndKey(exp.period);
      if (key !== null && prevKey !== null && key > prevKey) {
        outOfOrder.push(`${exp.title || "Role"} (${exp.period})`);
      }
      if (key !== null) prevKey = key;
    }
    push({
      id: "ats-chronology",
      category: "ats",
      title: "Reverse-chronological order",
      status: outOfOrder.length === 0 ? "pass" : "warning",
      detail:
        outOfOrder.length === 0
          ? "Experience is ordered cleanly from most recent to oldest."
          : "Place your most recent roles at the top so recruiters and ATS scan current impact first.",
      matches: outOfOrder.length > 0 ? outOfOrder.slice(0, 4) : undefined,
      weight: 4,
    });
  }

  // =========================================================================
  // 2. LENGTH & DENSITY (5 checks, weight = 18)
  // =========================================================================

  // 2.1 Total word count (Senior vs Standard calibrated)
  const [minW, maxW] = recommendedWordRange;
  const profileLabel = isSeniorProfile ? "senior profile" : "standard profile";
  let wcStatus: ChecklistStatus = "pass";
  let wcDetail = `${wordCount} words — ideal for a ${profileLabel} (${minW}–${maxW} words).`;
  if (wordCount === 0) {
    wcStatus = "fail";
    wcDetail = `0 words — target ${minW}–${maxW} words for a ${profileLabel}.`;
  } else if (wordCount < minW) {
    wcStatus = wordCount < 250 ? "fail" : "warning";
    wcDetail = `${wordCount} words is brief for a ${profileLabel} — aim for ${minW}–${maxW} words with concrete impact.`;
  } else if (wordCount > maxW) {
    wcStatus = wordCount > maxW + 300 ? "fail" : "warning";
    wcDetail = `${wordCount} words exceeds the ${profileLabel} target (${minW}–${maxW} words) — tighten older or repetitive bullets.`;
  }
  push({
    id: "len-word-count",
    category: "length",
    title: `Ideal word count (${minW}–${maxW})`,
    status: wcStatus,
    detail: wcDetail,
    weight: 5,
  });

  // 2.2 Summary length (25–85 words)
  push({
    id: "len-summary",
    category: "length",
    title: "Concise summary (25–85 words)",
    status:
      summaryWords >= 25 && summaryWords <= 85
        ? "pass"
        : summaryWords === 0
        ? "fail"
        : "warning",
    detail:
      summaryWords >= 25 && summaryWords <= 85
        ? `Summary is ${summaryWords} words — crisp and scannable.`
        : summaryWords === 0
        ? "Add a 2–3 sentence summary (25–85 words) stating your scope and strongest outcomes."
        : summaryWords < 25
        ? `Summary is only ${summaryWords} words — expand slightly to 25–85 words.`
        : `Summary is ${summaryWords} words — trim below 85 words so recruiters read it in 5 seconds.`,
    weight: 4,
  });

  // 2.3 Bullet count per role (2–6)
  if (d.experience.length === 0) {
    push({
      id: "len-bullets-per-role",
      category: "length",
      title: "Balanced bullets per role (2–6)",
      status: "fail",
      detail: "Add 2–6 concise accomplishment bullets for each role.",
      weight: 3,
    });
  } else {
    const imbalanced = d.experience
      .filter((e) => e.bullets.length < 2 || e.bullets.length > 6)
      .map((e) => `${e.title || e.company || "Role"} (${e.bullets.length})`);
    push({
      id: "len-bullets-per-role",
      category: "length",
      title: "Balanced bullets per role (2–6)",
      status: imbalanced.length === 0 ? "pass" : imbalanced.length === d.experience.length ? "fail" : "warning",
      detail:
        imbalanced.length === 0
          ? "Every role has 2–6 focused bullets."
          : "Keep each role between 2 and 6 bullets so key achievements stand out.",
      matches: imbalanced.length > 0 ? imbalanced.slice(0, 5) : undefined,
      weight: 3,
    });
  }

  // 2.4 Average bullet length (8–28 words)
  if (allBullets.length === 0) {
    push({
      id: "len-avg-bullet",
      category: "length",
      title: "Average bullet length (8–28 words)",
      status: "fail",
      detail: "Add experience bullets averaging 8–28 words (1–2 crisp lines each).",
      weight: 3,
    });
  } else {
    const totalBulletWords = allBullets.reduce((acc, b) => acc + countWords(b), 0);
    const avg = Math.round(totalBulletWords / allBullets.length);
    push({
      id: "len-avg-bullet",
      category: "length",
      title: "Average bullet length (8–28 words)",
      status: avg >= 8 && avg <= 28 ? "pass" : "warning",
      detail:
        avg >= 8 && avg <= 28
          ? `Bullets average ${avg} words — easy to scan.`
          : avg < 8
          ? `Bullets average ${avg} words — add context on how you did it and the measurable outcome.`
          : `Bullets average ${avg} words — tighten toward 8–28 words (1–2 lines).`,
      weight: 3,
    });
  }

  // 2.5 Zero walls of text (no single bullet > 45 words)
  if (allBullets.length === 0) {
    push({
      id: "len-no-walls",
      category: "length",
      title: "Zero walls of text (45 words max/bullet)",
      status: "warning",
      detail: "Add bullets to verify none exceed 45 words.",
      weight: 3,
    });
  } else {
    const longBullets = allBullets
      .filter((b) => countWords(b) > 45)
      .map((b) => `${b.slice(0, 48)}… (${countWords(b)}w)`);
    push({
      id: "len-no-walls",
      category: "length",
      title: "Zero walls of text (45 words max/bullet)",
      status: longBullets.length === 0 ? "pass" : longBullets.length >= 2 ? "fail" : "warning",
      detail:
        longBullets.length === 0
          ? "No single bullet exceeds 45 words."
          : "Split or tighten bullets over 45 words — dense blocks get skipped in 6-second scans.",
      matches: longBullets.length > 0 ? longBullets.slice(0, 4) : undefined,
      weight: 3,
    });
  }

  // =========================================================================
  // 3. WRITING HYGIENE — 100% FREE & UNBLURRED (7 checks, weight = 26)
  // =========================================================================

  // 3.1 Strong action verbs leading bullets
  if (allBullets.length === 0) {
    push({
      id: "hyg-action-verbs",
      category: "hygiene",
      title: "Strong action verbs lead bullets",
      status: "fail",
      detail: "Start bullets with decisive action verbs (e.g. Built, Reduced, Architected, Launched).",
      weight: 4,
    });
  } else {
    let strongCount = 0;
    const weakStarts: string[] = [];
    for (const b of allBullets) {
      const m = LEADING_WORD_RE.exec(b);
      const first = m ? m[1].toLowerCase() : "";
      if (first && STRONG_ACTION_VERBS.has(first)) {
        strongCount++;
      } else if (m && weakStarts.length < 6) {
        weakStarts.push(m[1]);
      }
    }
    const ratio = Math.round((strongCount / allBullets.length) * 100);
    push({
      id: "hyg-action-verbs",
      category: "hygiene",
      title: "Strong action verbs lead bullets",
      status: ratio >= 70 ? "pass" : ratio >= 40 ? "warning" : "fail",
      detail:
        ratio >= 70
          ? `${strongCount}/${allBullets.length} bullets (${ratio}%) open with strong action verbs.`
          : `${strongCount}/${allBullets.length} bullets (${ratio}%) open with strong action verbs — aim for 70%+ and replace weak openers.`,
      matches: ratio < 70 && weakStarts.length > 0 ? Array.from(new Set(weakStarts)) : undefined,
      weight: 4,
    });
  }

  // 3.2 Zero first-person personal pronouns
  if (!hasProse) {
    push({
      id: "hyg-pronouns",
      category: "hygiene",
      title: "Zero first-person pronouns",
      status: "warning",
      detail: "Add summary or experience text to scan for first-person pronouns (I, me, my, we, our).",
      weight: 4,
    });
  } else {
    const pronouns = collectPronouns(proseText);
    push({
      id: "hyg-pronouns",
      category: "hygiene",
      title: "Zero first-person pronouns",
      status: pronouns.length === 0 ? "pass" : "fail",
      detail:
        pronouns.length === 0
          ? "No first-person pronouns (I, me, my, we, our) detected."
          : `Remove ${pronouns.length} first-person pronoun(s) — write in implied first person (e.g. "Built..." instead of "I built...").`,
      matches: pronouns.length > 0 ? pronouns : undefined,
      weight: 4,
    });
  }

  // 3.3 Zero buzzwords / AI cliches
  if (!hasProse) {
    push({
      id: "hyg-buzzwords",
      category: "hygiene",
      title: "Zero buzzwords or AI cliches",
      status: "warning",
      detail: "Add summary or experience text to scan for cliches and overused AI buzzwords.",
      weight: 4,
    });
  } else {
    const buzzwords = collectUniqueMatches(proseText, BUZZWORD_RE);
    push({
      id: "hyg-buzzwords",
      category: "hygiene",
      title: "Zero buzzwords or AI cliches",
      status: buzzwords.length === 0 ? "pass" : "fail",
      detail:
        buzzwords.length === 0
          ? "No generic buzzwords or overused AI cliches found."
          : `Replace ${buzzwords.length} cliché/buzzword(s) with plain, verifiable facts and outcomes.`,
      matches: buzzwords.length > 0 ? buzzwords : undefined,
      weight: 4,
    });
  }

  // 3.4 Zero passive voice constructions
  if (!hasProse) {
    push({
      id: "hyg-passive",
      category: "hygiene",
      title: "Zero passive voice phrases",
      status: "warning",
      detail: "Add summary or experience text to scan for passive voice constructions.",
      weight: 4,
    });
  } else {
    const passives = collectUniqueMatches(proseText, PASSIVE_RE);
    push({
      id: "hyg-passive",
      category: "hygiene",
      title: "Zero passive voice phrases",
      status: passives.length === 0 ? "pass" : "fail",
      detail:
        passives.length === 0
          ? "Active, ownership-driven phrasing throughout."
          : `Rewrite ${passives.length} passive phrase(s) in active voice (e.g. "Led" instead of "was responsible for").`,
      matches: passives.length > 0 ? passives : undefined,
      weight: 4,
    });
  }

  // 3.5 Zero weak filler words
  if (!hasProse) {
    push({
      id: "hyg-filler",
      category: "hygiene",
      title: "Zero weak filler words",
      status: "warning",
      detail: "Add summary or experience text to scan for filler words (basically, very, really, various).",
      weight: 4,
    });
  } else {
    const fillers = collectUniqueMatches(proseText, FILLER_RE);
    push({
      id: "hyg-filler",
      category: "hygiene",
      title: "Zero weak filler words",
      status: fillers.length === 0 ? "pass" : "fail",
      detail:
        fillers.length === 0
          ? "Tight, concrete wording with zero weak filler words."
          : `Cut ${fillers.length} weak filler word(s) to sharpen impact and save space.`,
      matches: fillers.length > 0 ? fillers : undefined,
      weight: 4,
    });
  }

  // 3.6 No repetitive leading verbs (same starting verb used 3+ times)
  if (allBullets.length < 3) {
    push({
      id: "hyg-repetition",
      category: "hygiene",
      title: "Varied leading verbs (no 3+ repeats)",
      status: allBullets.length === 0 ? "warning" : "pass",
      detail:
        allBullets.length === 0
          ? "Add bullets to check for repetitive opening verbs."
          : "No repetitive opening verbs detected.",
      weight: 3,
    });
  } else {
    const verbCounts = new Map<string, number>();
    for (const b of allBullets) {
      const m = LEADING_WORD_RE.exec(b);
      if (!m) continue;
      const w = m[1].toLowerCase();
      verbCounts.set(w, (verbCounts.get(w) || 0) + 1);
    }
    const repeated = Array.from(verbCounts.entries())
      .filter(([, count]) => count >= 3)
      .sort((a, b) => b[1] - a[1])
      .map(([w, count]) => `${w} (${count}×)`);
    push({
      id: "hyg-repetition",
      category: "hygiene",
      title: "Varied leading verbs (no 3+ repeats)",
      status: repeated.length === 0 ? "pass" : repeated.length >= 2 ? "fail" : "warning",
      detail:
        repeated.length === 0
          ? "Good verb variety across your experience bullets."
          : "Vary your opening verbs — avoid starting 3 or more bullets with the same word.",
      matches: repeated.length > 0 ? repeated.slice(0, 6) : undefined,
      weight: 3,
    });
  }

  // 3.7 No ALL-CAPS shouting inside bullets/summary
  if (!hasProse) {
    push({
      id: "hyg-all-caps",
      category: "hygiene",
      title: "No ALL-CAPS shouting in prose",
      status: "warning",
      detail: "Add summary or experience text to verify clean sentence casing.",
      weight: 3,
    });
  } else {
    const caps = collectAllCaps(proseText);
    push({
      id: "hyg-all-caps",
      category: "hygiene",
      title: "No ALL-CAPS shouting in prose",
      status: caps.length === 0 ? "pass" : caps.length >= 3 ? "fail" : "warning",
      detail:
        caps.length === 0
          ? "Clean sentence casing in summary and bullets."
          : "Use sentence case instead of ALL-CAPS words for better readability (keep standard acronyms).",
      matches: caps.length > 0 ? caps : undefined,
      weight: 3,
    });
  }

  // =========================================================================
  // 4. IMPACT & QUANTIFICATION (4 checks, weight = 16)
  // =========================================================================

  // 4.1 Measurable metrics present
  const quantifiedBullets = allBullets.filter((b) => METRIC_RE.test(b));
  const summaryHasMetric = METRIC_RE.test(d.summary);
  const totalMetricHits = quantifiedBullets.length + (summaryHasMetric ? 1 : 0);
  push({
    id: "imp-metrics",
    category: "impact",
    title: "Measurable metrics present",
    status: totalMetricHits >= 2 ? "pass" : totalMetricHits === 1 ? "warning" : "fail",
    detail:
      totalMetricHits >= 2
        ? `Concrete numbers, %, $, or scale found in ${totalMetricHits} place(s).`
        : totalMetricHits === 1
        ? "Only 1 quantified result found — add percentages, dollar impact, time saved, or scale to more bullets."
        : "Add real, verifiable metrics (%, $, ×, latency, volume, or team size) to prove outcomes.",
    weight: 4,
  });

  // 4.2 >= 40% of experience bullets quantified
  if (allBullets.length === 0) {
    push({
      id: "imp-quantified-ratio",
      category: "impact",
      title: "40%+ of bullets quantified",
      status: "fail",
      detail: "Add experience bullets and aim to quantify at least 40% with real outcomes.",
      weight: 5,
    });
  } else {
    const qPct = Math.round((quantifiedBullets.length / allBullets.length) * 100);
    push({
      id: "imp-quantified-ratio",
      category: "impact",
      title: "40%+ of bullets quantified",
      status: qPct >= 40 ? "pass" : qPct >= 20 ? "warning" : "fail",
      detail:
        qPct >= 40
          ? `${quantifiedBullets.length}/${allBullets.length} bullets (${qPct}%) include measurable evidence.`
          : `${quantifiedBullets.length}/${allBullets.length} bullets (${qPct}%) include metrics — aim for at least 40% (never invent numbers).`,
      weight: 5,
    });
  }

  // 4.3 Concrete tool / tech specificity
  const toolsFound = collectUniqueMatches(
    `${d.skills.join(" ")} ${proseText}`.slice(0, 40000),
    TOOL_KEYWORD_RE,
    12
  );
  const expTextLower = allBullets.join(" ").toLowerCase();
  const skillsInContext = d.skills.filter((s) => s.length >= 2 && expTextLower.includes(s.toLowerCase()));
  const toolScoreOk = toolsFound.length >= 4 || (d.skills.length >= 6 && skillsInContext.length >= 2);
  push({
    id: "imp-tools",
    category: "impact",
    title: "Concrete tools & technical specificity",
    status: toolScoreOk ? "pass" : toolsFound.length >= 2 || skillsInContext.length >= 1 ? "warning" : "fail",
    detail: toolScoreOk
      ? `${Math.max(toolsFound.length, skillsInContext.length)} concrete tools/skills backed by your resume.`
      : "Name specific tools, platforms, methods, or stacks directly inside your experience bullets — not only in a flat list.",
    matches: !toolScoreOk && toolsFound.length > 0 ? toolsFound.slice(0, 5) : undefined,
    weight: 4,
  });

  // 4.4 Clean education dates / degree details
  if (d.education.length === 0) {
    push({
      id: "imp-education",
      category: "impact",
      title: "Complete education details & dates",
      status: "fail",
      detail: "Add your degree/credential, institution, and graduation year.",
      weight: 3,
    });
  } else {
    const incompleteEdu = d.education
      .filter((ed) => !ed.degree || !ed.school || !/\d{4}/.test(ed.date))
      .map((ed) => ed.school || ed.degree || "Education entry");
    push({
      id: "imp-education",
      category: "impact",
      title: "Complete education details & dates",
      status: incompleteEdu.length === 0 ? "pass" : "warning",
      detail:
        incompleteEdu.length === 0
          ? "Education entries include degree, institution, and graduation date."
          : "Include degree/credential, school name, and graduation year on every education entry.",
      matches: incompleteEdu.length > 0 ? incompleteEdu.slice(0, 4) : undefined,
      weight: 3,
    });
  }

  // =========================================================================
  // AGGREGATE SCORE & CATEGORY SUMMARIES
  // =========================================================================
  const catBuckets: Record<
    ChecklistCategory,
    { passed: number; warnings: number; fails: number; total: number; earned: number; weight: number }
  > = {
    ats: { passed: 0, warnings: 0, fails: 0, total: 0, earned: 0, weight: 0 },
    length: { passed: 0, warnings: 0, fails: 0, total: 0, earned: 0, weight: 0 },
    hygiene: { passed: 0, warnings: 0, fails: 0, total: 0, earned: 0, weight: 0 },
    impact: { passed: 0, warnings: 0, fails: 0, total: 0, earned: 0, weight: 0 },
  };

  let passedCount = 0;
  let warningCount = 0;
  let failCount = 0;
  let earnedWeight = 0;
  let totalWeight = 0;

  for (const item of items) {
    const b = catBuckets[item.category];
    b.total++;
    b.weight += item.weight;
    totalWeight += item.weight;

    if (item.status === "pass") {
      passedCount++;
      b.passed++;
      b.earned += item.weight;
      earnedWeight += item.weight;
    } else if (item.status === "warning") {
      warningCount++;
      b.warnings++;
      b.earned += item.weight * 0.45;
      earnedWeight += item.weight * 0.45;
    } else {
      failCount++;
      b.fails++;
    }
  }

  const issueCount = warningCount + failCount;
  const rawScore = totalWeight > 0 ? Math.round((earnedWeight / totalWeight) * 100) : 0;
  const score = issueCount > 0 ? Math.min(99, rawScore) : rawScore;

  const buildCat = (id: ChecklistCategory): ChecklistCategorySummary => {
    const b = catBuckets[id];
    const cRaw = b.weight > 0 ? Math.round((b.earned / b.weight) * 100) : 0;
    const cIssues = b.warnings + b.fails;
    return {
      id,
      label: CHECKLIST_CATEGORY_LABELS[id],
      passed: b.passed,
      warnings: b.warnings,
      fails: b.fails,
      total: b.total,
      score: cIssues > 0 ? Math.min(99, cRaw) : cRaw,
    };
  };

  return {
    score,
    totalCount: items.length,
    passedCount,
    issueCount,
    warningCount,
    failCount,
    wordCount,
    isSeniorProfile,
    recommendedWordRange,
    categories: {
      ats: buildCat("ats"),
      length: buildCat("length"),
      hygiene: buildCat("hygiene"),
      impact: buildCat("impact"),
    },
    items,
  };
}