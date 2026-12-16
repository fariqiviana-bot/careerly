import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/server/auth";
import { countWords, guardAiRequest, PROMPT_INJECTION_DEFENSE } from "@/lib/server/ai-guard";
import { ANTI_HALLUCINATION_RULE, callAiJson } from "@/lib/server/ai-client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SummaryReqSchema = z.object({
  content: z.record(z.any()),
  targetRole: z.string().optional().default(""),
  highlightSkills: z.array(z.string()).optional().default([]),
});

export interface SummaryVariant {
  id: string;
  label: string;
  text: string;
}

function buildLocalSummaries(
  content: Record<string, any>,
  targetRole: string,
  highlightSkills: string[]
): SummaryVariant[] {
  const role = targetRole.trim() || String(content.role || content.profession || "Professional").trim();
  const exp: any[] = Array.isArray(content.experience) ? content.experience : [];
  const skills: string[] =
    highlightSkills.length > 0
      ? highlightSkills
      : Array.isArray(content.skills)
      ? content.skills.slice(0, 5)
      : [];
  const skillText = skills.length > 0 ? skills.slice(0, 4).join(", ") : "cross-functional execution, problem solving, and strategic delivery";
  const latestCompany = exp[0]?.company ? ` most recently at ${exp[0].company}` : "";

  return [
    {
      id: "impact",
      label: "Impact-Driven (Recommended)",
      text: `Results-focused ${role} with [N]+ years of experience driving measurable outcomes${latestCompany}. Skilled in ${skillText}, with a track record of improving workflow efficiency by [X%] and aligning execution with business goals.`,
    },
    {
      id: "concise",
      label: "Concise & ATS-Crisp",
      text: `${role} specializing in ${skillText}. Proven ability to translate complex requirements into scalable deliverables, partner with cross-functional teams, and elevate quality across high-priority initiatives.`,
    },
    {
      id: "executive",
      label: "Leadership & Strategy",
      text: `Strategic ${role} combining deep expertise in ${skillText} with hands-on leadership${latestCompany}. Recognized for mentoring peers, standardizing best practices, and delivering consistent results across fast-paced environments.`,
    },
  ];
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;
    const raw = await req.json().catch(() => null);
    const parsed = SummaryReqSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid summary request", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const { content, targetRole, highlightSkills } = parsed.data;
    const guard = await guardAiRequest({
      req,
      user: auth.user,
      feature: "aiWriting",
      freeCreditKind: "aiRewrite",
      estimatedWords: 180,
      untrustedInputs: [targetRole, String(content?.summary || ""), String(content?.role || ""), ...highlightSkills],
    });
    if (!guard.ok) return guard.response;

    let actualWords = 0;
    try {
      const ai = await callAiJson<{ variants: SummaryVariant[] }>({
        role: "writing",
        temperature: 0.45,
        maxTokens: 900,
        signal: req.signal,
        messages: [
          {
            role: "system",
            content: `Write 3 distinct ATS-optimized Professional Summary options (each 280-460 characters, no first-person pronouns I/My). ${ANTI_HALLUCINATION_RULE} ${PROMPT_INJECTION_DEFENSE} Return strict JSON: { "variants": [{ "id": "impact"|"concise"|"executive", "label": string, "text": string }] }.`,
          },
          {
            role: "user",
            content: JSON.stringify({
              targetRole: targetRole || content.role,
              highlightSkills,
              experience: (content.experience || []).slice(0, 3),
              skills: (content.skills || []).slice(0, 12),
              currentSummary: content.summary || "",
            }),
          },
        ],
      });

      if (req.signal.aborted || (!ai.ok && ai.aborted)) {
        // Never refund Free credit when user manually aborts the request
        actualWords = 0;
        await guard.reconcile(0);
        return NextResponse.json(
          { error: "Request aborted", code: "REQUEST_ABORTED" },
          { status: 499, headers: { "Cache-Control": "no-store" } }
        );
      }

      if (ai.ok && Array.isArray(ai.data?.variants) && ai.data.variants.length > 0) {
        const validVariants = ai.data.variants.filter(
          (v) => v && typeof v.text === "string" && v.text.trim().length > 0
        );
        if (validVariants.length > 0) {
          actualWords = Math.max(
            1,
            countWords(validVariants.map((v) => `${v.label || ""} ${v.text || ""}`).join(" "))
          );
          await guard.reconcile(actualWords);
          return NextResponse.json(
            {
              variants: validVariants,
              mode: "ai",
              provider: ai.provider,
              model: ai.model,
              ...(guard.quotaMode === "free_credit" ? { freeCreditsRemaining: guard.freeCreditRemaining } : {}),
            },
            { status: 200, headers: { "Cache-Control": "no-store" } }
          );
        }
      }

      let creditRefunded = false;
      if (guard.quotaMode === "free_credit") {
        creditRefunded = await guard.refundFreeCredit({
          upstreamError: true,
          emittedAnyToken: false,
          aborted: false,
        });
      } else {
        actualWords = 0;
        await guard.reconcile(0);
      }

      const freeCreditsRemaining =
        typeof guard.freeCreditRemaining === "number"
          ? guard.freeCreditRemaining + (creditRefunded ? 1 : 0)
          : undefined;

      const localVariants = buildLocalSummaries(content, targetRole, highlightSkills);
      return NextResponse.json(
        {
          variants: localVariants,
          mode: "smart-local",
          provider: "local",
          model: "summary-deterministic",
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
  } catch (err: any) {
    console.error("[app/api/ai/summary/route.ts]", err);
    return NextResponse.json({ error: "Failed to generate summaries" }, { status: 500 });
  }
}
