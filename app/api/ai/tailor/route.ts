import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/server/auth";
import { countWords, guardAiRequest, PROMPT_INJECTION_DEFENSE, readBoundedJson } from "@/lib/server/ai-guard";
import { ANTI_HALLUCINATION_RULE, BANNED_AI_CLICHES_RULE, callAiJsonStream, getAiStatus } from "@/lib/server/ai-client";
import { mergeFactCheckResults, verifyAndSanitizeAiText, type FactCheckResult } from "@/lib/server/ai-fact-guard";
import {
  buildDeterministicSemanticMatch,
  collectValidSourceItemIds,
  type DirectSkillMatch,
  type SemanticCriticalGap,
  type TransferableSkillItem,
} from "@/lib/server/semantic-matcher";
import { buildInterviewDefensibilitySheet } from "@/lib/server/interview-defensibility";
import { createSseResponse } from "@/lib/server/sse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TailorReqSchema = z.object({
  content: z.record(z.any()),
  seriesId: z.string().max(40).optional().default("11"),
  jobTitle: z.string().max(180).optional().default(""),
  company: z.string().max(180).optional().default(""),
  jobDescription: z.string().min(10, "Please provide a job description or role summary.").max(30_000),
  level: z.enum(["conservative", "balanced", "turbo"]).optional().default("balanced"),
});

export interface TailorProposal {
  id: string;
  sourceItemId: string;
  target: "role" | "summary" | "skills" | "bullet";
  label: string;
  reason: string;
  expId?: string;
  bulletIndex?: number;
  before: string;
  after: string;
  addedSkills?: string[];
}

export type TailorCriticalGap = SemanticCriticalGap;

function buildTailorAiOutputSchema(
  validExpBulletCounts: Map<string, number>,
  validSourceIds: Set<string>
) {
  const ProposalSchema = z
    .object({
      id: z.string().min(1).max(120),
      sourceItemId: z.string().min(1).max(120),
      target: z.enum(["role", "summary", "skills", "bullet"]),
      label: z.string().min(1).max(180),
      reason: z.string().min(1).max(600),
      expId: z.string().optional(),
      bulletIndex: z.number().int().min(0).optional(),
      before: z.string(),
      after: z.string().min(1),
      addedSkills: z.array(z.string()).optional(),
    })
    .superRefine((p, ctx) => {
      if (p.target === "bullet") {
        const expKey = p.expId || p.sourceItemId;
        if (!validExpBulletCounts.has(expKey) || p.sourceItemId !== expKey) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Bullet proposal sourceItemId "${p.sourceItemId}" does not match an existing experience item`,
          });
          return;
        }
        const maxBullets = validExpBulletCounts.get(expKey) ?? 0;
        if (typeof p.bulletIndex !== "number" || p.bulletIndex < 0 || p.bulletIndex >= maxBullets) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: `Bullet index ${String(p.bulletIndex)} out of bounds for experience "${expKey}"`,
          });
        }
      } else if (p.sourceItemId !== p.target) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Proposal sourceItemId "${p.sourceItemId}" must match target "${p.target}"`,
        });
      }
    });

  const DirectSchema = z.object({
    jdKeyword: z.string().min(1).max(120),
    matchedTerm: z.string().min(1).max(120),
    matchType: z.enum(["exact", "synonym"]).optional().default("exact"),
  });

  const TransferableSchema = z.object({
    jdRequirement: z.string().min(1).max(160),
    sourceItemId: z
      .string()
      .min(1)
      .max(120)
      .refine((id) => validSourceIds.has(id), {
        message: "transferableSkills sourceItemId must exist in resume",
      }),
    sourceEvidence: z.string().min(1).max(400),
    transferRationale: z.string().min(1).max(400),
    suggestedRewrite: z.string().min(1).max(500),
  });

  const CriticalGapSchema = z.object({
    keyword: z.string().min(1).max(120),
    reason: z.string().min(1).max(400),
    category: z.enum(["hard_skill", "soft_skill", "requirement"]).optional().default("hard_skill"),
  });

  return z.object({
    proposals: z.array(ProposalSchema),
    directMatches: z.array(DirectSchema).optional().default([]),
    transferableSkills: z.array(TransferableSchema).optional().default([]),
    criticalGaps: z.array(CriticalGapSchema).optional().default([]),
  });
}

function buildLocalTailorProposals(params: {
  content: Record<string, any>;
  jobTitle: string;
  company: string;
  jobDescription: string;
  level: "conservative" | "balanced" | "turbo";
}): {
  proposals: TailorProposal[];
  directMatches: DirectSkillMatch[];
  transferableSkills: TransferableSkillItem[];
  criticalGaps: TailorCriticalGap[];
  beforeMatch: number;
  estimatedAfterMatch: number;
} {
  const { content, jobTitle, company, jobDescription, level } = params;
  const semantic = buildDeterministicSemanticMatch({
    content,
    jobTitle,
    company,
    jobDescription,
  });

  const proposals: TailorProposal[] = [];
  const verifiedKeywords = semantic.directMatches.map((m) => m.jdKeyword);

  // 1. Target Role alignment (Balanced & Turbo)
  const currentRole = String(content.role || "").trim();
  const targetRole = jobTitle.trim();
  if (
    level !== "conservative" &&
    targetRole &&
    currentRole.toLowerCase() !== targetRole.toLowerCase()
  ) {
    proposals.push({
      id: "prop-role",
      sourceItemId: "role",
      target: "role",
      label: "Headline / Target Job Title",
      reason: `Align your header title directly with the posting ("${targetRole}") for instant ATS title matching.`,
      before: currentRole || "(empty)",
      after: targetRole,
    });
  }

  // 2. Synonym normalization in Skills (ONLY for verified/synonym-matched skills, NEVER unverified missing gaps)
  const curSkills: string[] = Array.isArray(content.skills) ? content.skills : [];
  const curLower = new Set(curSkills.map((s) => s.toLowerCase()));
  const synonymNormalizations = semantic.directMatches
    .filter((m) => m.matchType === "synonym" && !curLower.has(m.jdKeyword.toLowerCase()))
    .map((m) => m.jdKeyword)
    .slice(0, 4);

  if (synonymNormalizations.length > 0) {
    proposals.push({
      id: "prop-skills",
      sourceItemId: "skills",
      target: "skills",
      label: `Normalize ${synonymNormalizations.length} Verified Skill Keyword(s)`,
      reason: `Your resume already demonstrates these skills under alias terms; adding the exact ATS phrasing improves matching without fabricating skills.`,
      before: curSkills.slice(0, 8).join(", ") || "(empty)",
      after: [...curSkills, ...synonymNormalizations].join(", "),
      addedSkills: synonymNormalizations,
    });
  }

  // 3. Summary tailoring (strictly grounded in verified matched skills or existing resume skills)
  const curSummary = String(content.summary || "").trim();
  const isPlaceholderSum = /^Write 3[\u2013\-]5 sentences|^Showcase your top|^Use this section/i.test(curSummary);
  const keyFocus = (verifiedKeywords.length > 0 ? verifiedKeywords : curSkills).slice(0, 3);
  if (keyFocus.length > 0) {
    const newSummary = isPlaceholderSum || !curSummary
      ? `Focused ${targetRole || currentRole || "Professional"} with hands-on expertise in ${keyFocus.join(", ")}. Experienced collaborating cross-functionally to deliver scalable solutions and measurable outcomes ([X%] improvement)${company ? ` aligned with ${company}'s priorities` : ""}.`
      : level === "conservative"
      ? `${curSummary.replace(/\.?\s*$/, "")}, with verified strengths in ${keyFocus.slice(0, 2).join(" and ")}.`
      : `${targetRole || currentRole || "Professional"} specializing in ${keyFocus.join(", ")}. ${curSummary}`;

    proposals.push({
      id: "prop-summary",
      sourceItemId: "summary",
      target: "summary",
      label: "Professional Summary Alignment",
      reason: `Front-loads your verified matching strengths (${keyFocus.join(", ")}) for the first 6 seconds of recruiter review.`,
      before: curSummary || "(empty)",
      after: newSummary,
    });
  }

  // 4. Bullet improvements (strictly anchored to real experience item IDs & verified strengths only)
  const expList: any[] = Array.isArray(content.experience) ? content.experience : [];
  const maxBullets = level === "conservative" ? 1 : level === "balanced" ? 2 : 3;
  let addedBullets = 0;

  for (const exp of expList) {
    if (addedBullets >= maxBullets || !exp?.id) continue;
    const bullets: string[] = Array.isArray(exp.bullets) && exp.bullets.length > 0
      ? exp.bullets
      : String(exp.description || "")
          .split(/\r?\n/)
          .map((l) => l.replace(/^[\u2022\-*]\s*/, "").trim())
          .filter(Boolean);

    for (let bi = 0; bi < bullets.length && addedBullets < maxBullets; bi++) {
      const b = bullets[bi];
      const verifiedKw = verifiedKeywords[addedBullets] || curSkills[addedBullets];
      const cleaned = b
        .replace(/^(?:responsible for|helped(?: to)?|worked on|assisted(?: with| in)?)\s+/i, "Led ")
        .replace(/\.?\s*$/, "");
      const improved = verifiedKw && !b.toLowerCase().includes(verifiedKw.toLowerCase())
        ? `${cleaned}, highlighting verified ${verifiedKw} execution ([X%] / [N] outcomes).`
        : `${cleaned}, achieving [X%] measurable improvement across [N] deliverables.`;

      proposals.push({
        id: `prop-bullet-${exp.id}-${bi}`,
        sourceItemId: String(exp.id),
        target: "bullet",
        label: `Experience Bullet (${exp.role || exp.title || "Role"})`,
        reason: `Strengthens phrasing using action-impact structure without fabricating metrics or unverified skills (fill in [X%] / [N]).`,
        expId: String(exp.id),
        bulletIndex: bi,
        before: b,
        after: improved,
      });
      addedBullets++;
    }
  }

  const beforeMatch = semantic.matchScore;
  const estimatedAfterMatch = Math.min(
    98,
    beforeMatch + Math.min(24, synonymNormalizations.length * 5 + addedBullets * 4)
  );
  return {
    proposals,
    directMatches: semantic.directMatches,
    transferableSkills: semantic.transferableSkills,
    criticalGaps: semantic.criticalGaps,
    beforeMatch,
    estimatedAfterMatch,
  };
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;
    const bodyRes = await readBoundedJson(req, 256 * 1024);
    if (!bodyRes.ok) return bodyRes.response;
    const raw = bodyRes.data;
    const parsed = TailorReqSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid tailor request", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const guard = await guardAiRequest({
      req,
      user: auth.user,
      feature: "jdTargeting",
      estimatedWords: 220,
      untrustedInputs: [d.jobTitle, d.company, d.jobDescription, String(d.content?.summary || "")],
    });
    if (!guard.ok) return guard.response;

    const expList: any[] = Array.isArray(d.content.experience) ? d.content.experience.slice(0, 6) : [];
    const validExpBulletCounts = new Map<string, number>();
    for (const e of expList) {
      if (e?.id) {
        const count = Array.isArray(e.bullets) ? e.bullets.length : 0;
        validExpBulletCounts.set(String(e.id), count);
      }
    }
    const validSourceIds = collectValidSourceItemIds(d.content);
    const aiStatus = getAiStatus();

    return createSseResponse(req.signal, async (writer) => {
      let actualWords = 0;
      let streamedChars = "";
      let usedFallback = false;

      try {
        writer.send("status", { stage: "analyzing_jd", message: "Extracting target role requirements and skill gaps..." });
        const local = buildLocalTailorProposals({
          content: d.content,
          jobTitle: d.jobTitle,
          company: d.company,
          jobDescription: d.jobDescription,
          level: d.level,
        });

        if (writer.aborted) return;
        writer.sendDelta({
          stage: "gap_scan",
          progress: 35,
          text: `Baseline match ${local.beforeMatch}%. Found ${local.directMatches.length} direct match(es), ${local.transferableSkills.length} transferable skill(s), and ${local.criticalGaps.length} critical gap(s).`,
        });

        if (aiStatus.configured) {
          writer.send("status", { stage: "tailoring", message: "Generating grounded tailoring proposals..." });
          const ai = await callAiJsonStream<unknown>({
            role: "analysis",
            temperature: 0.15,
            maxTokens: 1700,
            signal: req.signal,
            onToken: (chunk) => {
              streamedChars += chunk;
              writer.sendDelta({ stage: "tailoring", text: chunk });
            },
            messages: [
              {
                role: "system",
                content: `You tailor resumes for a target job description at intensity "${d.level}" (conservative = light keyword polish; balanced = headline + summary + 2 bullets + verified skill alignment; turbo = strong rewrite across headline, summary, and 3-4 bullets). ${ANTI_HALLUCINATION_RULE} ${BANNED_AI_CLICHES_RULE} ${PROMPT_INJECTION_DEFENSE} Return strict JSON: { "proposals": [{ "id": string, "sourceItemId": string, "target": "role"|"summary"|"skills"|"bullet", "label": string, "reason": string, "expId"?: string, "bulletIndex"?: number, "before": string, "after": string, "addedSkills"?: string[] }], "directMatches": [{ "jdKeyword": string, "matchedTerm": string, "matchType": "exact"|"synonym" }], "transferableSkills": [{ "jdRequirement": string, "sourceItemId": string, "sourceEvidence": string, "transferRationale": string, "suggestedRewrite": string }], "criticalGaps": [{ "keyword": string, "reason": string, "category": "hard_skill"|"soft_skill"|"requirement" }] }. STRICT GROUNDING: For bullet proposals, sourceItemId AND expId MUST equal an exact experience id from the input and bulletIndex MUST be a valid 0-based index. For role/summary/skills proposals, sourceItemId MUST equal target. Every transferableSkills item must use a valid sourceItemId (${Array.from(validSourceIds).join(", ")}). Put unverified JD requirements ONLY in criticalGaps and NEVER inject them into proposals.`,
              },
              {
                role: "user",
                content: JSON.stringify({
                  jobTitle: d.jobTitle,
                  company: d.company,
                  jobDescription: d.jobDescription.slice(0, 5000),
                  resume: {
                    role: d.content.role,
                    summary: d.content.summary,
                    skills: d.content.skills,
                    experience: expList.map((e: any) => ({
                      id: e.id,
                      role: e.role || e.title,
                      company: e.company,
                      bullets: Array.isArray(e.bullets) ? e.bullets : [],
                    })),
                  },
                }),
              },
            ],
          });

          if (writer.aborted || (!ai.ok && ai.aborted)) {
            actualWords = Math.max(guard.reservedWords, countWords(streamedChars));
            return;
          }

          if (ai.ok && ai.data) {
            const outputSchema = buildTailorAiOutputSchema(validExpBulletCounts, validSourceIds);
            const validated = outputSchema.safeParse(ai.data);
            if (validated.success && validated.data.proposals.length > 0) {
              // Strictly ground against candidate resume only (never jobDescription)
              const resumeSourceContext = JSON.stringify(d.content);
              const checkResults: FactCheckResult[] = [];
              const sanitizedProposals = validated.data.proposals.map((prop) => {
                if (prop.target === "summary" || prop.target === "bullet") {
                  const checked = verifyAndSanitizeAiText(prop.after, resumeSourceContext);
                  checkResults.push(checked);
                  return { ...prop, after: checked.text };
                }
                return prop;
              });
              const rawTransferable =
                validated.data.transferableSkills.length > 0
                  ? validated.data.transferableSkills
                  : local.transferableSkills;
              const sanitizedTransferable = rawTransferable.map((item) => {
                const checked = verifyAndSanitizeAiText(item.suggestedRewrite, resumeSourceContext);
                checkResults.push(checked);
                return { ...item, suggestedRewrite: checked.text };
              });
              const factCheck = mergeFactCheckResults(checkResults);
              const finalDirectMatches =
                validated.data.directMatches.length > 0 ? validated.data.directMatches : local.directMatches;
              const finalCriticalGaps =
                validated.data.criticalGaps.length > 0 ? validated.data.criticalGaps : local.criticalGaps;
              const defensibilitySheet = buildInterviewDefensibilitySheet({
                proposals: sanitizedProposals,
                directMatches: finalDirectMatches,
                transferableSkills: sanitizedTransferable,
                criticalGaps: finalCriticalGaps,
                jobTitle: d.jobTitle,
                company: d.company,
              });
              actualWords = Math.max(1, countWords(sanitizedProposals.map((p) => p.after).join(" ")));
              writer.send("result", {
                proposals: sanitizedProposals,
                directMatches: finalDirectMatches,
                transferableSkills: sanitizedTransferable,
                criticalGaps: finalCriticalGaps,
                beforeMatch: local.beforeMatch,
                estimatedAfterMatch: local.estimatedAfterMatch,
                level: d.level,
                mode: "ai",
                provider: ai.provider,
                model: ai.model,
                factCheck,
                defensibilitySheet,
              });
              writer.send("done", { ok: true, wordsUsed: actualWords });
              return;
            }
          }
        }

        if (writer.aborted) return;
        usedFallback = true;
        actualWords = 0;
        writer.send("status", { stage: "finalizing", message: "Building grounded diff proposals..." });
        writer.sendDelta({
          stage: "proposals_ready",
          progress: 85,
          text: `Prepared ${local.proposals.length} grounded proposal(s) and ${local.criticalGaps.length} critical gap(s).`,
        });

        const resumeSourceContext = JSON.stringify(d.content);
        const localChecks: FactCheckResult[] = [];
        const sanitizedLocalProposals = local.proposals.map((prop) => {
          if (prop.target === "summary" || prop.target === "bullet") {
            const checked = verifyAndSanitizeAiText(prop.after, resumeSourceContext);
            localChecks.push(checked);
            return { ...prop, after: checked.text };
          }
          return prop;
        });
        const sanitizedLocalTransferable = local.transferableSkills.map((item) => {
          const checked = verifyAndSanitizeAiText(item.suggestedRewrite, resumeSourceContext);
          localChecks.push(checked);
          return { ...item, suggestedRewrite: checked.text };
        });
        const factCheck = mergeFactCheckResults(localChecks);
        const defensibilitySheet = buildInterviewDefensibilitySheet({
          proposals: sanitizedLocalProposals,
          directMatches: local.directMatches,
          transferableSkills: sanitizedLocalTransferable,
          criticalGaps: local.criticalGaps,
          jobTitle: d.jobTitle,
          company: d.company,
        });
        actualWords = 0;
        writer.send("result", {
          proposals: sanitizedLocalProposals,
          directMatches: local.directMatches,
          transferableSkills: sanitizedLocalTransferable,
          criticalGaps: local.criticalGaps,
          beforeMatch: local.beforeMatch,
          estimatedAfterMatch: local.estimatedAfterMatch,
          level: d.level,
          mode: "smart-local",
          provider: "local",
          model: "tailor-deterministic",
          factCheck,
          defensibilitySheet,
        });
        writer.send("done", { ok: true, wordsUsed: 0 });
      } finally {
        const finalWords = usedFallback ? 0 : (actualWords > 0 ? actualWords : countWords(streamedChars));
        await guard.reconcile(finalWords).catch(() => {});
      }
    });
  } catch (err: any) {
    console.error("[app/api/ai/tailor/route.ts]", err);
    return NextResponse.json({ error: "Failed to generate tailoring diff" }, { status: 500 });
  }
}