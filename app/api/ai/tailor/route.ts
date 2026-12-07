import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/server/auth";
import { countWords, guardAiRequest, PROMPT_INJECTION_DEFENSE } from "@/lib/server/ai-guard";
import { ANTI_HALLUCINATION_RULE, callAiJsonStream, getAiStatus } from "@/lib/server/ai-client";
import { analyzeResume } from "@/lib/server/resume-analyzer";
import { createSseResponse } from "@/lib/server/sse";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TailorReqSchema = z.object({
  content: z.record(z.any()),
  seriesId: z.string().optional().default("11"),
  jobTitle: z.string().optional().default(""),
  company: z.string().optional().default(""),
  jobDescription: z.string().min(10, "Please provide a job description or role summary."),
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

export interface TailorCriticalGap {
  keyword: string;
  reason: string;
  category: "hard_skill" | "soft_skill" | "requirement";
}

function buildTailorAiOutputSchema(validExpBulletCounts: Map<string, number>) {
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

  const CriticalGapSchema = z.object({
    keyword: z.string().min(1).max(120),
    reason: z.string().min(1).max(400),
    category: z.enum(["hard_skill", "soft_skill", "requirement"]).optional().default("hard_skill"),
  });

  return z.object({
    proposals: z.array(ProposalSchema),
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
  criticalGaps: TailorCriticalGap[];
  beforeMatch: number;
  estimatedAfterMatch: number;
} {
  const { content, jobTitle, company, jobDescription, level } = params;
  const analysis = analyzeResume({
    content,
    jobTitle,
    jobCompany: company,
    jobDescription,
  });

  const jm = analysis.jobMatch;
  const missingHard = jm?.missingHard || [];
  const missingSoft = jm?.missingSoft || [];
  const proposals: TailorProposal[] = [];

  // Critical gaps are missing JD requirements surfaced transparently (never fabricated into experience bullets)
  const criticalGaps: TailorCriticalGap[] = [
    ...missingHard.slice(0, 6).map((kw) => ({
      keyword: kw,
      reason: `Listed in the ${company || "target"} job description but not verified in your resume. Add only if you have real experience with it.`,
      category: "hard_skill" as const,
    })),
    ...missingSoft.slice(0, 3).map((kw) => ({
      keyword: kw,
      reason: `Emphasized in the job description; consider highlighting an authentic example during interviews or in your summary.`,
      category: "soft_skill" as const,
    })),
  ];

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

  // 2. Skills keyword suggestions
  const skillLimit = level === "conservative" ? 2 : level === "balanced" ? 4 : 7;
  const skillsToAdd = [...missingHard, ...missingSoft].slice(0, skillLimit);
  if (skillsToAdd.length > 0) {
    const curSkills: string[] = Array.isArray(content.skills) ? content.skills : [];
    proposals.push({
      id: "prop-skills",
      sourceItemId: "skills",
      target: "skills",
      label: `Review & Add ${skillsToAdd.length} High-Signal Keyword(s) to Skills`,
      reason: `These keywords appear in the ${company || "target"} job description and are currently missing from your Skills section. Keep only those you genuinely possess.`,
      before: curSkills.slice(0, 8).join(", ") || "(empty)",
      after: [...curSkills, ...skillsToAdd].join(", "),
      addedSkills: skillsToAdd,
    });
  }

  // 3. Summary tailoring
  const curSummary = String(content.summary || "").trim();
  const isPlaceholderSum = /^Write 3[\u2013\-]5 sentences|^Showcase your top|^Use this section/i.test(curSummary);
  const keyFocus = (jm?.matchedHard && jm.matchedHard.length > 0 ? jm.matchedHard : missingHard).slice(0, 3);
  if (keyFocus.length > 0) {
    const newSummary = isPlaceholderSum || !curSummary
      ? `Impact-driven ${targetRole || currentRole || "Professional"} with hands-on expertise in ${keyFocus.join(", ")}. Proven track record of collaborating cross-functionally to deliver scalable solutions and measurable results ([X%] improvement)${company ? ` aligned with ${company}'s priorities` : ""}.`
      : level === "conservative"
      ? `${curSummary.replace(/\.?\s*$/, "")}, with focused strengths in ${keyFocus.slice(0, 2).join(" and ")}.`
      : `${targetRole || currentRole || "Professional"} focused on ${keyFocus.join(", ")}. ${curSummary}`;

    proposals.push({
      id: "prop-summary",
      sourceItemId: "summary",
      target: "summary",
      label: "Professional Summary Alignment",
      reason: `Highlights relevant role keywords (${keyFocus.join(", ")}) in the first 6 seconds of recruiter review.`,
      before: curSummary || "(empty)",
      after: newSummary,
    });
  }

  // 4. Bullet improvements (strictly anchored to real experience item IDs)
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
      const kw = (jm?.matchedHard?.[addedBullets]) || missingHard[addedBullets] || missingSoft[0];
      if (!kw || b.toLowerCase().includes(kw.toLowerCase())) continue;

      const cleaned = b
        .replace(/^(?:responsible for|helped(?: to)?|worked on|assisted(?: with| in)?)\s+/i, "Led ")
        .replace(/\.?\s*$/, "");
      const improved = `${cleaned}, emphasizing ${kw} impact ([X%] / [N] outcomes).`;

      proposals.push({
        id: `prop-bullet-${exp.id}-${bi}`,
        sourceItemId: String(exp.id),
        target: "bullet",
        label: `Experience Bullet (${exp.role || exp.title || "Role"})`,
        reason: `Strengthens phrasing using action-impact structure without fabricating numbers (fill in [X%] / [N]).`,
        expId: String(exp.id),
        bulletIndex: bi,
        before: b,
        after: improved,
      });
      addedBullets++;
    }
  }

  const beforeMatch = jm?.matchScore ?? 50;
  const estimatedAfterMatch = Math.min(98, beforeMatch + Math.min(38, skillsToAdd.length * 7 + addedBullets * 4));
  return { proposals, criticalGaps, beforeMatch, estimatedAfterMatch };
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;
    const raw = await req.json().catch(() => null);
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

    const aiStatus = getAiStatus();

    return createSseResponse(req.signal, async (writer) => {
      let actualWords = 0;
      let streamedChars = "";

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
          text: `Baseline match ${local.beforeMatch}%. Identified ${local.criticalGaps.length} gap signal(s).`,
        });

        if (aiStatus.configured) {
          writer.send("status", { stage: "tailoring", message: "Generating grounded tailoring proposals..." });
          const ai = await callAiJsonStream<unknown>({
            role: "analysis",
            temperature: 0.3,
            maxTokens: 1600,
            signal: req.signal,
            onToken: (chunk) => {
              streamedChars += chunk;
              writer.sendDelta({ stage: "tailoring", text: chunk });
            },
            messages: [
              {
                role: "system",
                content: `You tailor resumes for a target job description at intensity "${d.level}" (conservative = light keyword polish; balanced = headline + summary + 2 bullets + skills; turbo = strong rewrite across headline, summary, skills, and 3-4 bullets). ${ANTI_HALLUCINATION_RULE} ${PROMPT_INJECTION_DEFENSE} Return strict JSON: { "proposals": [{ "id": string, "sourceItemId": string, "target": "role"|"summary"|"skills"|"bullet", "label": string, "reason": string, "expId"?: string, "bulletIndex"?: number, "before": string, "after": string, "addedSkills"?: string[] }], "criticalGaps": [{ "keyword": string, "reason": string, "category": "hard_skill"|"soft_skill"|"requirement" }] }. STRICT GROUNDING: For bullet proposals, sourceItemId AND expId MUST equal an exact experience id from the input and bulletIndex MUST be a valid 0-based index. For role/summary/skills proposals, sourceItemId MUST equal target. Put unverified JD requirements in criticalGaps instead of fabricating experience.`,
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
            actualWords = Math.max(1, countWords(streamedChars));
            return;
          }

          if (ai.ok && ai.data) {
            const outputSchema = buildTailorAiOutputSchema(validExpBulletCounts);
            const validated = outputSchema.safeParse(ai.data);
            if (validated.success && validated.data.proposals.length > 0) {
              const validProposals = validated.data.proposals;
              const mergedGaps =
                validated.data.criticalGaps.length > 0
                  ? validated.data.criticalGaps
                  : local.criticalGaps;
              actualWords = Math.max(1, countWords(validProposals.map((p) => p.after).join(" ")));
              writer.send("result", {
                proposals: validProposals,
                criticalGaps: mergedGaps,
                beforeMatch: local.beforeMatch,
                estimatedAfterMatch: local.estimatedAfterMatch,
                level: d.level,
                mode: "ai",
                provider: ai.provider,
                model: ai.model,
              });
              writer.send("done", { ok: true, wordsUsed: actualWords });
              return;
            }
          }
        }

        if (writer.aborted) return;
        writer.send("status", { stage: "finalizing", message: "Building grounded diff proposals..." });
        writer.sendDelta({
          stage: "proposals_ready",
          progress: 85,
          text: `Prepared ${local.proposals.length} grounded proposal(s) and ${local.criticalGaps.length} critical gap(s).`,
        });

        actualWords = Math.max(1, countWords(local.proposals.map((p) => p.after).join(" ")));
        writer.send("result", {
          proposals: local.proposals,
          criticalGaps: local.criticalGaps,
          beforeMatch: local.beforeMatch,
          estimatedAfterMatch: local.estimatedAfterMatch,
          level: d.level,
          mode: "smart-local",
          provider: "local",
          model: "tailor-deterministic",
        });
        writer.send("done", { ok: true, wordsUsed: actualWords });
      } finally {
        await guard.reconcile(actualWords > 0 ? actualWords : countWords(streamedChars)).catch(() => {});
      }
    });
  } catch (err: any) {
    console.error("[app/api/ai/tailor/route.ts]", err);
    return NextResponse.json({ error: "Failed to generate tailoring diff" }, { status: 500 });
  }
}