import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readBoundedJson } from "@/lib/server/ai-guard";
import { buildInterviewDefensibilitySheet } from "@/lib/server/interview-defensibility";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

const DefensibilityReqSchema = z.object({
  jobTitle: z.string().trim().max(180).optional().default(""),
  company: z.string().trim().max(180).optional().default(""),
  proposals: z
    .array(
      z.object({
        id: z.string().min(1).max(120),
        sourceItemId: z.string().min(1).max(120),
        target: z.enum(["role", "summary", "skills", "bullet"]),
        label: z.string().min(1).max(180),
        reason: z.string().max(600).optional(),
        before: z.string(),
        after: z.string().min(1),
        addedSkills: z.array(z.string()).optional(),
      })
    )
    .max(20),
  directMatches: z
    .array(
      z.object({
        jdKeyword: z.string(),
        matchedTerm: z.string(),
        matchType: z.enum(["exact", "synonym"]),
      })
    )
    .optional()
    .default([]),
  transferableSkills: z
    .array(
      z.object({
        jdRequirement: z.string(),
        sourceItemId: z.string(),
        sourceEvidence: z.string(),
        transferRationale: z.string(),
        suggestedRewrite: z.string(),
      })
    )
    .optional()
    .default([]),
  criticalGaps: z
    .array(
      z.object({
        keyword: z.string(),
        reason: z.string(),
        category: z.enum(["hard_skill", "soft_skill", "requirement"]),
      })
    )
    .optional()
    .default([]),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const rl = await enforceRateLimit(req, {
      scope: "ai:defensibility",
      limit: 30,
      windowMs: 60_000,
      keySuffix: auth.user.id,
    });
    if (!rl.ok) return rl.response;

    const bodyRead = await readBoundedJson(req, 256 * 1024);
    if (!bodyRead.ok) return bodyRead.response;
    const raw = bodyRead.data;
    const parsed = DefensibilityReqSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid defensibility sheet request", issues: parsed.error.flatten() },
        { status: 400, headers: NO_STORE }
      );
    }

    const d = parsed.data;
    const defensibilitySheet = buildInterviewDefensibilitySheet({
      proposals: d.proposals,
      directMatches: d.directMatches,
      transferableSkills: d.transferableSkills,
      criticalGaps: d.criticalGaps,
      jobTitle: d.jobTitle,
      company: d.company,
    });

    return NextResponse.json(
      { ok: true, defensibilitySheet },
      { status: 200, headers: NO_STORE }
    );
  } catch (err) {
    console.error("[POST /api/ai/defensibility]", err);
    return NextResponse.json(
      { error: "Failed to build interview defensibility sheet" },
      { status: 500, headers: NO_STORE }
    );
  }
}
