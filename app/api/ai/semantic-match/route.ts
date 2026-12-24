import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/server/auth";
import { countWords, guardAiRequest, PROMPT_INJECTION_DEFENSE, readBoundedJson } from "@/lib/server/ai-guard";
import { ANTI_HALLUCINATION_RULE, callAiJson } from "@/lib/server/ai-client";
import {
  buildDeterministicSemanticMatch,
  buildSemanticOutputSchema,
  collectValidSourceItemIds,
} from "@/lib/server/semantic-matcher";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SemanticMatchReqSchema = z.object({
  content: z.record(z.any()),
  jobTitle: z.string().max(180).optional().default(""),
  company: z.string().max(180).optional().default(""),
  jobDescription: z.string().trim().min(20, "Please provide a job description (at least 20 characters).").max(30_000),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const bodyRes = await readBoundedJson(req, 256 * 1024);
    if (!bodyRes.ok) return bodyRes.response;
    const raw = bodyRes.data;
    const parsed = SemanticMatchReqSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid semantic match request", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const guard = await guardAiRequest({
      req,
      user: auth.user,
      feature: "jdTargeting",
      freeCreditKind: "semanticAudit",
      estimatedWords: 200,
      untrustedInputs: [d.jobTitle, d.company, d.jobDescription, String(d.content?.summary || "")],
    });
    if (!guard.ok) return guard.response;

    const local = buildDeterministicSemanticMatch({
      content: d.content,
      jobTitle: d.jobTitle,
      company: d.company,
      jobDescription: d.jobDescription,
    });

    const validIds = collectValidSourceItemIds(d.content);
    let actualWords = 0;

    try {
      const ai = await callAiJson<unknown>({
        role: "analysis",
        temperature: 0.15,
        maxTokens: 1500,
        signal: req.signal,
        messages: [
          {
            role: "system",
            content: `You are a strict ATS & semantic transferability auditor. Compare the candidate's resume against the job description. ${ANTI_HALLUCINATION_RULE} ${PROMPT_INJECTION_DEFENSE} Return strict JSON: { "directMatches": [{ "jdKeyword": string, "matchedTerm": string, "matchType": "exact"|"synonym" }], "transferableSkills": [{ "jdRequirement": string, "sourceItemId": string, "sourceEvidence": string, "transferRationale": string, "suggestedRewrite": string }], "criticalGaps": [{ "keyword": string, "reason": string, "category": "hard_skill"|"soft_skill"|"requirement" }] }. STRICT GROUNDING: Every transferableSkills item MUST use an exact sourceItemId from validSourceItemIds (${Array.from(validIds).join(", ")}). Any JD requirement with no supporting evidence in the resume MUST go into criticalGaps and NEVER into suggestedRewrite.`,
          },
          {
            role: "user",
            content: JSON.stringify({
              jobTitle: d.jobTitle,
              company: d.company,
              jobDescription: d.jobDescription.slice(0, 6000),
              validSourceItemIds: Array.from(validIds),
              resume: {
                role: d.content.role,
                summary: d.content.summary,
                skills: d.content.skills,
                technicalSkills: d.content.technicalSkills,
                experience: (Array.isArray(d.content.experience) ? d.content.experience : []).slice(0, 6).map((e: any) => ({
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

      if (req.signal.aborted || (!ai.ok && ai.aborted)) {
        // Never refund Free credit or Pro/Trial reserved words on manual user abort
        actualWords = guard.reservedWords;
        await guard.reconcile(guard.reservedWords);
        return NextResponse.json(
          { error: "Request aborted", code: "REQUEST_ABORTED" },
          { status: 499, headers: { "Cache-Control": "no-store" } }
        );
      }

      if (ai.ok && ai.data) {
        const schema = buildSemanticOutputSchema(validIds);
        const validated = schema.safeParse(ai.data);
        if (validated.success) {
          const directMatches =
            validated.data.directMatches.length > 0 ? validated.data.directMatches : local.directMatches;
          const transferableSkills = validated.data.transferableSkills;
          const criticalGaps =
            validated.data.criticalGaps.length > 0 ? validated.data.criticalGaps : local.criticalGaps;

          actualWords = Math.max(
            1,
            countWords([
              ...transferableSkills.map((t) => `${t.transferRationale} ${t.suggestedRewrite}`),
              ...criticalGaps.map((g) => g.reason),
            ].join(" "))
          );
          await guard.reconcile(actualWords);

          return NextResponse.json(
            {
              matchScore: local.matchScore,
              directMatches,
              transferableSkills,
              criticalGaps,
              mode: "ai",
              provider: ai.provider,
              model: ai.model,
              ...(guard.quotaMode === "free_credit" ? { freeCreditsRemaining: guard.freeCreditRemaining } : {}),
            },
            { status: 200, headers: { "Cache-Control": "no-store" } }
          );
        }
      }

      actualWords = 0;
      let creditRefunded = false;
      if (guard.quotaMode === "free_credit") {
        creditRefunded = await guard.refundFreeCredit({
          upstreamError: true,
          emittedAnyToken: false,
          aborted: false,
        });
      } else {
        await guard.reconcile(0);
      }

      const freeCreditsRemaining =
        typeof guard.freeCreditRemaining === "number"
          ? guard.freeCreditRemaining + (creditRefunded ? 1 : 0)
          : undefined;

      return NextResponse.json(
        {
          ...local,
          mode: "smart-local",
          provider: "local",
          model: "semantic-deterministic",
          ...(guard.quotaMode === "free_credit" ? { freeCreditsRemaining, creditRefunded } : {}),
        },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    } catch (innerErr) {
      if (!req.signal.aborted && guard.quotaMode === "free_credit") {
        await guard
          .refundFreeCredit({ upstreamError: true, emittedAnyToken: false, aborted: false })
          .catch(() => {});
      }
      throw innerErr;
    } finally {
      await guard.reconcile(actualWords).catch(() => {});
    }
  } catch (err) {
    console.error("[POST /api/ai/semantic-match]", err);
    return NextResponse.json({ error: "Failed to run semantic job match" }, { status: 500 });
  }
}
