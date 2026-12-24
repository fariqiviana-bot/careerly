import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { countWords, detectPromptInjection, guardAiRequest, readBoundedJson } from "@/lib/server/ai-guard";
import { getUserEntitlements } from "@/lib/server/entitlements";
import {
  fetchOpenAtsJobPage,
  JobClipInputSchema,
  parseJobPostingStructured,
} from "@/lib/server/job-parser";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const rl = await enforceRateLimit(req, {
      scope: "jobs:clip",
      limit: 20,
      windowMs: 60_000,
      keySuffix: auth.user.id,
    });
    if (!rl.ok) return rl.response;

    const bodyRead = await readBoundedJson(req, 256 * 1024);
    if (!bodyRead.ok) return bodyRead.response;
    const raw = bodyRead.data;
    const parsed = JobClipInputSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid job clip payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    let rawText = (d.text || "").trim();
    let titleHint = (d.title || "").trim();
    let companyHint = (d.company || "").trim();
    let fetchedFromUrl = false;
    let finalUrl: string | null = d.url || null;
    let structuredJobPosting: { title?: string; company?: string; location?: string; employmentType?: string } | null = null;

    // If text is already supplied (e.g., direct paste or Phase-2 Chrome Extension), never scrape server-side
    if (rawText.length < 20) {
      if (!d.url) {
        return NextResponse.json(
          {
            error: "Provide either a supported open ATS URL (Greenhouse, Lever, Ashby, Workable, SmartRecruiters) or paste the job description text.",
            code: "JOB_INPUT_REQUIRED",
            fallbackToText: true,
          },
          { status: 400 }
        );
      }

      const fetched = await fetchOpenAtsJobPage(d.url, req.signal);
      if (!fetched.ok) {
        const status = fetched.code === "SSRF_BLOCKED" || fetched.code === "INVALID_URL" ? 400 : 422;
        return NextResponse.json(
          {
            error: fetched.reason,
            code: fetched.code,
            fallbackToText: true,
          },
          { status, headers: { "Cache-Control": "no-store" } }
        );
      }

      rawText = fetched.text;
      finalUrl = fetched.finalUrl;
      fetchedFromUrl = true;
      structuredJobPosting = fetched.structuredJobPosting;
      if (!titleHint && (structuredJobPosting?.title || fetched.pageTitle)) {
        titleHint = structuredJobPosting?.title || fetched.pageTitle;
      }
      if (!companyHint && structuredJobPosting?.company) {
        companyHint = structuredJobPosting.company;
      }
    }

    if (detectPromptInjection([rawText, titleHint, companyHint])) {
      return NextResponse.json(
        {
          error: "Clipped job posting contains disallowed prompt-override instructions.",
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
        untrustedInputs: Array.of(rawText, titleHint, companyHint),
      });
    }
    const allowAi = Boolean(aiGuard && aiGuard.ok);
    let result: Awaited<ReturnType<typeof parseJobPostingStructured>>;
    try {
      result = await parseJobPostingStructured({
        text: rawText,
        jobTitle: titleHint,
        company: companyHint,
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

    const enrichedJob = {
      ...result.job,
      location: result.job.location || structuredJobPosting?.location || "",
      employmentType: result.job.employmentType || structuredJobPosting?.employmentType || "",
    };

    return NextResponse.json(
      {
        job: enrichedJob,
        sourceUrl: finalUrl,
        source: d.source,
        fetchedFromUrl,
        structuredSource: structuredJobPosting ? "json-ld" : "html",
        rawTextLength: rawText.length,
        mode: result.mode,
        provider: result.provider,
        model: result.model,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("[POST /api/jobs/clip]", err);
    return NextResponse.json({ error: "Failed to clip job posting" }, { status: 500 });
  }
}