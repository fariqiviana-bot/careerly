import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSessionUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { readBoundedJson } from "@/lib/server/ai-guard";
import { recordFunnelEvent } from "@/lib/server/telemetry";
import { FUNNEL_EVENTS } from "@/lib/telemetry/funnel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

const TelemetryEventSchema = z.object({
  event: z.enum(FUNNEL_EVENTS),
  anonId: z.string().trim().max(120).optional(),
  meta: z.record(z.unknown()).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const rl = await enforceRateLimit(req, {
      scope: "telemetry:event",
      limit: 60,
      windowMs: 60_000,
    });
    if (!rl.ok) return rl.response;

    const bodyRead = await readBoundedJson(req, 16 * 1024);
    if (!bodyRead.ok) return bodyRead.response;
    const rawBody = bodyRead.data;
    const parsed = TelemetryEventSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid telemetry event payload" },
        { status: 400, headers: NO_STORE }
      );
    }

    // Never trust client-supplied userId; derive strictly from the authenticated session.
    const sessionUser = await getSessionUser().catch(() => null);
    const anonId =
      parsed.data.anonId ||
      req.headers.get("x-farnavi-anon-id") ||
      req.cookies.get("fnv_anon_id")?.value ||
      undefined;

    await recordFunnelEvent({
      event: parsed.data.event,
      userId: sessionUser?.id ?? null,
      anonId,
      meta: parsed.data.meta ?? null,
    });

    return NextResponse.json({ ok: true }, { status: 202, headers: NO_STORE });
  } catch (err) {
    console.warn("[POST /api/telemetry/event]", err instanceof Error ? err.message : String(err));
    return NextResponse.json({ ok: true }, { status: 202, headers: NO_STORE });
  }
}