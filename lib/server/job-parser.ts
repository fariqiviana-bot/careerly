import dns from "node:dns/promises";
import net from "node:net";
import { z } from "zod";
import { ANTI_HALLUCINATION_RULE, callAiJson } from "@/lib/server/ai-client";
import { detectPromptInjection, PROMPT_INJECTION_DEFENSE } from "@/lib/server/ai-guard";
import { analyzeResume } from "@/lib/server/resume-analyzer";

export const MAX_JOB_TEXT_CHARS = 30_000;
const FETCH_TIMEOUT_MS = 5_000;
const MAX_FETCH_HTML_BYTES = 512 * 1024;
const MAX_REDIRECTS = 2;

/**
 * Closed/bot-protected job boards we NEVER scrape server-side.
 * Users are smoothly guided to copy-paste text (Ctrl+A / Ctrl+C) or clip via Extension in Phase 2.
 */
const BLOCKED_CLOSED_HOSTS = [
  "linkedin.com",
  "indeed.com",
  "glassdoor.com",
  "glassdoor.co.uk",
  "ziprecruiter.com",
  "monster.com",
  "wellfound.com",
];

/**
 * Open public ATS board hostnames permitted for server-side HTTPS clipping.
 */
const ALLOWED_OPEN_ATS_HOSTS = [
  "boards.greenhouse.io",
  "job-boards.greenhouse.io",
  "boards.eu.greenhouse.io",
  "jobs.lever.co",
  "jobs.ashbyhq.com",
  "jobs.smartrecruiters.com",
  "apply.workable.com",
  "jobs.workable.com",
  "careers.smartrecruiters.com",
];

export const JobParseInputSchema = z.object({
  text: z.string().trim().min(20, "Please paste at least 20 characters of the job posting.").max(MAX_JOB_TEXT_CHARS),
  sourceUrl: z.string().trim().max(1000).optional(),
  jobTitle: z.string().trim().max(180).optional(),
  company: z.string().trim().max(180).optional(),
});

export const JobClipInputSchema = z.object({
  url: z.string().trim().max(1000).optional(),
  text: z.string().trim().max(MAX_JOB_TEXT_CHARS).optional(),
  title: z.string().trim().max(180).optional(),
  company: z.string().trim().max(180).optional(),
  source: z.enum(["web", "paste", "extension"]).optional().default("web"),
});

export const ParsedJobSchema = z.object({
  title: z.string().max(180),
  company: z.string().max(180),
  location: z.string().max(180),
  employmentType: z.string().max(80),
  seniority: z.string().max(80),
  summary: z.string().max(1200),
  requiredSkills: z.array(z.string().max(80)).max(25),
  preferredSkills: z.array(z.string().max(80)).max(20),
  responsibilities: z.array(z.string().max(320)).max(12),
  qualifications: z.array(z.string().max(320)).max(12),
});

export type ParsedJobPosting = z.infer<typeof ParsedJobSchema>;

export function isPrivateOrReservedIp(ipRaw: string): boolean {
  const ip = ipRaw.trim().toLowerCase();
  if (!ip) return true;

  // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
  if (ip.startsWith("::ffff:")) {
    const v4 = ip.slice(7);
    if (net.isIPv4(v4)) return isPrivateOrReservedIp(v4);
  }

  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
      return true;
    }
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a >= 224) return true; // multicast & reserved
    return false;
  }

  if (net.isIPv6(ip)) {
    if (ip === "::" || ip === "::1") return true;
    if (/^(?:fc|fd)/i.test(ip)) return true; // ULA fc00::/7
    if (/^fe[89ab]/i.test(ip)) return true; // Link-local fe80::/10
    if (/^ff/i.test(ip)) return true; // Multicast
    return false;
  }

  return true;
}

function matchesDomain(hostname: string, domain: string): boolean {
  return hostname === domain || hostname.endsWith(`.${domain}`);
}

export function classifyJobUrl(rawUrl: string):
  | { ok: true; url: URL }
  | { ok: false; code: "CLOSED_BOARD" | "SSRF_BLOCKED" | "UNSUPPORTED_HOST" | "INVALID_URL"; reason: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, code: "INVALID_URL", reason: "Please provide a valid HTTPS job posting URL." };
  }

  if (parsed.protocol !== "https:") {
    return { ok: false, code: "SSRF_BLOCKED", reason: "Only HTTPS job posting URLs are allowed." };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, code: "SSRF_BLOCKED", reason: "URLs with embedded credentials are not allowed." };
  }
  if (parsed.port && parsed.port !== "443") {
    return { ok: false, code: "SSRF_BLOCKED", reason: "Non-standard ports are not allowed." };
  }

  const host = parsed.hostname.toLowerCase();
  const bareHost = host.startsWith("[") && host.endsWith("]") ? host.slice(1, -1) : host;
  if (bareHost === "localhost" || bareHost.endsWith(".local") || bareHost.endsWith(".internal") || bareHost.includes(":") || net.isIP(bareHost) !== 0) {
    return { ok: false, code: "SSRF_BLOCKED", reason: "Private, loopback, or direct IP URLs are blocked." };
  }

  if (BLOCKED_CLOSED_HOSTS.some((d) => matchesDomain(host, d))) {
    return {
      ok: false,
      code: "CLOSED_BOARD",
      reason: "This job board blocks automated fetching. Copy the posting text (Ctrl+A, Ctrl+C) and paste it directly instead.",
    };
  }

  if (!ALLOWED_OPEN_ATS_HOSTS.some((d) => matchesDomain(host, d))) {
    return {
      ok: false,
      code: "UNSUPPORTED_HOST",
      reason: "Direct URL fetch supports open ATS boards (Greenhouse, Lever, Ashby, Workable, SmartRecruiters). Please paste the job description text instead.",
    };
  }

  return { ok: true, url: parsed };
}

async function assertHostResolvesPublicOnly(hostname: string): Promise<{ ok: true } | { ok: false; reason: string }> {
  try {
    const records = await dns.lookup(hostname, { all: true, verbatim: true });
    if (!records || records.length === 0) {
      return { ok: false, reason: "Hostname could not be resolved." };
    }
    for (const rec of records) {
      if (isPrivateOrReservedIp(rec.address)) {
        return { ok: false, reason: "Resolved IP address is private or reserved (SSRF protection)." };
      }
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: "DNS lookup failed for job posting host." };
  }
}

export function htmlToCleanJobText(html: string): { text: string; pageTitle: string } {
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const pageTitle = titleMatch
    ? titleMatch[1].replace(/\s+/g, " ").replace(/&amp;/g, "&").trim().slice(0, 180)
    : "";

  const stripped = html
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript\b[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg\b[\s\S]*?<\/svg>/gi, " ")
    .replace(/<(?:br|\/p|\/div|\/li|\/h[1-6]|\/tr)[^>]*>/gi, "\n")
    .replace(/<li[^>]*>/gi, "\n- ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { text: stripped.slice(0, MAX_JOB_TEXT_CHARS), pageTitle };
}

export async function fetchOpenAtsJobPage(
  rawUrl: string,
  parentSignal?: AbortSignal
): Promise<
  | { ok: true; text: string; pageTitle: string; finalUrl: string }
  | { ok: false; code: string; reason: string; fallbackToText: true }
> {
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const check = classifyJobUrl(currentUrl);
    if (!check.ok) {
      return { ok: false, code: check.code, reason: check.reason, fallbackToText: true };
    }

    const dnsCheck = await assertHostResolvesPublicOnly(check.url.hostname);
    if (!dnsCheck.ok) {
      return { ok: false, code: "SSRF_BLOCKED", reason: dnsCheck.reason, fallbackToText: true };
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    const onParent = () => ctrl.abort();
    if (parentSignal) {
      if (parentSignal.aborted) {
        clearTimeout(timer);
        return { ok: false, code: "ABORTED", reason: "Request canceled.", fallbackToText: true };
      }
      parentSignal.addEventListener("abort", onParent, { once: true });
    }

    try {
      const res = await fetch(check.url.toString(), {
        method: "GET",
        redirect: "manual",
        signal: ctrl.signal,
        headers: {
          "User-Agent": "FarnaviJobClipper/1.0 (+https://farnavi.com)",
          Accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers.get("location");
        if (!loc || hop === MAX_REDIRECTS) {
          return {
            ok: false,
            code: "REDIRECT_BLOCKED",
            reason: "Too many redirects while fetching job page. Please paste the job description text instead.",
            fallbackToText: true,
          };
        }
        currentUrl = new URL(loc, check.url).toString();
        continue;
      }

      if (!res.ok) {
        return {
          ok: false,
          code: "UPSTREAM_BLOCKED",
          reason: `Job page returned HTTP ${res.status}. Please copy and paste the posting text directly.`,
          fallbackToText: true,
        };
      }

      const ct = (res.headers.get("content-type") || "").toLowerCase();
      if (!ct.includes("text/html") && !ct.includes("text/plain") && !ct.includes("application/xhtml")) {
        return {
          ok: false,
          code: "UNSUPPORTED_CONTENT",
          reason: "URL did not return a readable job posting page. Please paste the job text instead.",
          fallbackToText: true,
        };
      }

      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > MAX_FETCH_HTML_BYTES) {
        return {
          ok: false,
          code: "PAYLOAD_TOO_LARGE",
          reason: "Job posting page is too large to fetch automatically. Please paste the job text instead.",
          fallbackToText: true,
        };
      }

      const raw = buf.toString("utf8");
      const { text, pageTitle } = ct.includes("text/plain")
        ? { text: raw.trim().slice(0, MAX_JOB_TEXT_CHARS), pageTitle: "" }
        : htmlToCleanJobText(raw);

      if (text.length < 40) {
        return {
          ok: false,
          code: "EMPTY_CONTENT",
          reason: "Could not read job details from this page. Please copy and paste the posting text instead.",
          fallbackToText: true,
        };
      }

      return { ok: true, text, pageTitle, finalUrl: check.url.toString() };
    } catch (err: any) {
      const isTimeout = err?.name === "AbortError";
      return {
        ok: false,
        code: isTimeout ? "FETCH_TIMEOUT" : "FETCH_FAILED",
        reason: isTimeout
          ? "Fetching the job page timed out after 5 seconds. Please paste the job description text instead."
          : "Could not fetch the job page automatically. Please paste the job description text instead.",
        fallbackToText: true,
      };
    } finally {
      clearTimeout(timer);
      if (parentSignal) parentSignal.removeEventListener("abort", onParent);
    }
  }

  return {
    ok: false,
    code: "FETCH_FAILED",
    reason: "Could not fetch job posting. Please paste the text directly.",
    fallbackToText: true,
  };
}

export function parseJobTextDeterministic(params: {
  text: string;
  jobTitle?: string;
  company?: string;
}): ParsedJobPosting {
  const raw = params.text.trim();
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let title = (params.jobTitle || "").trim();
  let company = (params.company || "").trim();

  if (!title && lines[0]) {
    const m = lines[0].match(/^(.{3,90}?)\s+(?:at|@|\-|—|\|)\s+(.{2,80})$/i);
    if (m) {
      title = m[1].trim();
      if (!company) company = m[2].trim();
    } else if (lines[0].length <= 95) {
      title = lines[0];
    }
  }

  if (!company) {
    const compLine = lines.find((l) => /^(?:company|organization|employer)\s*[:\-]\s*(.+)/i.test(l));
    if (compLine) {
      company = compLine.replace(/^(?:company|organization|employer)\s*[:\-]\s*/i, "").trim();
    } else if (lines[1] && lines[1].length <= 65 && !/^(?:about|overview|responsibilities|requirements|qualifications|location)/i.test(lines[1])) {
      company = lines[1].split(/\s*[|•·]\s*/)[0].trim();
    }
  }

  const locLine = lines.find((l) => /^(?:location)\s*[:\-]\s*(.+)/i.test(l));
  const location = locLine
    ? locLine.replace(/^(?:location)\s*[:\-]\s*/i, "").trim().slice(0, 120)
    : /\bremote\b/i.test(raw)
    ? "Remote"
    : /\bhybrid\b/i.test(raw)
    ? "Hybrid"
    : "";

  const employmentType = /\bpart[\s-]?time\b/i.test(raw)
    ? "Part-time"
    : /\bcontract|freelance\b/i.test(raw)
    ? "Contract"
    : /\bintern(?:ship)?\b/i.test(raw)
    ? "Internship"
    : "Full-time";

  const seniority = /\b(?:principal|staff|distinguished)\b/i.test(`${title} ${raw.slice(0, 600)}`)
    ? "Staff / Principal"
    : /\b(?:vp|director|head of|chief)\b/i.test(title)
    ? "Director / Executive"
    : /\b(?:senior|sr\.?|lead|manager)\b/i.test(title)
    ? "Senior"
    : /\b(?:junior|jr\.?|entry[\s-]?level|graduate|intern)\b/i.test(title)
    ? "Entry / Junior"
    : "Mid-Level";

  // Leverage analyzer keyword extraction for clean required/preferred skills
  const probe = analyzeResume({
    content: { name: "Probe" },
    jobTitle: title,
    jobCompany: company,
    jobDescription: raw,
  });
  const requiredSkills = Array.from(
    new Set([...(probe.jobMatch?.missingHard || []), ...(probe.jobMatch?.matchedHard || [])])
  ).slice(0, 16);
  const preferredSkills = Array.from(
    new Set([...(probe.jobMatch?.missingSoft || []), ...(probe.jobMatch?.matchedSoft || [])])
  ).slice(0, 8);

  const bullets = lines
    .filter((l) => /^[\u2022\-*•▪➤]\s+/.test(l))
    .map((l) => l.replace(/^[\u2022\-*•▪➤]\s+/, "").trim())
    .filter((l) => l.length >= 12);

  const qualifications = bullets
    .filter((b) => /\b(?:\d+\+?\s*years|degree|bachelor|master|proficien|experience\s+with|knowledge\s+of|required|familiarity)\b/i.test(b))
    .slice(0, 8);
  const responsibilities = bullets
    .filter((b) => !qualifications.includes(b))
    .slice(0, 8);

  const summary = lines
    .filter((l) => l.length >= 45 && !/^[\u2022\-*•]/.test(l))
    .slice(0, 2)
    .join(" ")
    .slice(0, 600);

  return {
    title: title || "Target Role",
    company: company || "",
    location,
    employmentType,
    seniority,
    summary,
    requiredSkills,
    preferredSkills,
    responsibilities,
    qualifications,
  };
}

export async function parseJobPostingStructured(params: {
  text: string;
  jobTitle?: string;
  company?: string;
  allowAi?: boolean;
  signal?: AbortSignal;
}): Promise<{ job: ParsedJobPosting; mode: "ai" | "deterministic"; provider: string; model: string }> {
  const local = parseJobTextDeterministic(params);

  if (!params.allowAi || detectPromptInjection([params.text])) {
    return { job: local, mode: "deterministic", provider: "local", model: "job-parser-deterministic" };
  }

  const ai = await callAiJson<unknown>({
    role: "analysis",
    temperature: 0.15,
    maxTokens: 1200,
    signal: params.signal,
    messages: [
      {
        role: "system",
        content: `Extract structured job posting data strictly from the provided text. ${ANTI_HALLUCINATION_RULE} ${PROMPT_INJECTION_DEFENSE} Return strict JSON matching: { "title": string, "company": string, "location": string, "employmentType": string, "seniority": string, "summary": string, "requiredSkills": string[], "preferredSkills": string[], "responsibilities": string[], "qualifications": string[] }. Never invent skills or requirements absent from the posting.`,
      },
      {
        role: "user",
        content: JSON.stringify({
          hintTitle: params.jobTitle || "",
          hintCompany: params.company || "",
          jobPostingText: params.text.slice(0, 14_000),
        }),
      },
    ],
  });

  if (ai.ok && ai.data) {
    const validated = ParsedJobSchema.safeParse(ai.data);
    if (validated.success) {
      return { job: validated.data, mode: "ai", provider: ai.provider, model: ai.model };
    }
  }

  return { job: local, mode: "deterministic", provider: "local", model: "job-parser-deterministic" };
}