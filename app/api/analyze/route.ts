import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { getUserEntitlements, requireEntitlement } from "@/lib/server/entitlements";
import { analyzeResume } from "@/lib/server/resume-analyzer";

export const runtime = "nodejs";

const AnalyzeRequestSchema = z.object({
  content: z.record(z.any()),
  seriesId: z.string().optional().default("11"),
  settings: z.record(z.any()).optional().default({}),
  jobTitle: z.string().optional(),
  jobCompany: z.string().optional(),
  jobDescription: z.string().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const rl = await enforceRateLimit(req, {
      scope: "analyze",
      limit: 60,
      windowMs: 60_000,
      keySuffix: auth.user.id,
    });
    if (!rl.ok) return rl.response;

    const MAX_ANALYZE_BYTES = 2 * 1024 * 1024;
    const declaredLen = Number(req.headers.get("content-length") || 0);
    if (declaredLen > MAX_ANALYZE_BYTES) {
      return NextResponse.json({ error: "Payload exceeds 2 MB limit" }, { status: 413 });
    }
    const rawText = await req.text();
    if (Buffer.byteLength(rawText, "utf8") > MAX_ANALYZE_BYTES) {
      return NextResponse.json({ error: "Payload exceeds 2 MB limit" }, { status: 413 });
    }
    let raw: any;
    try { raw = JSON.parse(rawText); } catch { return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 }); }
    const parsed = AnalyzeRequestSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid analyze payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    if (parsed.data.jobDescription && parsed.data.jobDescription.trim().length > 0) {
      const jdCheck = requireEntitlement(auth.user, "jdTargeting");
      if (!jdCheck.ok) return jdCheck.response;
    }

    const report = analyzeResume(parsed.data);
    const ent = getUserEntitlements(auth.user);

    if (!ent.can.atsDeep) {
      return NextResponse.json({
        overallScore: report.overallScore,
        grade: report.grade,
        subscores: { ats: report.subscores.ats, impact: 0, language: 0, recruiter: 0 },
        stats: report.stats,
        checks: report.checks.slice(0, 4),
        sectionAnalysis: [],
        atsView: report.atsView,
        analyzedAt: report.analyzedAt,
        deepReportLocked: true,
        upgradeReason: ent.reasonFor("atsDeep"),
      });
    }

    return NextResponse.json(report);
  } catch (err) {
    console.error("[POST /api/analyze]", err);
    return NextResponse.json({ error: "Failed to analyze resume" }, { status: 500 });
  }
}
