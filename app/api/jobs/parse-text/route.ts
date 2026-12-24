import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { countWords, detectPromptInjection, guardAiRequest, readBoundedJson } from "@/lib/server/ai-guard";
import { getUserEntitlements } from "@/lib/server/entitlements";
import { JobParseInputSchema, parseJobPostingStructured } from "@/lib/server/job-parser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const rl = await enforceRateLimit(req, {
      scope: "jobs:parse-text",
      limit: 30,
      windowMs: 60_000,
      keySuffix: auth.user.id,
    });
    if (!rl.ok) return rl.response;

    const bodyRead = await readBoundedJson(req, 256 * 1024);
    if (!bodyRead.ok) return bodyRead.response;
    const raw = bodyRead.data;
    const parsed = JobParseInputSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid job text payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (detectPromptInjection([d.text, d.jobTitle, d.company])) {
      return NextResponse.json(
        {
          error: "Job posting contains disallowed prompt-override instructions.",
          code: "PROMPT_INJECTION_BLOCKED",
        },
        { status: 400 }
      );
    }

    const ent = getUserEntitlements(auth.user);
    let aiGuard: Awaited<ReturnType<typeof guardAiRequest>> | null = null;
    if (ent.tier === "pro") {
      aiGuard = await guardAiRequest({
        req,
        user: auth.user,
        feature: "jdTargeting",
        estimatedWords: 450,
        untrustedInputs: Array.of(d.text, d.jobTitle, d.company),
      });
    }
    const allowAi = Boolean(aiGuard && aiGuard.ok);
    let result: Awaited<ReturnType<typeof parseJobPostingStructured>>;
    try {
      result = await parseJobPostingStructured({
        text: d.text,
        jobTitle: d.jobTitle,
        company: d.company,
        allowAi,
        signal: req.signal,
      });
    } catch (parseErr) {
      if (aiGuard && aiGuard.ok && !req.signal.aborted) {
        await aiGuard.reconcile(0).catch(() => {});
      }
      throw parseErr;
    }
    if (aiGuard && aiGuard.ok) {
      if (result.mode === "ai") {
        await aiGuard.reconcile(Math.max(80, countWords(JSON.stringify(result.job)))).catch(() => {});
      } else if (!req.signal.aborted) {
        await aiGuard.reconcile(0).catch(() => {});
      }
    }

    return NextResponse.json(
      {
        job: result.job,
        sourceUrl: d.sourceUrl || null,
        rawTextLength: d.text.length,
        mode: result.mode,
        provider: result.provider,
        model: result.model,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[POST /api/jobs/parse-text]", err);
    return NextResponse.json({ error: "Failed to parse job posting" }, { status: 500 });
  }
}