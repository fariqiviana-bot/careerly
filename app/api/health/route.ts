import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { logger } from "@/lib/server/logger";
import { getPdfRendererStats } from "@/lib/server/pdf-renderer";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function hasAdminHealthAccess(req: NextRequest): boolean {
  if (process.env.NODE_ENV !== "production") return true;
  const expected = (process.env.ADMIN_API_SECRET || "").trim();
  if (!expected) return false;
  const raw = (req.headers.get("authorization") || "").trim();
  const token = raw.toLowerCase().startsWith("bearer ") ? raw.slice(7).trim() : "";
  if (!token) return false;
  const a = crypto.createHash("sha256").update(token).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  return crypto.timingSafeEqual(a, b);
}

export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  let dbOk = false;
  let dbLatencyMs = 0;

  try {
    const t0 = Date.now();
    await prisma.$queryRaw`SELECT 1`;
    dbLatencyMs = Date.now() - t0;
    dbOk = true;
  } catch (err) {
    logger.error("healthcheck.db_failed", { error: err });
  }

  const mem = process.memoryUsage();
  const status = dbOk ? "ok" : "degraded";
  const httpStatus = dbOk ? 200 : 503;
  const hasRedis = Boolean(
    (process.env.UPSTASH_REDIS_REST_URL || "").trim() &&
      (process.env.UPSTASH_REDIS_REST_TOKEN || "").trim()
  );

  if (!hasAdminHealthAccess(req)) {
    return NextResponse.json(
      { status, timestamp: new Date().toISOString() },
      { status: httpStatus, headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  }

  return NextResponse.json(
    {
      status,
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      checks: {
        database: {
          status: dbOk ? "up" : "down",
          latencyMs: dbLatencyMs,
        },
        storage: {
          driver: process.env.S3_BUCKET && process.env.S3_ACCESS_KEY_ID ? "s3" : "local",
        },
        rateLimit: {
          driver: hasRedis ? "upstash-redis" : "memory",
        },
        concurrencyLock: {
          driver: hasRedis ? "upstash-redis+db" : "local+db",
        },
        pdfRenderer: getPdfRendererStats(),
        observability: {
          sentryConfigured: Boolean((process.env.SENTRY_DSN || "").trim()),
        },
      },
      runtime: {
        rssMb: Math.round(mem.rss / (1024 * 1024)),
        heapUsedMb: Math.round(mem.heapUsed / (1024 * 1024)),
        responseMs: Date.now() - startedAt,
      },
    },
    {
      status: httpStatus,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
