import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { computeMonth1Kpis } from "@/lib/telemetry/funnel";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;
const DAY_MS = 24 * 60 * 60 * 1000;

function verifyAdminBearer(req: NextRequest): boolean {
  const expected = (process.env.ADMIN_API_SECRET || process.env.CRON_SECRET || "").trim();
  if (!expected) {
    return false;
  }
  const authHeader = (req.headers.get("authorization") || "").trim();
  const token = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return false;
  }
  const a = crypto.createHash("sha256").update(token).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  if (!verifyAdminBearer(req)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE });
  }

  try {
    const rawDays = Number(req.nextUrl.searchParams.get("days"));
    const windowDays = Number.isFinite(rawDays)
      ? Math.min(90, Math.max(1, Math.trunc(rawDays)))
      : 30;
    const gte = new Date(Date.now() - windowDays * DAY_MS);

    const rows = await prisma.funnelEvent.findMany({
      where: { createdAt: { gte } },
      select: {
        event: true,
        userId: true,
        anonId: true,
        metaJson: true,
        createdAt: true,
      },
      orderBy: { createdAt: "asc" },
    });

    return NextResponse.json(
      { windowDays, ...computeMonth1Kpis(rows) },
      { status: 200, headers: NO_STORE }
    );
  } catch (err) {
    console.error("[GET /api/admin/kpi-summary]", err);
    return NextResponse.json({ error: "Failed to compute KPI summary" }, { status: 500, headers: NO_STORE });
  }
}