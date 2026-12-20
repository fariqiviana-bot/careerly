import { randomUUID } from "crypto";
import { z } from "zod";
import type { User } from "@prisma/client";
import { prisma } from "@/lib/server/prisma";
import { withKeyLock } from "@/lib/server/concurrency";
import { assertFreeDocumentCapInTx } from "@/lib/server/entitlements";
import { pruneDocumentVersions, safeJsonParse, serializeDocument } from "@/lib/server/workspace";
import { CURRENT_CONTENT_SCHEMA_VERSION, migrateDocumentContent } from "@/lib/server/content-migration";
import { verifyAndSanitizeAiText } from "@/lib/server/ai-fact-guard";
import { analyzeResume } from "@/lib/server/resume-analyzer";
import { buildInterviewDefensibilitySheet } from "@/lib/server/interview-defensibility";
import { evaluateResumeScoreChecklist } from "@/lib/resume-score-checklist";
import {
  extractPlainTextFromBlocks,
  normalizeRichTextBlocks,
  parseMarkdownToBlocks,
  serializeBlocksToMarkdown,
  type RichTextBlock,
} from "@/lib/mcp/rich-text-ast";

export interface McpToolResult {
  content: Array<{ type: "text"; text: string }>;
  structuredContent: Record<string, unknown>;
  isError?: boolean;
}

function okResult(payload: Record<string, unknown>): McpToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload,
  };
}

function errResult(payload: Record<string, unknown>): McpToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload,
    isError: true,
  };
}

const RichTextBlockSchema: z.ZodType<RichTextBlock> = z.discriminatedUnion("type", [
  z.object({ type: z.literal("text"), text: z.string().max(10_000) }),
  z.object({ type: z.literal("bold"), text: z.string().max(10_000) }),
  z.object({ type: z.literal("link"), text: z.string().max(2_000), href: z.string().max(2_048) }),
]);

const ReadResumeArgs = z.object({
  documentId: z.string().trim().min(1).max(120).optional(),
});

const DuplicateResumeArgs = z.object({
  documentId: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(160).optional(),
});

const UpdateResumeSectionArgs = z.object({
  documentId: z.string().trim().min(1).max(120),
  section: z.enum(["summary", "skills", "education", "experience"]),
  text: z.string().max(12_000).optional(),
  blocks: z.array(RichTextBlockSchema).max(200).optional(),
  skills: z.array(z.string().trim().min(1).max(100)).max(120).optional(),
  experienceIndex: z.number().int().min(0).max(50).optional(),
  bulletIndex: z.number().int().min(0).max(50).optional(),
  educationIndex: z.number().int().min(0).max(30).optional(),
  education: z
    .object({
      degree: z.string().trim().max(200).optional(),
      school: z.string().trim().max(200).optional(),
      date: z.string().trim().max(100).optional(),
      period: z.string().trim().max(100).optional(),
      location: z.string().trim().max(160).optional(),
      gpa: z.string().trim().max(40).optional(),
    })
    .optional(),
});

const TailorResumeArgs = z.object({
  documentId: z.string().trim().min(1).max(120),
  jobTitle: z.string().trim().min(1).max(200),
  company: z.string().trim().max(200).optional(),
  jobDescription: z.string().trim().min(10).max(20_000),
});

const RunAtsXrayArgs = z.object({
  documentId: z.string().trim().min(1).max(120),
  jobDescription: z.string().trim().max(20_000).optional(),
});

const BLOCK_JSON_SCHEMA = {
  type: "array",
  items: {
    oneOf: [
      { type: "object", required: ["type", "text"], properties: { type: { const: "text" }, text: { type: "string" } } },
      { type: "object", required: ["type", "text"], properties: { type: { const: "bold" }, text: { type: "string" } } },
      { type: "object", required: ["type", "text", "href"], properties: { type: { const: "link" }, text: { type: "string" }, href: { type: "string" } } },
    ],
  },
};

export const MCP_TOOL_DEFINITIONS = [
  {
    name: "read_resume",
    description: "List the authenticated user's non-deleted resumes, or read a single resume by documentId with structured rich-text AST blocks preserving bold and safe links.",
    inputSchema: {
      type: "object",
      properties: {
        documentId: { type: "string", description: "Optional resume ID to read in full." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "duplicate_resume",
    description: "Duplicate an owned resume, enforcing the user's plan document limit and creating an initial version snapshot.",
    inputSchema: {
      type: "object",
      required: ["documentId"],
      properties: {
        documentId: { type: "string" },
        title: { type: "string", description: "Optional title for the duplicated resume." },
      },
      additionalProperties: false,
    },
  },
  {
    name: "update_resume_section",
    description: "Update summary, skills, education, or a specific experience bullet using structured RichTextBlock AST or inline markdown. Preserves **bold** and safe http(s) links, saves an automatic 'Pre-MCP backup' DocumentVersion before writing, and blocks ungrounded metrics via Farnavi's fact-guard.",
    inputSchema: {
      type: "object",
      required: ["documentId", "section"],
      properties: {
        documentId: { type: "string" },
        section: { type: "string", enum: ["summary", "skills", "education", "experience"] },
        text: { type: "string", description: "Inline markdown (**bold**, [label](https://...))." },
        blocks: BLOCK_JSON_SCHEMA,
        skills: { type: "array", items: { type: "string" } },
        experienceIndex: { type: "integer", minimum: 0 },
        bulletIndex: { type: "integer", minimum: 0 },
        educationIndex: { type: "integer", minimum: 0 },
        education: {
          type: "object",
          properties: {
            degree: { type: "string" },
            school: { type: "string" },
            date: { type: "string" },
            period: { type: "string" },
            location: { type: "string" },
            gpa: { type: "string" },
          },
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "tailor_resume",
    description: "Analyze an owned resume against a target job without mutating the document. Returns deterministic missing skills, grounded tailoring guidance, and an Interview Defensibility Sheet.",
    inputSchema: {
      type: "object",
      required: ["documentId", "jobTitle", "jobDescription"],
      properties: {
        documentId: { type: "string" },
        jobTitle: { type: "string" },
        company: { type: "string" },
        jobDescription: { type: "string" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "run_ats_xray",
    description: "Run Farnavi's deterministic 26-criteria resume score checklist and raw ATS reading-order plain text extraction on an owned resume.",
    inputSchema: {
      type: "object",
      required: ["documentId"],
      properties: {
        documentId: { type: "string" },
        jobDescription: { type: "string" },
      },
      additionalProperties: false,
    },
  },
] as const;

function buildGroundedSourceText(content: Record<string, any>): string {
  const parts: string[] = [];
  for (const key of ["name", "fullName", "role", "profession", "location", "summary"]) {
    if (typeof content?.[key] === "string" && content[key].trim()) parts.push(content[key]);
  }
  const skills = Array.isArray(content?.skills) ? content.skills : [];
  const techSkills = Array.isArray(content?.technicalSkills) ? content.technicalSkills : [];
  if (skills.length || techSkills.length) parts.push([...skills, ...techSkills].join(" "));

  if (Array.isArray(content?.experience)) {
    for (const exp of content.experience) {
      if (!exp || typeof exp !== "object") continue;
      parts.push(String(exp.role || exp.title || ""), String(exp.company || ""), String(exp.period || ""), String(exp.location || ""));
      if (Array.isArray(exp.bullets)) {
        for (const b of exp.bullets) {
          parts.push(extractPlainTextFromBlocks(parseMarkdownToBlocks(String(b || ""))));
        }
      }
      if (typeof exp.description === "string") parts.push(exp.description);
    }
  }
  if (Array.isArray(content?.education)) {
    for (const ed of content.education) {
      if (!ed || typeof ed !== "object") continue;
      parts.push(String(ed.degree || ""), String(ed.school || ""), String(ed.date || ed.period || ""), String(ed.gpa || ""));
    }
  }
  if (Array.isArray(content?.extras)) {
    for (const ex of content.extras) {
      parts.push(typeof ex === "string" ? ex : JSON.stringify(ex));
    }
  }
  return parts.join("\n");
}

function buildAstProjection(content: Record<string, any>) {
  const summary = typeof content?.summary === "string" ? content.summary : "";
  const experience = Array.isArray(content?.experience)
    ? content.experience.map((exp: any, index: number) => ({
        index,
        id: exp?.id ?? `exp_${index}`,
        role: String(exp?.role || exp?.title || ""),
        company: String(exp?.company || ""),
        period: String(exp?.period || ""),
        bullets: Array.isArray(exp?.bullets)
          ? exp.bullets.map((b: any) => ({
              markdown: String(b || ""),
              blocks: parseMarkdownToBlocks(String(b || "")),
            }))
          : [],
      }))
    : [];
  return {
    summary: parseMarkdownToBlocks(summary),
    experience,
  };
}

export async function dispatchMcpTool(
  name: string,
  rawArgs: unknown,
  ctx: { user: User; scopes: Set<string> }
): Promise<McpToolResult> {
  const { user, scopes } = ctx;
  const requireScope = (scope: "resume:read" | "resume:write") => {
    if (!scopes.has(scope)) {
      return errResult({ error: `Insufficient token scope. Required: ${scope}`, code: "INSUFFICIENT_SCOPE", requiredScope: scope });
    }
    return null;
  };

  if (name === "read_resume") {
    const scopeErr = requireScope("resume:read");
    if (scopeErr) return scopeErr;
    const parsed = ReadResumeArgs.safeParse(rawArgs ?? {});
    if (!parsed.success) return errResult({ error: "Invalid arguments", issues: parsed.error.flatten() });

    if (!parsed.data.documentId) {
      const rows = await prisma.document.findMany({
        where: { userId: user.id, deletedAt: null },
        orderBy: { updatedAt: "desc" },
        take: 50,
        select: {
          id: true,
          title: true,
          type: true,
          seriesId: true,
          targetJobTitle: true,
          targetCompany: true,
          updatedAt: true,
          createdAt: true,
        },
      });
      return okResult({
        resumes: rows.map((r) => ({
          ...r,
          updatedAt: r.updatedAt.toISOString(),
          createdAt: r.createdAt.toISOString(),
        })),
        count: rows.length,
      });
    }

    const doc = await prisma.document.findFirst({
      where: { id: parsed.data.documentId, userId: user.id, deletedAt: null },
    });
    if (!doc) return errResult({ error: "Resume not found", code: "NOT_FOUND" });
    const serialized = serializeDocument(doc);
    return okResult({
      resume: serialized,
      astBlocks: buildAstProjection(serialized.content || {}),
    });
  }

  if (name === "duplicate_resume") {
    const scopeErr = requireScope("resume:write");
    if (scopeErr) return scopeErr;
    const parsed = DuplicateResumeArgs.safeParse(rawArgs ?? {});
    if (!parsed.success) return errResult({ error: "Invalid arguments", issues: parsed.error.flatten() });

    const src = await prisma.document.findFirst({
      where: { id: parsed.data.documentId, userId: user.id, deletedAt: null },
    });
    if (!src) return errResult({ error: "Source resume not found", code: "NOT_FOUND" });

    type DupOutcome = { ok: true; copy: any } | { ok: false; status: number; body: Record<string, unknown> };
    const outcome: DupOutcome = await withKeyLock(`doc-cap:${user.id}`, async () => {
      return prisma.$transaction(async (tx) => {
        await tx.user.update({ where: { id: user.id }, data: { updatedAt: new Date() }, select: { id: true } });
        const cap = await assertFreeDocumentCapInTx(tx, user, src.type);
        if (!cap.ok) {
          const body = (await cap.response.json().catch(() => ({ error: "Document limit reached" }))) as Record<string, unknown>;
          return { ok: false, status: cap.response.status, body };
        }
        const copyId = `doc_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
        const copy = await tx.document.create({
          data: {
            id: copyId,
            userId: user.id,
            type: src.type,
            title: (parsed.data.title || `${src.title} (Copy)`).slice(0, 160),
            seriesId: src.seriesId,
            activeTab: src.activeTab,
            language: src.language,
            accent: src.accent,
            font: src.font,
            score: src.score,
            pinned: false,
            label: src.label,
            schemaVersion: src.schemaVersion,
            targetJobTitle: src.targetJobTitle,
            targetCompany: src.targetCompany,
            targetJd: src.targetJd,
            contentJson: src.contentJson,
            settingsJson: src.settingsJson,
            visibilityJson: src.visibilityJson,
            sectionOrderJson: src.sectionOrderJson,
            customLabelsJson: src.customLabelsJson,
            headerFooterJson: src.headerFooterJson,
          },
        });
        await tx.documentVersion.create({
          data: {
            documentId: copy.id,
            label: `Duplicated from ${src.title}`,
            trigger: "auto",
            seriesId: copy.seriesId,
            schemaVersion: copy.schemaVersion,
            contentJson: copy.contentJson,
            settingsJson: copy.settingsJson,
            visibilityJson: copy.visibilityJson,
            sectionOrderJson: copy.sectionOrderJson,
            customLabelsJson: copy.customLabelsJson,
            headerFooterJson: copy.headerFooterJson,
          },
        });
        return { ok: true, copy };
      });
    });

    if (!outcome.ok) {
      return errResult({
        error: String(outcome.body?.error || "Plan document limit reached"),
        code: String(outcome.body?.code || "PAYWALL_LIMIT_REACHED"),
        details: outcome.body,
      });
    }
    return okResult({ duplicated: true, document: serializeDocument(outcome.copy) });
  }

  if (name === "update_resume_section") {
    const scopeErr = requireScope("resume:write");
    if (scopeErr) return scopeErr;
    const parsed = UpdateResumeSectionArgs.safeParse(rawArgs ?? {});
    if (!parsed.success) return errResult({ error: "Invalid arguments", issues: parsed.error.flatten() });
    const d = parsed.data;

    const doc = await prisma.document.findFirst({
      where: { id: d.documentId, userId: user.id, deletedAt: null },
    });
    if (!doc) return errResult({ error: "Resume not found", code: "NOT_FOUND" });

    const rawContent = safeJsonParse<Record<string, any>>(doc.contentJson, {});
    const { content } = migrateDocumentContent(rawContent, doc.schemaVersion ?? CURRENT_CONTENT_SCHEMA_VERSION);
    const nextContent = structuredClone(content) as Record<string, any>;
    const groundedSource = buildGroundedSourceText(content);

    let textToVerify = "";
    let serializedMarkdown: string | undefined;
    let normalizedBlocks: RichTextBlock[] | undefined;

    if (d.section === "summary") {
      if (d.blocks === undefined && d.text === undefined) {
        return errResult({ error: "Provide either blocks or text for summary update." });
      }
      normalizedBlocks = d.blocks ? normalizeRichTextBlocks(d.blocks) : parseMarkdownToBlocks(d.text || "");
      serializedMarkdown = serializeBlocksToMarkdown(normalizedBlocks);
      textToVerify = extractPlainTextFromBlocks(normalizedBlocks);
      nextContent.summary = serializedMarkdown;
    } else if (d.section === "experience") {
      if (d.experienceIndex === undefined || d.bulletIndex === undefined) {
        return errResult({ error: "Provide experienceIndex and bulletIndex for experience update." });
      }
      if (d.blocks === undefined && d.text === undefined) {
        return errResult({ error: "Provide either blocks or text for experience bullet update." });
      }
      const expList = Array.isArray(nextContent.experience) ? nextContent.experience : [];
      if (d.experienceIndex >= expList.length || !expList[d.experienceIndex]) {
        return errResult({ error: `experienceIndex ${d.experienceIndex} out of range` });
      }
      const entry = { ...expList[d.experienceIndex] };
      const bullets = Array.isArray(entry.bullets) ? [...entry.bullets] : [];
      if (d.bulletIndex > bullets.length) {
        return errResult({ error: `bulletIndex ${d.bulletIndex} out of range` });
      }
      normalizedBlocks = d.blocks ? normalizeRichTextBlocks(d.blocks) : parseMarkdownToBlocks(d.text || "");
      serializedMarkdown = serializeBlocksToMarkdown(normalizedBlocks);
      textToVerify = extractPlainTextFromBlocks(normalizedBlocks);
      bullets[d.bulletIndex] = serializedMarkdown;
      entry.bullets = bullets;
      if (typeof entry.description === "string") {
        entry.description = bullets.join("\n");
      }
      expList[d.experienceIndex] = entry;
      nextContent.experience = expList;
    } else if (d.section === "skills") {
      const list = d.skills
        ? d.skills.map((s) => s.trim()).filter(Boolean)
        : typeof d.text === "string"
          ? d.text.split(/[,\n]+/).map((s) => s.trim()).filter(Boolean)
          : null;
      if (!list) return errResult({ error: "Provide skills array or comma-separated text." });
      const deduped = Array.from(new Set(list)).slice(0, 120);
      textToVerify = deduped.join(", ");
      nextContent.skills = deduped;
    } else if (d.section === "education") {
      if (d.educationIndex === undefined || !d.education) {
        return errResult({ error: "Provide educationIndex and education object." });
      }
      const edList = Array.isArray(nextContent.education) ? [...nextContent.education] : [];
      if (d.educationIndex > edList.length) {
        return errResult({ error: `educationIndex ${d.educationIndex} out of range` });
      }
      const prev = edList[d.educationIndex] && typeof edList[d.educationIndex] === "object" ? edList[d.educationIndex] : { id: `edu_${d.educationIndex + 1}` };
      const updatedEd = { ...prev, ...d.education };
      textToVerify = [d.education.degree, d.education.school, d.education.date, d.education.period, d.education.location, d.education.gpa]
        .filter(Boolean)
        .join(" ");
      edList[d.educationIndex] = updatedEd;
      nextContent.education = edList;
    }

    const factResult = verifyAndSanitizeAiText(textToVerify, groundedSource, { stripCliches: true });
    const passed = !factResult.hadHallucinatedMetrics && factResult.unverifiedMetricsFound.length === 0;
    const factCheck = {
      passed,
      hadHallucinatedMetrics: factResult.hadHallucinatedMetrics,
      unverifiedMetricsFound: factResult.unverifiedMetricsFound,
      clichesReplaced: factResult.clichesReplaced,
      violations: factResult.unverifiedMetricsFound,
    };

    if (!passed) {
      return errResult({
        blocked: true,
        code: "FACT_GUARD_BLOCKED",
        error: "Update blocked: ungrounded metrics or numeric claims were not found in your existing resume.",
        factCheck,
        sanitizedPreview: factResult.text,
      });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const backup = await tx.documentVersion.create({
        data: {
          documentId: doc.id,
          label: "Pre-MCP backup",
          trigger: "auto",
          seriesId: doc.seriesId,
          schemaVersion: doc.schemaVersion,
          contentJson: doc.contentJson,
          settingsJson: doc.settingsJson,
          visibilityJson: doc.visibilityJson,
          sectionOrderJson: doc.sectionOrderJson,
          customLabelsJson: doc.customLabelsJson,
          headerFooterJson: doc.headerFooterJson,
        },
      });
      const savedDoc = await tx.document.update({
        where: { id: doc.id },
        data: {
          contentJson: JSON.stringify(nextContent),
          schemaVersion: CURRENT_CONTENT_SCHEMA_VERSION,
        },
        select: { id: true, updatedAt: true },
      });
      return { backup, savedDoc };
    });

    pruneDocumentVersions(doc.id).catch(() => {});

    return okResult({
      updated: true,
      documentId: doc.id,
      section: d.section,
      backupVersionId: updated.backup.id,
      backupLabel: "Pre-MCP backup",
      updatedAt: updated.savedDoc.updatedAt.toISOString(),
      ...(serializedMarkdown !== undefined ? { markdown: serializedMarkdown } : {}),
      ...(normalizedBlocks !== undefined ? { blocks: normalizedBlocks } : {}),
      factCheck,
    });
  }

  if (name === "tailor_resume") {
    const scopeErr = requireScope("resume:read");
    if (scopeErr) return scopeErr;
    const parsed = TailorResumeArgs.safeParse(rawArgs ?? {});
    if (!parsed.success) return errResult({ error: "Invalid arguments", issues: parsed.error.flatten() });
    const d = parsed.data;

    const doc = await prisma.document.findFirst({
      where: { id: d.documentId, userId: user.id, deletedAt: null },
    });
    if (!doc) return errResult({ error: "Resume not found", code: "NOT_FOUND" });

    const serialized = serializeDocument(doc);
    const analysis = analyzeResume({
      content: serialized.content || {},
      seriesId: doc.seriesId,
      settings: serialized.settings || {},
      jobTitle: d.jobTitle,
      jobCompany: d.company,
      jobDescription: d.jobDescription,
    });

    const missingHard = analysis.jobMatch?.missingHard ?? [];
    const matchedHard = analysis.jobMatch?.matchedHard ?? [];
    const directMatches = matchedHard.slice(0, 15).map((kw) => ({
      keyword: kw,
      evidence: "Present in current resume",
    }));
    const criticalGaps = missingHard.slice(0, 10).map((kw) => ({
      keyword: kw,
      reason: `Not yet found verbatim in resume for ${d.jobTitle}`,
    }));

    const defensibilitySheet = buildInterviewDefensibilitySheet({
      proposals: [],
      directMatches: directMatches as any,
      transferableSkills: [],
      criticalGaps: criticalGaps as any,
      jobTitle: d.jobTitle,
      company: d.company,
    });

    const guidance: string[] = [];
    if (missingHard.length > 0) {
      guidance.push(`Only add missing keywords you genuinely used in past work: ${missingHard.slice(0, 8).join(", ")}.`);
    } else {
      guidance.push("Strong hard-skill alignment with the target job description.");
    }
    if (analysis.jobMatch?.synonymMatches?.length) {
      guidance.push(
        `Consider aligning resume phrasing with JD terminology: ${analysis.jobMatch.synonymMatches
          .slice(0, 5)
          .map((m) => `${m.matchedResumeTerm} -> ${m.jdKeyword}`)
          .join(", ")}.`
      );
    }
    guidance.push("Use update_resume_section with grounded facts only; unverified metrics are automatically blocked.");

    return okResult({
      documentId: doc.id,
      mutated: false,
      overallScore: analysis.overallScore,
      grade: analysis.grade,
      jobMatch: analysis.jobMatch ?? null,
      guidance,
      defensibilitySheet,
    });
  }

  if (name === "run_ats_xray") {
    const scopeErr = requireScope("resume:read");
    if (scopeErr) return scopeErr;
    const parsed = RunAtsXrayArgs.safeParse(rawArgs ?? {});
    if (!parsed.success) return errResult({ error: "Invalid arguments", issues: parsed.error.flatten() });
    const d = parsed.data;

    const doc = await prisma.document.findFirst({
      where: { id: d.documentId, userId: user.id, deletedAt: null },
    });
    if (!doc) return errResult({ error: "Resume not found", code: "NOT_FOUND" });

    const serialized = serializeDocument(doc);
    const checklist = evaluateResumeScoreChecklist({
      content: (serialized.content || {}) as any,
      seriesId: doc.seriesId,
    });
    const analysis = analyzeResume({
      content: serialized.content || {},
      seriesId: doc.seriesId,
      settings: serialized.settings || {},
      ...(d.jobDescription ? { jobDescription: d.jobDescription } : {}),
    });

    return okResult({
      documentId: doc.id,
      checklist,
      atsPlainText: analysis.atsView.plainText,
      atsPlainView: analysis.atsView,
      jobMatch: analysis.jobMatch ?? null,
    });
  }

  return errResult({ error: `Unknown tool: ${name}`, code: "UNKNOWN_TOOL" });
}
