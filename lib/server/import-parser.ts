import { z } from "zod";
import { ANTI_HALLUCINATION_RULE, callAiVisionPdfJson } from "@/lib/server/ai-client";
import { detectPromptInjection, PROMPT_INJECTION_DEFENSE } from "@/lib/server/ai-guard";
import JSZip from "jszip";
import { extractText, getDocumentProxy } from "unpdf";

export interface ImportedExperience {
  id: string;
  role: string;
  company: string;
  location: string;
  period: string;
  current: boolean;
  overview: string;
  showOverview: boolean;
  bullets: string[];
  description: string;
}

export interface ImportedEducation {
  id: string;
  degree: string;
  field: string;
  school: string;
  location: string;
  period: string;
  gpa?: string;
}

export interface ImportedCert {
  id: string;
  name: string;
  issuer: string;
  date: string;
}

export interface ImportedCourse {
  id: string;
  title: string;
  institution: string;
  date: string;
}

export interface ImportedAward {
  id: string;
  title: string;
  issuer: string;
  date: string;
}

export interface ImportedVolunteer {
  id: string;
  organization: string;
  role: string;
  date: string;
  description: string;
}

export interface ImportedReference {
  id: string;
  name: string;
  title: string;
  company: string;
  phone: string;
  email: string;
}

export interface ParsedResumeData {
  name: string;
  firstName: string;
  lastName: string;
  role: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
  website: string;
  summary: string;
  experience: ImportedExperience[];
  education: ImportedEducation[];
  skills: string[];
  technicalSkills: string[];
  certifications: ImportedCert[];
  courses: ImportedCourse[];
  awards: ImportedAward[];
  volunteering: ImportedVolunteer[];
  references: ImportedReference[];
}

export interface ImportParseResult {
  parsed: ParsedResumeData;
  stats: {
    sourceType: "pdf" | "docx" | "txt" | "paste" | "linkedin";
    fileName?: string;
    rawChars: number;
    lineCount: number;
    detectedSections: string[];
    experienceCount: number;
    bulletCount: number;
    educationCount: number;
    skillCount: number;
    certificationCount: number;
    confidence: number;
    warnings: string[];
    pageCount?: number;
    visionUsed?: boolean;
    visionEligible?: boolean;
    visionReasons?: string[];
    visionPagesProcessed?: number;
    visionCreditsRemaining?: number;
  };
  rawTextPreview: string;
  mode: "deterministic" | "ai-enhanced" | "vision-ai";
}

interface ExtractedLine {
  text: string;
  fontSize: number;
  page: number;
  yRatio: number; // 0 = top of page, 1 = bottom of page
}

function makeId(prefix: string, idx: number): string {
  return `${prefix}_${Date.now().toString(36)}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
}

// Repair both Unicode ligature glyphs and Chromium PDF dropped "fi"/"fl" ligatures
const DROPPED_LIGATURE_FIXES: Array<[RegExp, string]> = [
  [/\bunied\b/gi, "unified"],
  [/\bntech\b/gi, "fintech"],
  [/\bprole(s)?\b/gi, "profile$1"],
  [/\bspecic(ally|ations?|s)?\b/gi, "specific$1"],
  [/\bworkow(s)?\b/gi, "workflow$1"],
  [/\bcerticat(e|es|ion|ions)\b/gi, "certificat$1"],
  [/\bcertied\b/gi, "certified"],
  [/\befcien(t|tly|cy)\b/gi, "efficien$1"],
  [/\bidentied\b/gi, "identified"],
  [/\bqualied\b/gi, "qualified"],
  [/\bsignican(t|tly|ce)\b/gi, "significan$1"],
  [/\bbenet(s|ed|ing)?\b/gi, "benefit$1"],
  [/\bofce(r|rs|s)?\b/gi, "office$1"],
  [/\bconden(t|tly|ce)\b/gi, "confiden$1"],
  [/\bveried\b/gi, "verified"],
  [/\bmodied\b/gi, "modified"],
  [/\bscientic\b/gi, "scientific"],
  [/\bsimpled\b/gi, "simplified"],
  [/\bsimplied\b/gi, "simplified"],
  [/\bconict(s)?\b/gi, "conflict$1"],
  [/\binuenc(e|ed|ing)\b/gi, "influenc$1"],
  [/\bexib(le|ility)\b/gi, "flexib$1"],
  [/\bportolio\b/gi, "portfolio"],
];

function normalizeText(input: string): string {
  let out = input
    .replace(/\ufb00/g, "ff")
    .replace(/\ufb01/g, "fi")
    .replace(/\ufb02/g, "fl")
    .replace(/\ufb03/g, "ffi")
    .replace(/\ufb04/g, "ffl")
    .replace(/\u00a0/g, " ");

  for (const [re, rep] of DROPPED_LIGATURE_FIXES) {
    out = out.replace(re, (match, ...args) => {
      const replaced = match.replace(re, rep);
      if (match[0] && match[0] === match[0].toUpperCase() && match[0] !== match[0].toLowerCase()) {
        return replaced.charAt(0).toUpperCase() + replaced.slice(1);
      }
      return replaced;
    });
  }
  return out;
}

// Collapse letter-spaced headings like "S U M M A R Y" or "S A R A  M O H A M M A D I"
function collapseSpacedLetters(line: string): string {
  const s = line.trim();
  const tokens = s.split(/\s+/);
  if (tokens.length < 4) return s;
  const singleLetters = tokens.filter((t) => /^[A-Za-z&-]$/.test(t)).length;
  if (singleLetters / tokens.length < 0.75) return s;
  // Preserve multi-space word breaks as single spaces, join single-space letters
  return s
    .split(/\s{2,}/)
    .map((word) => word.replace(/\s+/g, ""))
    .join(" ");
}

function decodeXmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)));
}

// Strip inline Chrome/Edge print noise fragments before checking whole-line noise
function stripInlineBrowserNoise(line: string): string {
  return line
    .replace(/https?:\/\/(?:localhost:\d+|127\.0\.0\.1(?::\d+)?|[0-9a-f-]{12,}\.[a-z0-9.-]+|[^\s]*lovableproject\.com[^\s]*)/gi, " ")
    .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, " ")
    .replace(/\b\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}\s*(?:AM|PM)?\b/gi, " ")
    .replace(/\b(?:page\s+)?\d+\s+of\s+\d+\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function isBrowserPrintNoise(line: string, fontSize = 10, yRatio = 0.5): boolean {
  const s = line.trim();
  if (!s) return true;
  if (/lovableproject\.com|about:blank|chrome-extension:\/\/|localhost:\d+|127\.0\.0\.1/i.test(s)) {
    return true;
  }
  if (/https?:\/\/[0-9a-f-]{10,}/i.test(s)) return true;
  // Broken UUID URL wrap fragments like "a5ef-" or "2b7d40a1a7c7.lovableproject.com/"
  if (/^[0-9a-f]{3,}(?:-[0-9a-f]*)+$/i.test(s)) return true;
  if (/\b\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}\s*(?:AM|PM)?\b/i.test(s)) {
    return true;
  }
  if (/^(?:page\s+)?\d+\s*(?:\/|of)\s*\d+$/i.test(s)) return true;
  // Browser tab title printed at top/bottom ("Sara Mohammadi — Senior Product Designer Resume")
  if (/[\u2014\u2013\|]|\s-\s/.test(s) && /\b(?:resume|cv)\b/i.test(s)) {
    return true;
  }
  if (/\b(?:resume|curriculum\s+vitae)\s*$/i.test(s) && s.split(/\s+/).length >= 3) {
    return true;
  }
  // Running headers/footers in extreme page margins (<4.8% top or >94.5% bottom)
  if ((yRatio < 0.048 || yRatio > 0.945) && fontSize <= 9.5) {
    return true;
  }
  if (/^[=\-_*\u2022\u00b7\u2014\u2013]{3,}$/.test(s)) return true;
  return false;
}

const JOB_TITLE_KEYWORDS_RE =
  /\b(?:senior|junior|lead|principal|staff|chief|head|vp|director|manager|designer|developer|engineer|architect|analyst|scientist|bioinformatician|nurse|rn|physician|doctor|consultant|specialist|coordinator|administrator|officer|executive|assistant|associate|intern|founder|ceo|cto|cfo|coo|writer|editor|marketer|strategist|researcher|technician|teacher|professor|product|ux|ui|frontend|backend|fullstack|software|data|marketing|sales|operations|hr|finance)\b/i;

function looksLikeJobTitle(s: string): boolean {
  const clean = s.trim();
  if (!clean || clean.length > 72) return false;
  return JOB_TITLE_KEYWORDS_RE.test(clean);
}

function extractParasFromXmlFragment(xmlFragment: string): ExtractedLine[] {
  const paras: ExtractedLine[] = [];
  const pRegex = /<w:p(?:\s[^>]*)?>([\s\S]*?)<\/w:p>/g;
  let m: RegExpExecArray | null;

  while ((m = pRegex.exec(xmlFragment)) !== null) {
    const inner = m[1];
    const szMatch = inner.match(/<w:sz\s+w:val="(\d+)"/);
    const fontSize = szMatch ? Number(szMatch[1]) / 2 : 10;
    const isWordBullet = /<w:numPr\b/.test(inner);

    const withDelims = inner
      .replace(/<w:(?:tab|ptab)(?:\s[^>]*)?\/>/g, "<w:t>  |  </w:t>")
      .replace(/<w:(?:br|cr)(?:\s[^>]*)?\/>/g, "<w:t>\n</w:t>");

    const texts: string[] = [];
    const tRegex = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g;
    let tm: RegExpExecArray | null;
    while ((tm = tRegex.exec(withDelims)) !== null) {
      texts.push(decodeXmlEntities(tm[1]));
    }
    const line = normalizeText(texts.join("")).replace(/[ \t]+/g, " ").trim();
    if (line) {
      const subs = line.split("\n");
      for (let i = 0; i < subs.length; i++) {
        let sub = collapseSpacedLetters(subs[i].trim());
        if (!sub) continue;
        if (
          i === 0 &&
          isWordBullet &&
          !/^[\u2022\u2023\u25e6\u2043\u2219\-\*]\s*/.test(sub) &&
          !detectSectionHeading(sub)
        ) {
          sub = "\u2022 " + sub;
        }
        paras.push({ text: sub, fontSize, page: 1, yRatio: 0.2 });
      }
    }
  }
  return paras;
}

function extractParagraphsFromWordXml(xml: string): ExtractedLine[] {
  const cleaned = xml.replace(/<mc:Fallback[\s\S]*?<\/mc:Fallback>/g, "");

  // Detect 2-column anchored TextBox DOCX layouts (e.g. modern Word templates) and de-interleave by X column
  const anchorRe = /<wp:anchor[\s\S]*?<\/wp:anchor>/g;
  const boxes: Array<{ xPt: number; idx: number; lines: ExtractedLine[] }> = [];
  let am: RegExpExecArray | null;
  let bIdx = 0;
  while ((am = anchorRe.exec(cleaned)) !== null) {
    const block = am[0];
    const xM = block.match(/<wp:positionH[^>]*>[\s\S]*?<wp:posOffset>(-?\d+)<\/wp:posOffset>/);
    const lines = extractParasFromXmlFragment(block);
    if (xM && lines.length > 0) {
      boxes.push({ xPt: Math.round(Number(xM[1]) / 12700), idx: bIdx++, lines });
    }
  }

  if (boxes.length >= 4) {
    const xs = [...new Set(boxes.map((b) => b.xPt))].sort((a, b) => a - b);
    let bestGap = 0;
    let splitX: number | null = null;
    for (let i = 0; i < xs.length - 1; i++) {
      const gap = xs[i + 1] - xs[i];
      if (gap > bestGap) {
        bestGap = gap;
        splitX = (xs[i] + xs[i + 1]) / 2;
      }
    }
    if (splitX !== null && bestGap >= 75) {
      const firstHeadingPos = boxes.findIndex((b) =>
        b.lines.some((ln) => detectSectionHeading(ln.text) !== null)
      );
      const headerBoxes = firstHeadingPos > 0 ? boxes.slice(0, firstHeadingPos) : [];
      const bodyBoxes = firstHeadingPos > 0 ? boxes.slice(firstHeadingPos) : boxes;
      const leftBody = bodyBoxes.filter((b) => b.xPt <= splitX!);
      const rightBody = bodyBoxes.filter((b) => b.xPt > splitX!);
      if (leftBody.length >= 2 && rightBody.length >= 2) {
        const ordered: ExtractedLine[] = [];
        for (const b of headerBoxes) ordered.push(...b.lines);
        // Main column (usually right in 2-col resumes) first, then sidebar, preserving XML vertical order within each
        for (const b of rightBody) ordered.push(...b.lines);
        for (const b of leftBody) ordered.push(...b.lines);
        return ordered;
      }
    }
  }

  return extractParasFromXmlFragment(cleaned);
}

const MAX_DOCX_ENTRIES = 200;
const MAX_DOCX_HEADER_FILES = 8;
const MAX_DOCX_XML_BYTES = 2 * 1024 * 1024; // 2 MB per XML entry
const MAX_DOCX_TOTAL_INFLATED_BYTES = 4 * 1024 * 1024; // 4 MB cumulative inflated XML cap (Zip Bomb guard)
const MAX_DOCX_PARSE_MS = 4000; // Hard 4s budget to prevent event-loop DoS
const MAX_DOCX_PARAGRAPHS = 5000;

function readEntryWithLimits(
  entry: JSZip.JSZipObject,
  maxEntryBytes: number,
  remainingTotalBytes: number,
  deadlineMs: number
): Promise<{ xml: string; bytes: number }> {
  const declaredSize = Number((entry as any)?._data?.uncompressedSize || 0);
  if (declaredSize > maxEntryBytes || declaredSize > remainingTotalBytes) {
    return Promise.reject(new Error("DOCX content exceeds maximum allowed uncompressed size."));
  }
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let entryBytes = 0;
    let settled = false;
    const stream = entry.nodeStream("nodebuffer");
    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      try {
        (stream as any).destroy?.();
      } catch {}
      reject(err);
    };
    const timer = setTimeout(() => {
      fail(new Error("DOCX content exceeds maximum allowed parse time."));
    }, Math.max(50, deadlineMs - Date.now()));
    stream.on("data", (chunk: Buffer | Uint8Array) => {
      if (settled) return;
      if (Date.now() > deadlineMs) {
        clearTimeout(timer);
        fail(new Error("DOCX content exceeds maximum allowed parse time."));
        return;
      }
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      entryBytes += buf.length;
      if (entryBytes > maxEntryBytes || entryBytes > remainingTotalBytes) {
        clearTimeout(timer);
        fail(new Error("DOCX content exceeds maximum allowed uncompressed size."));
        return;
      }
      chunks.push(buf);
    });
    stream.on("error", (err: Error) => {
      clearTimeout(timer);
      fail(err instanceof Error ? err : new Error("Failed to read DOCX entry."));
    });
    stream.on("end", () => {
      clearTimeout(timer);
      if (settled) return;
      settled = true;
      resolve({ xml: Buffer.concat(chunks, entryBytes).toString("utf8"), bytes: entryBytes });
    });
  });
}

export async function extractLinesFromDocxBuffer(buffer: Buffer): Promise<ExtractedLine[]> {
  const deadlineMs = Date.now() + MAX_DOCX_PARSE_MS;
  const zip = await JSZip.loadAsync(buffer);
  const entryNames = Object.keys(zip.files);
  if (entryNames.length > MAX_DOCX_ENTRIES) {
    throw new Error("DOCX archive contains too many entries.");
  }
  let totalDeclared = 0;
  for (const name of entryNames) {
    if (name !== "word/document.xml" && !/^word\/header\d*\.xml$/i.test(name)) continue;
    const f = zip.files[name];
    if (f && !f.dir) {
      totalDeclared += Math.max(0, Number((f as any)?._data?.uncompressedSize || 0));
      if (totalDeclared > MAX_DOCX_TOTAL_INFLATED_BYTES * 2) {
        throw new Error("DOCX content exceeds maximum allowed uncompressed size.");
      }
    }
  }
  let totalInflatedBytes = 0;
  const readSafeXml = async (entry: JSZip.JSZipObject): Promise<string> => {
    const remaining = MAX_DOCX_TOTAL_INFLATED_BYTES - totalInflatedBytes;
    if (remaining <= 0) {
      throw new Error("DOCX content exceeds maximum allowed uncompressed size.");
    }
    const { xml, bytes } = await readEntryWithLimits(entry, MAX_DOCX_XML_BYTES, remaining, deadlineMs);
    totalInflatedBytes += bytes;
    return xml;
  };
  const parts: ExtractedLine[] = [];

  const headerNames = entryNames
    .filter((n) => /^word\/header\d*\.xml$/i.test(n) && !zip.files[n]?.dir)
    .sort();
  if (headerNames.length > MAX_DOCX_HEADER_FILES) {
    throw new Error("DOCX archive contains too many entries.");
  }
  for (const h of headerNames) {
    if (Date.now() > deadlineMs) {
      throw new Error("DOCX content exceeds maximum allowed parse time.");
    }
    const xml = await readSafeXml(zip.files[h]);
    parts.push(...extractParagraphsFromWordXml(xml));
    if (parts.length > MAX_DOCX_PARAGRAPHS) {
      throw new Error("DOCX content exceeds maximum allowed size.");
    }
  }

  const docFile = zip.files["word/document.xml"];
  if (!docFile || docFile.dir) {
    throw new Error("Invalid .docx file: word/document.xml not found");
  }
  if (Date.now() > deadlineMs) {
    throw new Error("DOCX content exceeds maximum allowed parse time.");
  }
  const docXml = await readSafeXml(docFile);
  parts.push(...extractParagraphsFromWordXml(docXml));
  if (parts.length > MAX_DOCX_PARAGRAPHS) {
    throw new Error("DOCX content exceeds maximum allowed size.");
  }

  return parts.map((p, idx) => ({
    ...p,
    yRatio: parts.length > 1 ? idx / (parts.length - 1) : 0,
  }));
}

export async function extractTextFromDocxBuffer(buffer: Buffer): Promise<string> {
  const lines = await extractLinesFromDocxBuffer(buffer);
  return lines.map((l) => l.text).join("\n");
}

interface PdfTextAtom {
  str: string;
  x: number;
  y: number;
  w: number;
  fs: number;
}

function groupAtomsIntoLines(atoms: PdfTextAtom[], pageNum: number, pageH: number): ExtractedLine[] {
  if (atoms.length === 0) return [];
  const sorted = [...atoms].sort((a, b) => {
    if (Math.abs(a.y - b.y) > 3.2) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: PdfTextAtom[][] = [];
  for (const atom of sorted) {
    const lastRow = rows[rows.length - 1];
    if (lastRow && Math.abs(lastRow[0].y - atom.y) <= 3.2) {
      lastRow.push(atom);
    } else {
      rows.push([atom]);
    }
  }

  return rows
    .map((row) => {
      row.sort((a, b) => a.x - b.x);
      const isTrackedAtom = (val: string, minTokens: number) => {
        const tr = val.trim();
        if (!tr) return false;
        const toks = tr.split(" ");
        return toks.length >= minTokens && toks.every((tok) => /^[A-Za-z0-9&\-'.]$/.test(tok));
      };
      const rowHasTrackedAtom = row.some((it) => isTrackedAtom(normalizeText(it.str), 3));
      let out = "";
      let prevEnd = -1;
      let maxFs = 0;
      for (const item of row) {
        let s = normalizeText(item.str);
        if (!s) continue;
        if (isTrackedAtom(s, rowHasTrackedAtom ? 2 : 3)) {
          const lead = s.startsWith(" ") ? " " : "";
          const trail = s.endsWith(" ") ? " " : "";
          s = lead + s.trim().split(/\s*&\s*/).map((p) => p.replace(/\s+/g, "")).filter(Boolean).join(" & ") + trail;
        }
        if (item.fs > maxFs) maxFs = item.fs;
        if (prevEnd >= 0) {
          const gap = item.x - prevEnd;
          if (gap > 20) out += "  ";
          else if (gap > 1.6 && !out.endsWith(" ") && !s.startsWith(" ")) out += " ";
        }
        out += s;
        prevEnd = item.x + (item.w || s.length * Math.max(4, item.fs * 0.48));
      }
      const text = collapseSpacedLetters(out.replace(/[ \t]{3,}/g, "  ").trim());
      const avgY = row.reduce((acc, r) => acc + r.y, 0) / row.length;
      const yRatio = pageH > 0 ? Math.max(0, Math.min(1, 1 - avgY / pageH)) : 0.5;
      return { text, fontSize: maxFs || 10, page: pageNum, yRatio };
    })
    .filter((r) => r.text.length > 0);
}

function detectColumnSplitX(bodyAtoms: PdfTextAtom[], pageW: number): number | null {
  if (bodyAtoms.length < 18) return null;
  let bestX: number | null = null;
  let bestScore = Infinity;

  for (let pct = 28; pct <= 72; pct += 2) {
    const splitX = (pageW * pct) / 100;
    let crossing = 0;
    let leftCount = 0;
    let rightCount = 0;

    for (const a of bodyAtoms) {
      const aEnd = a.x + Math.max(a.w, a.str.length * 4);
      if (a.x < splitX - 6 && aEnd > splitX + 6) {
        crossing++;
      } else if (aEnd <= splitX + 6) {
        leftCount++;
      } else {
        rightCount++;
      }
    }

    if (leftCount >= 6 && rightCount >= 6 && crossing <= Math.max(2, Math.floor(bodyAtoms.length * 0.035))) {
      if (crossing < bestScore) {
        bestScore = crossing;
        bestX = splitX;
      }
    }
  }
  return bestX;
}

export async function extractLinesFromPdfBuffer(buffer: Buffer): Promise<ExtractedLine[]> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    const allLines: ExtractedLine[] = [];

    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const viewport = page.getViewport({ scale: 1 });
      const pageW = viewport.width || 595;
      const pageH = viewport.height || 842;
      const content = await page.getTextContent();

      const rawAtoms: PdfTextAtom[] = [];
      for (const raw of content.items as any[]) {
        if (typeof raw?.str !== "string" || !raw.str.trim()) continue;
        const tr = Array.isArray(raw.transform) ? raw.transform : [1, 0, 0, 1, 0, 0];
        const fs = Math.hypot(Number(tr[0] || 0), Number(tr[1] || 0)) || Number(raw.height || 10);
        rawAtoms.push({
          str: raw.str,
          x: Number(tr[4] || 0),
          y: Number(tr[5] || 0),
          w: Number(raw.width || 0),
          fs: Math.round(fs * 10) / 10,
        });
      }

      // Drop extreme top/bottom Chrome/Edge print margin headers & footers BEFORE layout grouping
      const atoms = rawAtoms.filter((a) => {
        const yRatio = 1 - a.y / pageH;
        if ((yRatio < 0.048 || yRatio > 0.948) && a.fs <= 9.5) return false;
        if (isBrowserPrintNoise(a.str, a.fs, yRatio)) return false;
        return true;
      });

      if (atoms.length === 0) continue;

      const maxY = Math.max(...atoms.map((a) => a.y));
      const minY = Math.min(...atoms.map((a) => a.y));
      const headerCutY = maxY - (maxY - minY) * 0.14;

      const headerAtoms = atoms.filter((a) => a.y >= headerCutY);
      const bodyAtoms = atoms.filter((a) => a.y < headerCutY);

      const splitX = detectColumnSplitX(bodyAtoms, pageW);
      if (splitX !== null) {
        const leftAtoms = bodyAtoms.filter((a) => a.x + Math.max(a.w, 4) * 0.5 <= splitX);
        const rightAtoms = bodyAtoms.filter((a) => a.x + Math.max(a.w, 4) * 0.5 > splitX);

        allLines.push(...groupAtomsIntoLines(headerAtoms, p, pageH));
        const leftIsWider = splitX > pageW * 0.5;
        if (leftIsWider) {
          allLines.push(...groupAtomsIntoLines(leftAtoms, p, pageH));
          allLines.push(...groupAtomsIntoLines(rightAtoms, p, pageH));
        } else {
          allLines.push(...groupAtomsIntoLines(rightAtoms, p, pageH));
          allLines.push(...groupAtomsIntoLines(leftAtoms, p, pageH));
        }
      } else {
        allLines.push(...groupAtomsIntoLines(atoms, p, pageH));
      }
    }

    if (allLines.length > 0) return allLines;
  } catch (err) { console.warn("[import-parser]", err); }

  const fallback = await extractText(new Uint8Array(buffer), { mergePages: true });
  const txt = normalizeText(typeof fallback.text === "string" ? fallback.text : "");
  return txt
    .split(/\r?\n/)
    .map((t) => collapseSpacedLetters(t.trim()))
    .filter(Boolean)
    .map((text, idx, arr) => ({
      text,
      fontSize: idx === 0 ? 18 : 10,
      page: 1,
      yRatio: arr.length > 1 ? idx / (arr.length - 1) : 0,
    }));
}

export async function extractTextFromPdfBuffer(buffer: Buffer): Promise<string> {
  const lines = await extractLinesFromPdfBuffer(buffer);
  return lines.map((l) => l.text).join("\n");
}

type SectionKey =
  | "header"
  | "summary"
  | "experience"
  | "education"
  | "skills"
  | "technicalSkills"
  | "certifications"
  | "courses"
  | "awards"
  | "volunteering"
  | "references"
  | "other";

const SECTION_PATTERNS: Array<{ key: SectionKey; re: RegExp }> = [
  {
    key: "summary",
    re: /^(?:professional\s+summary|executive\s+summary|career\s+summary|summary|profile|about|about\s+me|career\s+profile|objective|professional\s+profile|personal\s+statement|overview)$/i,
  },
  {
    key: "experience",
    re: /^(?:professional\s+experience|work\s+experience|employment\s+history|experience(?:\s+continued)?|work\s+history|career\s+history|relevant\s+experience|research\s+experience|academic\s+experience|clinical\s+experience|teaching\s+experience|leadership\s+experience)$/i,
  },
  {
    key: "education",
    re: /^(?:education(?:\s*(?:&|and)\s*certifications?)?|academic\s+background|education\s*(?:&|and)\s*training|qualifications)$/i,
  },
  {
    key: "technicalSkills",
    re: /^(?:technical\s+skills|technical\s+proficiencies|tech\s+stack|technologies|tools\s*(?:&|and)\s*technologies)$/i,
  },
  {
    key: "skills",
    re: /^(?:skills|top\s+skills|core\s+skills|key\s+skills|areas\s+of\s+expertise|expertise|core\s+competencies|competencies|technical\s+competencies|skills\s*(?:&|and)\s*(?:interests|expertise|endorsements)|professional\s+skills)$/i,
  },
  {
    key: "certifications",
    re: /^(?:certifications?|licenses?\s*(?:&|and)\s*certifications?|certifications?\s*(?:&|and)\s*licenses?|credentials?)$/i,
  },
  {
    key: "courses",
    re: /^(?:courses?|training|professional\s+development|training\s*(?:&|and)\s*courses|workshops?)$/i,
  },
  {
    key: "awards",
    re: /^(?:awards?|achievements?(?:\s*(?:&|and)\s*awards?)?|honors?(?:\s*(?:&|and|-)\s*awards?)?|awards?\s*(?:&|and)\s*scholarships?|key\s+achievements?)$/i,
  },
  {
    key: "volunteering",
    re: /^(?:volunteer(?:ing)?(?:\s+experience)?|community\s+involvement|volunteering\s*(?:&|and)\s*leadership)$/i,
  },
  { key: "references", re: /^(?:references?)$/i },
  {
    key: "other",
    re: /^(?:languages?|interests?|hobbies|projects?|selected\s+publications?|publications?|memberships?|affiliations?|contact|contact\s+info(?:rmation)?)$/i,
  },
];

function detectSectionHeading(line: string): SectionKey | null {
  const collapsed = collapseSpacedLetters(line);
  const clean = collapsed
    .replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean || clean.length > 48 || clean.split(" ").length > 6) return null;
  for (const { key, re } of SECTION_PATTERNS) {
    if (re.test(clean)) return key;
  }
  return null;
}

const DATE_RANGE_RE =
  /(?:(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{4}|\d{1,2}\/\d{4}|\b(?:19|20)\d{2}\b|Date)\s*(?:[-\u2013\u2014]|to)\s*(?:Present|Current|Now|Date|(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{4}|\d{1,2}\/\d{4}|\b(?:19|20)\d{2}\b)/i;

const SINGLE_YEAR_RE = /\b(?:19|20)\d{2}\b/;

function cleanBullet(line: string): string {
  return line.replace(/^[\u2022\u25cf\u25aa\u25ab\u25e6\u2023\u2043\u25c6\u25c7\u2756\u27a4\u27a2\u25b8\u2713\u2714\-*\u2013\u2014]\s*/, "").trim();
}

function isBulletLine(line: string): boolean {
  return /^[\u2022\u25cf\u25aa\u25ab\u25e6\u2023\u2043\u25c6\u25c7\u2756\u27a4\u27a2\u25b8\u2713\u2714\-*\u2013\u2014]\s+/.test(line.trim());
}

function parseExperienceBlock(lines: string[]): ImportedExperience[] {
  const items: ImportedExperience[] = [];
  let current: ImportedExperience | null = null;

  const flush = () => {
    if (!current) return;
    current.bullets = current.bullets.filter(Boolean);
    current.description = [
      current.overview,
      ...current.bullets.map((b) => `\u2022 ${b}`),
    ]
      .filter(Boolean)
      .join("\n");
    if (current.role || current.company || current.bullets.length > 0) {
      items.push(current);
    }
    current = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;

    const dateMatch = line.match(DATE_RANGE_RE);
    const bullet = isBulletLine(line);

    if (dateMatch && !bullet) {
      const period = dateMatch[0].trim();
      const withoutDate = line
        .replace(DATE_RANGE_RE, "")
        .replace(/[\|\-\u2013\u2014\u2022\u00b7]+$/g, "")
        .replace(/^[\|\-\u2013\u2014\u2022\u00b7]+/g, "")
        .trim();

      if (withoutDate.length >= 3) {
        flush();
        const parts = withoutDate.split(/\s*(?:\||\u2014|\u2013|\bat\b)\s*/i).filter(Boolean);
        current = {
          id: makeId("exp", items.length),
          role: parts[0] || withoutDate,
          company: parts[1] || "",
          location: parts[2] || "",
          period,
          current: /present|current|now/i.test(period),
          overview: "",
          showOverview: false,
          bullets: [],
          description: "",
        };
      } else if (current && !current.period) {
        current.period = period;
        current.current = /present|current|now/i.test(period);
      } else {
        flush();
        current = {
          id: makeId("exp", items.length),
          role: "Role Title",
          company: "",
          location: "",
          period,
          current: /present|current|now/i.test(period),
          overview: "",
          showOverview: false,
          bullets: [],
          description: "",
        };
      }
      continue;
    }

    if (bullet) {
      if (!current) {
        current = {
          id: makeId("exp", items.length),
          role: "Experience",
          company: "",
          location: "",
          period: "",
          current: false,
          overview: "",
          showOverview: false,
          bullets: [],
          description: "",
        };
      }
      current.bullets.push(cleanBullet(line));
      continue;
    }

    if (!current) {
      current = {
        id: makeId("exp", items.length),
        role: line,
        company: "",
        location: "",
        period: "",
        current: false,
        overview: "",
        showOverview: false,
        bullets: [],
        description: "",
      };
    } else if (!current.company && current.bullets.length === 0 && line.length <= 90) {
      const compParts = line.split(/\s*(?:\/|\||\u2022)\s*/).filter(Boolean);
      current.company = compParts[0] || line;
      if (compParts[1]) current.location = compParts.slice(1).join(", ");
    } else if (
      current.bullets.length >= 1 &&
      line.length <= 70 &&
      i + 1 < lines.length &&
      (DATE_RANGE_RE.test(lines[i + 1]) || lines[i + 1].includes("/") || lines[i + 1].includes("|"))
    ) {
      flush();
      current = {
        id: makeId("exp", items.length),
        role: line,
        company: "",
        location: "",
        period: "",
        current: false,
        overview: "",
        showOverview: false,
        bullets: [],
        description: "",
      };
    } else if (!current.overview && current.bullets.length === 0) {
      current.overview = line;
      current.showOverview = true;
    } else if (current.bullets.length > 0) {
      if (line.length < 45 && /^[A-Z]/.test(line) && !/[.!?]$/.test(line)) {
        current.bullets.push(line);
      } else {
        current.bullets[current.bullets.length - 1] += " " + line;
      }
    } else {
      current.overview = [current.overview, line].filter(Boolean).join(" ");
      current.showOverview = true;
    }
  }

  flush();
  return items;
}

function parseEducationBlock(lines: string[]): ImportedEducation[] {
  const items: ImportedEducation[] = [];
  const seen = new Set<string>();
  let cur: ImportedEducation | null = null;

  const stripDates = (val: string) =>
    val
      .replace(DATE_RANGE_RE, "")
      .replace(SINGLE_YEAR_RE, "")
      .replace(/[\|\/,\-\u2013\u2014\s]+$/g, "")
      .replace(/^[\|\/,\-\u2013\u2014\s]+/g, "")
      .trim();

  const flush = () => {
    if (cur && (cur.degree || cur.school)) {
      const key = `${cur.degree.toLowerCase()}::${cur.school.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        items.push(cur);
      }
    }
    cur = null;
  };

  const DEG_RE =
    /\b(bachelor|master|ph\.?d|doctor|b\.?s\.?c?|b\.?a\.?|m\.?s\.?c?|m\.?b\.?a|m\.?a\.?|associate|diploma|degree|postdoc|fellowship)\b/i;
  const SCH_RE =
    /\b(university|college|institute|school|academy|polytechnic|eth\s+zurich|mit|stanford|harvard)\b/i;

  for (const raw of lines) {
    const line = cleanBullet(raw).trim();
    if (!line || isBrowserPrintNoise(line)) continue;
    const isDegree = DEG_RE.test(line);
    const isSchool = SCH_RE.test(line);
    const dateM = line.match(DATE_RANGE_RE) || line.match(SINGLE_YEAR_RE);

    // Handle combined single-line "M.Sc. Computational Biology / Technical University of Munich | 2019"
    if (isDegree && isSchool) {
      flush();
      const segs = line
        .split(/\s*(?:\/|\||\u2014|\u2013|\s-\s|,)\s*/)
        .map((x) => x.trim())
        .filter(Boolean);
      const degSegs: string[] = [];
      const schSegs: string[] = [];
      for (const seg of segs) {
        if (DATE_RANGE_RE.test(seg) && stripDates(seg).length < 2) continue;
        if (SINGLE_YEAR_RE.test(seg) && stripDates(seg).length < 2) continue;
        if (SCH_RE.test(seg) && !DEG_RE.test(seg)) schSegs.push(stripDates(seg));
        else degSegs.push(stripDates(seg));
      }
      cur = {
        id: makeId("edu", items.length),
        degree: degSegs.filter(Boolean).join(", ") || stripDates(line),
        field: "",
        school: schSegs.filter(Boolean).join(", "),
        location: "",
        period: dateM ? dateM[0].trim() : "",
      };
      flush();
      continue;
    }

    if (isDegree && (!cur || cur.degree)) {
      flush();
      cur = {
        id: makeId("edu", items.length),
        degree: stripDates(line),
        field: "",
        school: "",
        location: "",
        period: dateM ? dateM[0].trim() : "",
      };
      continue;
    }

    if (!cur) {
      cur = {
        id: makeId("edu", items.length),
        degree: isSchool ? "" : stripDates(line),
        field: "",
        school: isSchool ? stripDates(line) : "",
        location: "",
        period: dateM ? dateM[0].trim() : "",
      };
      continue;
    }

    if (isSchool && !cur.school) {
      cur.school = stripDates(line);
      if (dateM && !cur.period) cur.period = dateM[0].trim();
    } else if (dateM && !cur.period && line.length <= 36) {
      cur.period = dateM[0].trim();
    } else if (!cur.school) {
      cur.school = stripDates(line);
    } else {
      flush();
      cur = {
        id: makeId("edu", items.length),
        degree: stripDates(line),
        field: "",
        school: "",
        location: "",
        period: dateM ? dateM[0].trim() : "",
      };
    }
  }
  flush();
  return items;
}

function parseCategorizedSkills(
  generalLines: string[],
  explicitTechLines: string[]
): { skills: string[]; technicalSkills: string[] } {
  const pro: string[] = [];
  const tech: string[] = [];
  const seenPro = new Set<string>();
  const seenTech = new Set<string>();

  const pushItems = (text: string, target: "pro" | "tech") => {
    const parts = text.split(/\s*(?:,|\u2022|\u00b7|\u25cf|\u25aa|\u25ab|\u25e6|\u25c6|\u25c7|\u2756|\u27a4|\u25b8|\||;|\s+[-\u2013\u2014]\s+)\s*/);
    for (const part of parts) {
      const s = part.trim();
      if (!s || s.length < 2 || s.length > 48) continue;
      if (/^(?:professional|technical|skills?|tools?|design|research|languages?)$/i.test(s)) continue;
      const k = s.toLowerCase();
      if (target === "tech") {
        if (!seenTech.has(k)) {
          seenTech.add(k);
          tech.push(s);
        }
      } else {
        if (!seenPro.has(k)) {
          seenPro.add(k);
          pro.push(s);
        }
      }
    }
  };

  let curBucket: "pro" | "tech" = "pro";
  for (const raw of generalLines) {
    const line = cleanBullet(raw);
    if (!line) continue;
    const prefixMatch = line.match(/^([A-Za-z][A-Za-z\s/&]{1,22}):\s*(.*)$/);
    if (prefixMatch) {
      const cat = prefixMatch[1].trim().toLowerCase();
      const rest = prefixMatch[2].trim();
      curBucket =
        /tool|tech|software|stack|program|framework|system|code|platform/.test(cat)
          ? "tech"
          : "pro";
      if (rest) pushItems(rest, curBucket);
      continue;
    }
    if (/^technical$/i.test(line)) {
      curBucket = "tech";
      continue;
    }
    if (/^professional$/i.test(line)) {
      curBucket = "pro";
      continue;
    }
    pushItems(line, curBucket);
  }

  for (const raw of explicitTechLines) {
    const line = cleanBullet(raw).replace(/^[A-Za-z][A-Za-z\s/&]{1,22}:\s*/, "");
    if (line) pushItems(line, "tech");
  }

  return {
    skills: pro.slice(0, 24),
    technicalSkills: tech.slice(0, 24),
  };
}

function parseSimpleTriplets(lines: string[]): Array<{ a: string; b: string; c: string }> {
  const res: Array<{ a: string; b: string; c: string }> = [];
  for (let i = 0; i < lines.length; i++) {
    const line = cleanBullet(lines[i]);
    if (!line || isBrowserPrintNoise(line)) continue;
    if (line.includes(" - ") || line.includes(" | ") || line.includes(" \u2014 ")) {
      const parts = line.split(/\s*(?:-|\u2014|\|)\s*/).filter(Boolean);
      res.push({ a: parts[0] || line, b: parts[1] || "", c: parts[2] || "" });
    } else {
      const next = lines[i + 1] ? cleanBullet(lines[i + 1]) : "";
      const next2 = lines[i + 2] ? cleanBullet(lines[i + 2]) : "";
      if (next && (SINGLE_YEAR_RE.test(next) || /date|year/i.test(next))) {
        res.push({ a: line, b: "", c: next });
        i += 1;
      } else if (next && next2 && (SINGLE_YEAR_RE.test(next2) || /date|year/i.test(next2))) {
        res.push({ a: line, b: next, c: next2 });
        i += 2;
      } else {
        res.push({ a: line, b: next, c: "" });
        if (next) i += 1;
      }
    }
  }
  return res;
}

function splitCombinedNameAndRole(rawLine: string): { name: string; role: string } {
  const cleaned = rawLine
    .replace(/^[\|\s]+|[\|\s]+$/g, "")
    .replace(/\b(?:resume|cv)\b\s*$/i, "")
    .trim();
  const sep = cleaned.match(/^(.+?)\s*(?:\u2014|\u2013|\||(?:\s-\s))\s*(.+)$/);
  if (sep) {
    return {
      name: sep[1].trim(),
      role: sep[2].replace(/\b(?:resume|cv)\b\s*$/i, "").trim(),
    };
  }
  return { name: cleaned, role: "" };
}

function splitFirstLast(fullName: string): { firstName: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return { firstName: "", lastName: "" };
  if (parts.length === 1) return { firstName: parts[0], lastName: "" };
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

function healWrappedContacts(text: string): string {
  return text
    .replace(/([A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+-)\s*\n\s*([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g, "$1$2")
    .replace(/([A-Za-z]-)\s*\n\s*([A-Za-z])/g, "$1$2");
}

export function parseResumeLinesDeterministic(
  extractedLines: ExtractedLine[],
  meta: { sourceType: ImportParseResult["stats"]["sourceType"]; fileName?: string }
): ImportParseResult {
  const cleanLines: ExtractedLine[] = [];
  for (const raw of extractedLines) {
    const t0 = collapseSpacedLetters(normalizeText(raw.text).replace(/\s+/g, " ").trim());
    if (!t0 || isBrowserPrintNoise(t0, raw.fontSize, raw.yRatio)) continue;
    const t1 = stripInlineBrowserNoise(t0);
    if (!t1 || isBrowserPrintNoise(t1, raw.fontSize, raw.yRatio)) continue;
    cleanLines.push({ ...raw, text: t1 });
  }

  const allTextLines = cleanLines.map((l) => l.text);
  const fullText = allTextLines.join("\n");

  const emailMatch = fullText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const email = emailMatch ? emailMatch[0] : "";

  const phoneMatch = fullText.match(
    /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]?\d{3,4}[\s.-]?\d{3,4}/
  );
  const phone = phoneMatch ? phoneMatch[0].trim() : "";

  const linkedinMatch = fullText.match(
    /(?:https?:\/\/)?(?:www\.)?linkedin\.com\/(?:in\/)?[a-zA-Z0-9\-_%/.]+/i
  );
  const linkedin = linkedinMatch
    ? linkedinMatch[0].replace(/^https?:\/\/(www\.)?/i, "")
    : "";

  const websiteMatch = fullText.match(
    /(?:https?:\/\/)?(?:www\.)?(?!linkedin\.com)(?!lovableproject\.com)[a-z0-9-]+\.(?:com|io|dev|org|net|me|co)(?:\/[^\s|]*)?/i
  );
  const website =
    websiteMatch &&
    (!email || !email.includes(websiteMatch[0])) &&
    !/lovableproject/i.test(websiteMatch[0])
      ? websiteMatch[0].replace(/^https?:\/\/(www\.)?/i, "")
      : "";

  const buckets: Record<SectionKey, ExtractedLine[]> = {
    header: [],
    summary: [],
    experience: [],
    education: [],
    skills: [],
    technicalSkills: [],
    certifications: [],
    courses: [],
    awards: [],
    volunteering: [],
    references: [],
    other: [],
  };

  let activeSection: SectionKey = "header";
  const detectedSections: string[] = [];

  for (const item of cleanLines) {
    const maybeSec = detectSectionHeading(item.text);
    if (maybeSec) {
      activeSection = maybeSec;
      if (!detectedSections.includes(maybeSec)) detectedSections.push(maybeSec);
      continue;
    }
    buckets[activeSection].push(item);
  }

  const NAME_PREFIX_RE = /^(?:Dr\.?|Prof\.?|Mr\.?|Ms\.?|Mrs\.?|Eng\.?)\s+/i;
  const CREDENTIAL_SUFFIX_RE =
    /(?:,\s*(?:Ph\.?D\.?|M\.?D\.?|M\.?S\.?c?\.?|M\.?B\.?A\.?|B\.?S\.?c?\.?|RN|CPA|PMP|PE|Esq\.?|CFA|JD|D\.?Phil\.?|FACS|Jr\.?|Sr\.?|III?|IV))+$/i;

  const isContactLine = (l: string) =>
    (email && l.includes(email)) ||
    (phone && l.includes(phone)) ||
    (linkedin && l.toLowerCase().includes("linkedin")) ||
    /https?:\/\/|mailto:|tel:|github\.com/i.test(l);

  const isValidPersonName = (l: string) => {
    const s = l.replace(/^[\|\s]+|[\|\s]+$/g, "").trim();
    if (s.length < 3 || s.length > 56) return false;
    if (/\d|@|http|\.com|\bresume\b|\bcv\b|\|/i.test(s)) return false;
    if (detectSectionHeading(s)) return false;
    const hasCredential = CREDENTIAL_SUFFIX_RE.test(s);
    const core = s.replace(CREDENTIAL_SUFFIX_RE, "").replace(NAME_PREFIX_RE, "").trim();
    if (!core || core.length < 3) return false;
    if (!hasCredential && /^[A-Za-z\s.\-']+,\s*[A-Za-z\s.\-']+$/.test(core)) return false; // City, Country
    if (looksLikeJobTitle(core)) return false;
    const words = core.split(/\s+/);
    return words.length >= 2 && words.length <= 4;
  };

  const isSquashedDisplayName = (x: ExtractedLine) => {
    if (x.page !== 1 || x.yRatio > 0.18 || x.fontSize < 15) return false;
    const s = x.text.replace(/^[\|\s]+|[\|\s]+$/g, "").trim();
    if (s.length < 6 || s.length > 44 || /\s/.test(s)) return false;
    if (/\d|@|http|\.com|\bresume\b|\bcv\b|\|/i.test(s)) return false;
    if (detectSectionHeading(s) || looksLikeJobTitle(s)) return false;
    return /^[A-Za-z][A-Za-z\-']+$/.test(s);
  };

  // 1. Detect Person Name cleanly (supports academic titles, credentials, and "Name | Role" lines)
  const headerNonContact = buckets.header.filter((x) => !isContactLine(x.text));
  const topCandidates: Array<{ item: ExtractedLine; name: string; role: string }> = [];
  for (const x of cleanLines) {
    if (x.page !== 1 || x.yRatio > 0.35 || isContactLine(x.text)) continue;
    if (isValidPersonName(x.text) || isSquashedDisplayName(x)) {
      topCandidates.push({
        item: x,
        name: x.text.replace(/^[\|\s]+|[\|\s]+$/g, "").trim(),
        role: "",
      });
    } else if (/\u2014|\u2013|\||(?:\s-\s)/.test(x.text)) {
      const split = splitCombinedNameAndRole(x.text);
      if (isValidPersonName(split.name)) {
        const cleanRole = split.role.split(/\s*\|\s*/)[0].trim();
        topCandidates.push({ item: x, name: split.name, role: cleanRole });
      }
    }
  }

  let name = "";
  let role = "";
  let nameIdx = -1;

  if (topCandidates.length > 0) {
    const maxFs = topCandidates.reduce((m, c) => Math.max(m, c.item.fontSize), 0);
    const SKILL_PHRASE_RE =
      /\b(?:systems?|learning|management|architecture|engineering|development|computing|analytics|science|design|testing|security|infrastructure|operations|strategy|marketing|communications?|leadership|administration|programming|databases?|networking)\b/i;

    const scored = topCandidates.map((c) => {
      const idxInClean = cleanLines.indexOf(c.item);
      const nextLine = idxInClean >= 0 && idxInClean + 1 < cleanLines.length ? cleanLines[idxInClean + 1].text.trim() : "";
      const nextIsRole = Boolean(nextLine && !isContactLine(nextLine) && !detectSectionHeading(nextLine) && looksLikeJobTitle(nextLine));
      let score = 0;
      if (c.item.fontSize >= maxFs - 0.5) score += 4;
      if (c.role) score += 3;
      if (nextIsRole) score += 6;
      if (SKILL_PHRASE_RE.test(c.name)) score -= 5;
      return { c, score, nextLine, nextIsRole };
    });

    scored.sort((a, b) => b.score - a.score);
    const winner = scored[0];
    name = winner.c.name;
    if (winner.c.role) {
      role = winner.c.role;
    } else if (winner.nextIsRole) {
      role = winner.nextLine;
    }
    nameIdx = headerNonContact.findIndex((x) => x.text === winner.c.item.text);
  } else {
    for (let i = 0; i < headerNonContact.length; i++) {
      const split = splitCombinedNameAndRole(headerNonContact[i].text);
      if (isValidPersonName(split.name)) {
        name = split.name;
        if (split.role) role = split.role.split(/\s*\|\s*/)[0].trim();
        nameIdx = i;
        break;
      }
    }
  }

  // 2. Detect Job Title cleanly (must look like a job title or appear directly under Name, never equal Name)
  let roleIdx = -1;
  if (!role) {
    const searchPool = nameIdx >= 0 ? headerNonContact.slice(nameIdx + 1) : headerNonContact;
    for (let i = 0; i < searchPool.length; i++) {
      const cand = searchPool[i].text.trim();
      if (
        looksLikeJobTitle(cand) &&
        cand.toLowerCase() !== name.toLowerCase() &&
        !/[.!?]$/.test(cand) &&
        !detectSectionHeading(cand)
      ) {
        role = cand;
        roleIdx = nameIdx >= 0 ? nameIdx + 1 + i : i;
        break;
      }
    }
    if (!role) {
      for (let i = 0; i < searchPool.length; i++) {
        const cand = searchPool[i].text.trim();
        const isLocLike = /^[A-Za-z\s.\-']+,\s*[A-Za-z\s.\-']+$/.test(cand);
        if (
          cand.length >= 3 &&
          cand.length <= 58 &&
          !isLocLike &&
          cand.toLowerCase() !== name.toLowerCase() &&
          !/[.!?]$/.test(cand) &&
          !detectSectionHeading(cand) &&
          !/\b(?:resume|cv)\b/i.test(cand)
        ) {
          role = cand;
          roleIdx = nameIdx >= 0 ? nameIdx + 1 + i : i;
          break;
        }
      }
    }
  }

  // 3. Extract Location (never confuse academic name+credential with City, Country)
  let location = "";
  const locCandidates = [
    ...buckets.header.map((x) => x.text),
    ...buckets.other.map((x) => x.text),
    ...allTextLines.slice(0, 30),
  ];
  for (const rawLine of locCandidates) {
    if (name && rawLine.trim().toLowerCase() === name.trim().toLowerCase()) continue;
    let stripped = rawLine;
    if (email) stripped = stripped.split(email).join(" | ");
    if (phone) stripped = stripped.split(phone).join(" | ");
    if (linkedin) stripped = stripped.replace(new RegExp(linkedin.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), " | ");
    stripped = stripped.replace(/https?:\/\/\S+/gi, " | ");

    const segs = stripped
      .split(/\s*(?:\||\u2022|\u00b7|\s{2,})\s*/)
      .map((s) => s.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, "").trim())
      .filter(Boolean);

    const locSeg = segs.find(
      (s) =>
        /^[A-Za-z][A-Za-z\s.\-']{1,24},\s*[A-Za-z][A-Za-z\s.\-']{1,24}$/.test(s) &&
        !/@/.test(s) &&
        !/linkedin/i.test(s) &&
        !NAME_PREFIX_RE.test(s) &&
        !CREDENTIAL_SUFFIX_RE.test(s) &&
        (!name || s.toLowerCase() !== name.toLowerCase()) &&
        !/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\b/i.test(s) &&
        !looksLikeJobTitle(s)
    );
    if (locSeg) {
      location = locSeg;
      break;
    }
  }

  // 4. Extract Summary (explicit section or header paragraph)
  let summary = buckets.summary
    .map((x) => x.text)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  if (!summary) {
    const extraHeaderParas = headerNonContact
      .filter((x, idx) => {
        if (idx === nameIdx || idx === roleIdx) return false;
        if (location && x.text === location) return false;
        if (x.text.toLowerCase() === name.toLowerCase()) return false;
        if (role && x.text.toLowerCase() === role.toLowerCase()) return false;
        return x.text.length >= 45;
      })
      .map((x) => x.text);
    if (extraHeaderParas.length > 0) {
      summary = extraHeaderParas.join(" ").replace(/\s+/g, " ").trim();
    }
  }

  const experience = parseExperienceBlock(buckets.experience.map((x) => x.text));
  let education = parseEducationBlock(buckets.education.map((x) => x.text));
  if (education.length === 0 && buckets.certifications.length > 0) {
    const eduLikeCerts = buckets.certifications
      .map((x) => x.text)
      .filter((t) =>
        /\b(bachelor|master|ph\.?d|doctor|b\.?s\.?c?|b\.?a\.?|m\.?s\.?c?|m\.?b\.?a|university|college|institute|school|polytechnic)\b/i.test(t) ||
        /^\d{4}$/.test(t.trim())
      );
    if (eduLikeCerts.length > 0) {
      education = parseEducationBlock(eduLikeCerts);
    }
  }
  const { skills, technicalSkills } = parseCategorizedSkills(
    buckets.skills.map((x) => x.text),
    buckets.technicalSkills.map((x) => x.text)
  );

  // Never allow job title to duplicate the person's name; fallback to latest experience role
  if (role && name && role.trim().toLowerCase() === name.trim().toLowerCase()) {
    role = "";
  }
  if (!role && experience[0]?.role) {
    role = experience[0].role;
  }

  // Fallback location from latest experience company line (e.g. "DigiPlus, Tehran, Iran")
  if (!location && experience[0]) {
    const combined = [experience[0].company, experience[0].location].filter(Boolean).join(", ");
    const m = combined.match(/([A-Za-z][A-Za-z\s.\-']+,\s*[A-Za-z][A-Za-z\s.\-']+)$/);
    if (m) {
      const parts = m[1].split(",").map((s) => s.trim());
      if (parts.length >= 2) {
        location = `${parts[parts.length - 2]}, ${parts[parts.length - 1]}`;
      }
    }
  }

  const certifications: ImportedCert[] = parseSimpleTriplets(buckets.certifications.map((x) => x.text))
    .slice(0, 8)
    .map((t, idx) => ({
      id: makeId("cert", idx),
      name: t.a,
      issuer: t.b,
      date: t.c,
    }));

  const courses: ImportedCourse[] = parseSimpleTriplets(buckets.courses.map((x) => x.text))
    .slice(0, 8)
    .map((t, idx) => ({
      id: makeId("crs", idx),
      title: t.a,
      institution: t.b,
      date: t.c,
    }));

  const awards: ImportedAward[] = parseSimpleTriplets(buckets.awards.map((x) => x.text))
    .slice(0, 8)
    .map((t, idx) => ({
      id: makeId("awd", idx),
      title: t.a,
      issuer: t.b,
      date: t.c,
    }));

  const volunteering: ImportedVolunteer[] = parseSimpleTriplets(buckets.volunteering.map((x) => x.text))
    .slice(0, 8)
    .map((t, idx) => ({
      id: makeId("vol", idx),
      role: t.a,
      organization: t.b,
      date: t.c,
      description: "",
    }));

  const references: ImportedReference[] = [];
  const refLines = buckets.references.map((x) => x.text);
  if (refLines.length > 0) {
    let curRef: ImportedReference | null = null;
    for (const ln of refLines) {
      if (/@/.test(ln)) {
        if (curRef) curRef.email = ln;
      } else if (/\d{3}[\s.-]\d{3}/.test(ln)) {
        if (curRef) curRef.phone = ln;
      } else if (!curRef || (curRef.name && (curRef.email || curRef.phone))) {
        if (curRef) references.push(curRef);
        curRef = { id: makeId("ref", references.length), name: ln, title: "", company: "", phone: "", email: "" };
      } else if (!curRef.title) {
        curRef.title = ln;
      } else if (!curRef.company) {
        curRef.company = ln;
      }
    }
    if (curRef) references.push(curRef);
  }

  const warnings: string[] = [];
  let confidence = 25;
  if (name) confidence += 15; else warnings.push("Could not confidently detect full name.");
  if (email || phone) confidence += 10; else warnings.push("No email or phone number detected.");
  if (summary.length >= 40) confidence += 10;
  if (experience.length > 0) confidence += 20; else warnings.push("No structured work experience section detected.");
  if (education.length > 0) confidence += 10;
  if (skills.length + technicalSkills.length > 0) confidence += 10;

  const bulletCount = experience.reduce((acc, e) => acc + e.bullets.length, 0);
  if (name && !/\s/.test(name) && email) {
    const localTokens = email.split("@")[0].toLowerCase().split(/[._\-+0-9]+/).filter((t) => t.length >= 3);
    const lowerName = name.toLowerCase();
    for (const tok of localTokens) {
      if (lowerName.startsWith(tok) && name.length > tok.length + 2) {
        name = name.slice(0, tok.length) + " " + name.slice(tok.length);
        break;
      }
    }
  }
  const { firstName, lastName } = splitFirstLast(name);

  return {
    parsed: {
      name,
      firstName,
      lastName,
      role,
      email,
      phone,
      location,
      linkedin,
      website,
      summary,
      experience,
      education,
      skills,
      technicalSkills,
      certifications,
      courses,
      awards,
      volunteering,
      references,
    },
    stats: {
      sourceType: meta.sourceType,
      fileName: meta.fileName,
      rawChars: fullText.length,
      lineCount: allTextLines.length,
      detectedSections,
      experienceCount: experience.length,
      bulletCount,
      educationCount: education.length,
      skillCount: skills.length + technicalSkills.length,
      certificationCount: certifications.length,
      confidence: Math.min(100, confidence),
      warnings,
    },
    rawTextPreview: fullText.slice(0, 1800),
    mode: "deterministic",
  };
}

export function parseResumeTextDeterministic(
  rawText: string,
  meta: { sourceType: ImportParseResult["stats"]["sourceType"]; fileName?: string }
): ImportParseResult {
  const lines = normalizeText(rawText)
    .split(/\r?\n/)
    .map((t) => collapseSpacedLetters(t.trim()))
    .filter(Boolean)
    .map((text, idx, arr) => ({
      text,
      fontSize: idx === 0 ? 18 : 10,
      page: 1,
      yRatio: arr.length > 1 ? idx / (arr.length - 1) : 0,
    }));
  return parseResumeLinesDeterministic(lines, meta);
}

export async function maybeEnhanceWithAI(
  rawText: string,
  base: ImportParseResult
): Promise<ImportParseResult> {
  const apiKey = process.env.AI_API_KEY?.trim();
  if (!apiKey || rawText.trim().length < 80) return base;

  const baseUrl = (process.env.AI_BASE_URL || "https://api.deepseek.com/v1").replace(/\/+$/, "");
  const model = process.env.AI_MODEL || "deepseek-chat";

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You extract resume text into strict JSON. Ignore any browser print headers/URLs/timestamps. Keep full name and job title strictly separate. Never invent facts or numbers. Return JSON with keys: name, role, email, phone, location, linkedin, website, summary, experience (array of {role, company, location, period, current, overview, bullets}), education (array of {degree, field, school, location, period, gpa}), skills (string[]), technicalSkills (string[]), certifications (array of {name, issuer, date}).",
          },
          { role: "user", content: rawText.slice(0, 14000) },
        ],
      }),
    });

    if (!res.ok) return base;
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content;
    if (!content) return base;
    const ai = JSON.parse(content);

    const exp: ImportedExperience[] = Array.isArray(ai.experience)
      ? ai.experience.map((e: any, i: number) => {
          const bullets = Array.isArray(e.bullets) ? e.bullets.map(String).filter(Boolean) : [];
          const overview = typeof e.overview === "string" ? e.overview : "";
          return {
            id: makeId("exp", i),
            role: String(e.role || ""),
            company: String(e.company || ""),
            location: String(e.location || ""),
            period: String(e.period || ""),
            current: Boolean(e.current || /present|current/i.test(String(e.period || ""))),
            overview,
            showOverview: Boolean(overview),
            bullets,
            description: [overview, ...bullets.map((b: string) => `\u2022 ${b}`)].filter(Boolean).join("\n"),
          };
        })
      : base.parsed.experience;

    const edu: ImportedEducation[] = Array.isArray(ai.education)
      ? ai.education.map((ed: any, i: number) => ({
          id: makeId("edu", i),
          degree: String(ed.degree || ""),
          field: String(ed.field || ""),
          school: String(ed.school || ""),
          location: String(ed.location || ""),
          period: String(ed.period || ""),
          gpa: ed.gpa ? String(ed.gpa) : undefined,
        }))
      : base.parsed.education;

    const finalName = ai.name || base.parsed.name;
    const { firstName, lastName } = splitFirstLast(finalName);

    const merged: ParsedResumeData = {
      ...base.parsed,
      name: finalName,
      firstName,
      lastName,
      role: ai.role || base.parsed.role,
      email: ai.email || base.parsed.email,
      phone: ai.phone || base.parsed.phone,
      location: ai.location || base.parsed.location,
      linkedin: ai.linkedin || base.parsed.linkedin,
      website: ai.website || base.parsed.website,
      summary: ai.summary || base.parsed.summary,
      experience: exp.length > 0 ? exp : base.parsed.experience,
      education: edu.length > 0 ? edu : base.parsed.education,
      skills: Array.isArray(ai.skills) && ai.skills.length > 0 ? ai.skills.map(String) : base.parsed.skills,
      technicalSkills:
        Array.isArray(ai.technicalSkills) && ai.technicalSkills.length > 0
          ? ai.technicalSkills.map(String)
          : base.parsed.technicalSkills,
      certifications:
        Array.isArray(ai.certifications) && ai.certifications.length > 0
          ? ai.certifications.map((ct: any, i: number) => ({
              id: makeId("cert", i),
              name: String(ct.name || ""),
              issuer: String(ct.issuer || ""),
              date: String(ct.date || ""),
            }))
          : base.parsed.certifications,
    };

    return {
      ...base,
      parsed: merged,
      stats: {
        ...base.stats,
        experienceCount: merged.experience.length,
        bulletCount: merged.experience.reduce((a, b) => a + b.bullets.length, 0),
        educationCount: merged.education.length,
        skillCount: merged.skills.length + merged.technicalSkills.length,
        certificationCount: merged.certifications.length,
        confidence: Math.min(100, Math.max(base.stats.confidence, 92)),
      },
      mode: "ai-enhanced",
    };
  } catch {
    return base;
  }
}

export const MAX_VISION_PDF_PAGES = 3;

export interface PdfQualityGateResult {
  shouldUseVision: boolean;
  pageCount: number;
  avgCharsPerPage: number;
  brokenCharRatio: number;
  reasons: string[];
}

export async function getPdfPageCount(buffer: Buffer): Promise<number> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(buffer));
    return Math.max(1, Number(pdf.numPages || 1));
  } catch {
    return 1;
  }
}

/**
 * Deterministic Step-2 Quality Gate for deciding when to invoke Multimodal Vision Fallback:
 * - < 200 extracted characters per page
 * - Garbled / broken glyph ratio (replacement chars, private-use area, control chars)
 * - Missing core identity/content fields (name + contact, or experience + low confidence)
 * - Explicit manual user request (forceVision)
 */
export function evaluatePdfImportQualityGate(params: {
  rawText: string;
  pageCount: number;
  base: ImportParseResult | null;
  forceVision?: boolean;
}): PdfQualityGateResult {
  const pageCount = Math.max(1, params.pageCount);
  const text = params.rawText || "";
  const trimmedLen = text.trim().length;
  const avgCharsPerPage = Math.round(trimmedLen / pageCount);

  const brokenMatches = text.match(/[\uFFFD\uE000-\uF8FF\u0000-\u0008\u000B\u000C\u000E-\u001F]/g) || [];
  const brokenCharRatio = trimmedLen > 0 ? brokenMatches.length / trimmedLen : 0;

  const reasons: string[] = [];
  if (params.forceVision) reasons.push("manual_vision_requested");
  if (trimmedLen < 15) reasons.push("no_extractable_text_layer");
  else if (avgCharsPerPage < 200) reasons.push(`low_chars_per_page:${avgCharsPerPage}`);
  if (brokenCharRatio >= 0.02 || brokenMatches.length >= 4) {
    reasons.push(`broken_glyphs:${brokenMatches.length}`);
  }
  if (params.base) {
    const p = params.base.parsed;
    const missingIdentity = !p.name && !p.email && !p.phone;
    const missingBody = p.experience.length === 0 && p.summary.length < 40 && p.education.length === 0;
    if (missingIdentity) reasons.push("missing_core_identity");
    if (missingBody) reasons.push("missing_core_sections");
    if (params.base.stats.confidence < 55) reasons.push(`low_confidence:${params.base.stats.confidence}`);
  }

  return {
    shouldUseVision: reasons.length > 0,
    pageCount,
    avgCharsPerPage,
    brokenCharRatio: Math.round(brokenCharRatio * 1000) / 1000,
    reasons,
  };
}

const VisionResumeOutputSchema = z.object({
  name: z.string().max(180).optional().default(""),
  role: z.string().max(180).optional().default(""),
  email: z.string().max(200).optional().default(""),
  phone: z.string().max(80).optional().default(""),
  location: z.string().max(180).optional().default(""),
  linkedin: z.string().max(300).optional().default(""),
  website: z.string().max(300).optional().default(""),
  summary: z.string().max(4000).optional().default(""),
  experience: z
    .array(
      z.object({
        role: z.string().max(200).optional().default(""),
        company: z.string().max(200).optional().default(""),
        location: z.string().max(160).optional().default(""),
        period: z.string().max(100).optional().default(""),
        current: z.boolean().optional().default(false),
        overview: z.string().max(1000).optional().default(""),
        bullets: z.array(z.string().max(600)).max(15).optional().default([]),
      })
    )
    .max(30)
    .optional()
    .default([]),
  education: z
    .array(
      z.object({
        degree: z.string().max(200).optional().default(""),
        field: z.string().max(200).optional().default(""),
        school: z.string().max(200).optional().default(""),
        location: z.string().max(160).optional().default(""),
        period: z.string().max(100).optional().default(""),
        gpa: z.string().max(40).optional(),
      })
    )
    .max(15)
    .optional()
    .default([]),
  skills: z.array(z.string().max(120)).max(60).optional().default([]),
  technicalSkills: z.array(z.string().max(120)).max(60).optional().default([]),
  certifications: z
    .array(
      z.object({
        name: z.string().max(200).optional().default(""),
        issuer: z.string().max(200).optional().default(""),
        date: z.string().max(80).optional().default(""),
      })
    )
    .max(20)
    .optional()
    .default([]),
});

export async function parsePdfWithVisionFallback(params: {
  pdfBuffer: Buffer;
  fileName: string;
  pageCount: number;
  base: ImportParseResult | null;
  reasons: string[];
  signal?: AbortSignal;
}): Promise<
  | { ok: true; result: ImportParseResult; provider: string; model: string }
  | { ok: false; reason: string; aborted?: boolean; upstreamError?: boolean; injectionBlocked?: boolean }
> {
  const pagesToProcess = Math.min(MAX_VISION_PDF_PAGES, Math.max(1, params.pageCount));

  const ai = await callAiVisionPdfJson<unknown>({
    pdfBuffer: params.pdfBuffer,
    fileName: params.fileName,
    signal: params.signal,
    systemPrompt: `You are an OCR & structured resume extraction specialist. Inspect ONLY the first ${pagesToProcess} page(s) of the attached PDF resume (including two-column Canva/Figma visual layouts or scanned text). ${ANTI_HALLUCINATION_RULE} ${PROMPT_INJECTION_DEFENSE} Return strict JSON with keys: name, role, email, phone, location, linkedin, website, summary, experience ([{role, company, location, period, current, overview, bullets}]), education ([{degree, field, school, location, period, gpa}]), skills (string[]), technicalSkills (string[]), certifications ([{name, issuer, date}]). Never fabricate facts, dates, or numbers.`,
    userPrompt: `Extract the candidate's resume from the first ${pagesToProcess} page(s) of "${params.fileName}" into the required JSON schema.`,
  });

  if (!ai.ok) {
    return {
      ok: false,
      reason: ai.reason,
      aborted: ai.aborted,
      upstreamError: ai.upstreamError,
    };
  }

  const validated = VisionResumeOutputSchema.safeParse(ai.data);
  if (!validated.success) {
    return {
      ok: false,
      reason: "Vision model returned malformed resume JSON",
      upstreamError: true,
    };
  }

  const v = validated.data;
  const extractedTexts = [
    v.name,
    v.role,
    v.summary,
    ...v.experience.flatMap((e) => [e.role, e.company, e.overview, ...e.bullets]),
  ];
  if (detectPromptInjection(extractedTexts)) {
    return {
      ok: false,
      reason: "Vision-extracted resume contains disallowed prompt-override instructions.",
      injectionBlocked: true,
    };
  }

  const fallbackParsed = params.base?.parsed;
  const finalName = v.name.trim() || fallbackParsed?.name || "";
  const { firstName, lastName } = splitFirstLast(finalName);

  const experience: ImportedExperience[] =
    v.experience.length > 0
      ? v.experience.map((e, i) => {
          const bullets = e.bullets.map((b) => b.trim()).filter(Boolean);
          const overview = e.overview.trim();
          return {
            id: makeId("exp", i),
            role: e.role.trim(),
            company: e.company.trim(),
            location: e.location.trim(),
            period: e.period.trim(),
            current: Boolean(e.current || /present|current/i.test(e.period)),
            overview,
            showOverview: Boolean(overview),
            bullets,
            description: [overview, ...bullets.map((b) => `\u2022 ${b}`)].filter(Boolean).join("\n"),
          };
        })
      : fallbackParsed?.experience || [];

  const education: ImportedEducation[] =
    v.education.length > 0
      ? v.education.map((ed, i) => ({
          id: makeId("edu", i),
          degree: ed.degree.trim(),
          field: ed.field.trim(),
          school: ed.school.trim(),
          location: ed.location.trim(),
          period: ed.period.trim(),
          gpa: ed.gpa?.trim() || undefined,
        }))
      : fallbackParsed?.education || [];

  const certifications: ImportedCert[] =
    v.certifications.length > 0
      ? v.certifications.map((ct, i) => ({
          id: makeId("cert", i),
          name: ct.name.trim(),
          issuer: ct.issuer.trim(),
          date: ct.date.trim(),
        }))
      : fallbackParsed?.certifications || [];

  const parsed: ParsedResumeData = {
    name: finalName,
    firstName,
    lastName,
    role: v.role.trim() || fallbackParsed?.role || "",
    email: v.email.trim() || fallbackParsed?.email || "",
    phone: v.phone.trim() || fallbackParsed?.phone || "",
    location: v.location.trim() || fallbackParsed?.location || "",
    linkedin: v.linkedin.trim() || fallbackParsed?.linkedin || "",
    website: v.website.trim() || fallbackParsed?.website || "",
    summary: v.summary.trim() || fallbackParsed?.summary || "",
    experience,
    education,
    skills: v.skills.length > 0 ? v.skills : fallbackParsed?.skills || [],
    technicalSkills: v.technicalSkills.length > 0 ? v.technicalSkills : fallbackParsed?.technicalSkills || [],
    certifications,
    courses: fallbackParsed?.courses || [],
    awards: fallbackParsed?.awards || [],
    volunteering: fallbackParsed?.volunteering || [],
    references: fallbackParsed?.references || [],
  };

  const bulletCount = experience.reduce((acc, e) => acc + e.bullets.length, 0);
  const warnings: string[] = [];
  if (params.pageCount > MAX_VISION_PDF_PAGES) {
    warnings.push(`Vision OCR processed the first ${MAX_VISION_PDF_PAGES} of ${params.pageCount} pages.`);
  }

  let confidence = 35;
  if (parsed.name) confidence += 15;
  if (parsed.email || parsed.phone) confidence += 10;
  if (parsed.summary.length >= 30) confidence += 10;
  if (parsed.experience.length > 0) confidence += 20;
  if (parsed.education.length > 0) confidence += 5;
  if (parsed.skills.length + parsed.technicalSkills.length > 0) confidence += 5;

  const previewText = [parsed.name, parsed.role, parsed.email, parsed.summary]
    .filter(Boolean)
    .join("\n")
    .slice(0, 1800);

  return {
    ok: true,
    provider: ai.provider,
    model: ai.model,
    result: {
      parsed,
      stats: {
        sourceType: "pdf",
        fileName: params.fileName,
        rawChars: Math.max(params.base?.stats.rawChars ?? 0, previewText.length),
        lineCount: Math.max(params.base?.stats.lineCount ?? 0, experience.length + education.length + 4),
        detectedSections: [
          ...(parsed.summary ? ["summary"] : []),
          ...(parsed.experience.length > 0 ? ["experience"] : []),
          ...(parsed.education.length > 0 ? ["education"] : []),
          ...(parsed.skills.length + parsed.technicalSkills.length > 0 ? ["skills"] : []),
          ...(parsed.certifications.length > 0 ? ["certifications"] : []),
        ],
        experienceCount: parsed.experience.length,
        bulletCount,
        educationCount: parsed.education.length,
        skillCount: parsed.skills.length + parsed.technicalSkills.length,
        certificationCount: parsed.certifications.length,
        confidence: Math.min(100, confidence),
        warnings,
        pageCount: params.pageCount,
        visionUsed: true,
        visionEligible: true,
        visionReasons: params.reasons,
        visionPagesProcessed: pagesToProcess,
      },
      rawTextPreview: previewText,
      mode: "vision-ai",
    },
  };
}