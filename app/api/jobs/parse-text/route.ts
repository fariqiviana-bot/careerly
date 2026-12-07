import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { detectPromptInjection } from "@/lib/server/ai-guard";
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

    const raw = await req.json().catch(() => null);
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
    const result = await parseJobPostingStructured({
      text: d.text,
      jobTitle: d.jobTitle,
      company: d.company,
      allowAi: ent.tier === "pro",
      signal: req.signal,
    });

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