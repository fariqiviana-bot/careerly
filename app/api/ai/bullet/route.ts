import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/server/auth";
import { countWords, guardAiRequest, PROMPT_INJECTION_DEFENSE, readBoundedJson } from "@/lib/server/ai-guard";
import { ANTI_HALLUCINATION_RULE, BANNED_AI_CLICHES_RULE, callAiJson } from "@/lib/server/ai-client";
import { mergeFactCheckResults, verifyAndSanitizeAiText } from "@/lib/server/ai-fact-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const BulletReqSchema = z.object({
  role: z.string().max(180).optional().default("Professional"),
  company: z.string().max(180).optional().default(""),
  existingBullet: z.string().max(2000).optional().default(""),
  keyword: z.string().max(180).optional().default(""),
  tone: z.enum(["impact", "concise", "leadership"]).optional().default("impact"),
  count: z.number().int().min(1).max(4).optional().default(3),
});

function buildLocalBullets(d: z.infer<typeof BulletReqSchema>): string[] {
  const kw = d.keyword.trim();
  const role = d.role.trim() || "Professional";
  const comp = d.company.trim() ? ` at ${d.company.trim()}` : "";
  const existing = d.existingBullet.trim();

  if (existing) {
    const cleaned = existing
      .replace(/^[\u2022\-*]\s*/, "")
      .replace(/^(?:responsible for|helped(?: to)?|worked on|assisted(?: with| in)?|handled)\s+/i, "")
      .replace(/^\s*(?:I|We)\s+/i, "")
      .trim();
    const cap = cleaned ? cleaned.charAt(0).toLowerCase() + cleaned.slice(1) : "core initiatives";
    const kwSuffix = kw ? ` using ${kw}` : "";
    return [
      `Led ${cap}${kwSuffix}, improving key delivery metrics by [X%] across [N] stakeholders.`,
      `Streamlined ${cap}${kwSuffix}, cutting turnaround time by [X%] while maintaining quality standards.`,
      `Built cross-functional execution to ${cap}${kwSuffix}, driving measurable outcomes for [N users/clients].`,
    ].slice(0, d.count);
  }

  if (kw) {
    return [
      `Applied ${kw} as ${role}${comp} to optimize core workflows, cutting manual effort by [X%] across [N] deliverables.`,
      `Partnered with cross-functional teams using ${kw} to ship production solutions, lifting performance by [X%].`,
      `Built repeatable ${kw} standards${comp}, improving accuracy and team velocity across [N] projects.`,
    ].slice(0, d.count);
  }

  return [
    `Led end-to-end ${role} initiatives${comp}, improving operational efficiency by [X%] within [N] months.`,
    `Collaborated with cross-functional stakeholders to deliver [N] priority projects on schedule and within budget.`,
    `Implemented data-informed process improvements${comp}, lifting customer or team outcomes by [X%].`,
  ].slice(0, d.count);
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;
    const bodyRes = await readBoundedJson(req, 128 * 1024);
    if (!bodyRes.ok) return bodyRes.response;
    const raw = bodyRes.data;
    const parsed = BulletReqSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid bullet request", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const guard = await guardAiRequest({
      req,
      user: auth.user,
      feature: "aiWriting",
      freeCreditKind: "aiRewrite",
      estimatedWords: 90,
      untrustedInputs: [d.role, d.company, d.existingBullet, d.keyword],
    });
    if (!guard.ok) return guard.response;

    const sourceContext = [d.role, d.company, d.existingBullet, d.keyword].join(" ");
    let actualWords = 0;
    try {
      const ai = await callAiJson<{ bullets: string[] }>({
        role: "writing",
        temperature: 0.4,
        maxTokens: 700,
        signal: req.signal,
        messages: [
          {
            role: "system",
            content: `You are an elite executive resume writer. Write ATS-friendly resume bullet points using the Google XYZ formula (Accomplished X, as measured by Y, by doing Z). Start every bullet with a strong past/present action verb. No first-person pronouns. Keep each bullet 12-26 words. ${ANTI_HALLUCINATION_RULE} ${BANNED_AI_CLICHES_RULE} ${PROMPT_INJECTION_DEFENSE} Return strict JSON: { "bullets": string[] }.`,
          },
          {
            role: "user",
            content: JSON.stringify({
              role: d.role,
              company: d.company,
              existingBullet: d.existingBullet || undefined,
              targetKeyword: d.keyword || undefined,
              tone: d.tone,
              requestedCount: d.count,
            }),
          },
        ],
      });

      if (req.signal.aborted || (!ai.ok && ai.aborted)) {
        // Never refund Free credit or Pro/Trial reserved words when user manually aborts
        actualWords = guard.reservedWords;
        await guard.reconcile(guard.reservedWords);
        return NextResponse.json(
          { error: "Request aborted", code: "REQUEST_ABORTED" },
          { status: 499, headers: { "Cache-Control": "no-store" } }
        );
      }

      if (ai.ok && Array.isArray(ai.data?.bullets) && ai.data.bullets.length > 0) {
        const cleaned = ai.data.bullets
          .slice(0, d.count)
          .map((b) => String(b).replace(/^[\u2022\-*]\s*/, "").trim())
          .filter(Boolean);
        if (cleaned.length > 0) {
          const checked = cleaned.map((b) => verifyAndSanitizeAiText(b, sourceContext));
          const sanitizedBullets = checked.map((r) => r.text);
          const factCheck = mergeFactCheckResults(checked);

          actualWords = Math.max(1, countWords(sanitizedBullets.join(" ")));
          await guard.reconcile(actualWords);
          return NextResponse.json(
            {
              bullets: sanitizedBullets,
              mode: "ai",
              provider: ai.provider,
              model: ai.model,
              factCheck,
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

      const localChecked = buildLocalBullets(d).map((b) => verifyAndSanitizeAiText(b, sourceContext));
      const localBullets = localChecked.map((r) => r.text);
      const factCheck = mergeFactCheckResults(localChecked);

      return NextResponse.json(
        {
          bullets: localBullets,
          mode: "smart-local",
          provider: "local",
          model: "xyz-deterministic",
          factCheck,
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
    console.error("[app/api/ai/bullet/route.ts]", err);
    return NextResponse.json({ error: "Failed to generate bullets" }, { status: 500 });
  }
}
