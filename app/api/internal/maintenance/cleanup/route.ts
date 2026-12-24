import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { deleteStorageObject } from "@/lib/server/storage";
import { cleanupDocumentMediaAssets } from "@/lib/server/media";
import { TRASH_RETENTION_DAYS } from "@/lib/server/workspace";
import { logger } from "@/lib/server/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DAY_MS = 24 * 60 * 60 * 1000;
const WEBHOOK_RETENTION_DAYS = 90;
const ORPHAN_MEDIA_GRACE_HOURS = 24;

function verifyCronSecret(req: NextRequest): { ok: true } | { ok: false; status: number; error: string } {
  const expected = (process.env.CRON_SECRET || "").trim();
  if (!expected || expected.length < 16) {
    return { ok: false, status: 503, error: "Maintenance cron secret is not configured" };
  }
  const authHeader = (req.headers.get("authorization") || "").trim();
  const bearer = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
  const candidate = bearer || (req.headers.get("x-cron-secret") || "").trim();
  if (!candidate) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  const a = crypto.createHash("sha256").update(candidate).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  if (!crypto.timingSafeEqual(a, b)) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  return { ok: true };
}

export async function POST(req: NextRequest) {
  const auth = verifyCronSecret(req);
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status, headers: { "Cache-Control": "no-store" } });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const dryRun = req.nextUrl.searchParams.get("dryRun") === "1" || body?.dryRun === true;
    const now = Date.now();
    const nowDate = new Date(now);
    const usedTokenCutoff = new Date(now - DAY_MS);
    const trashCutoff = new Date(now - TRASH_RETENTION_DAYS * DAY_MS);
    const webhookCutoff = new Date(now - WEBHOOK_RETENTION_DAYS * DAY_MS);
    const orphanCutoff = new Date(now - ORPHAN_MEDIA_GRACE_HOURS * 60 * 60 * 1000);
    const mcpRevokedCutoff = new Date(now - 30 * DAY_MS);

    // 1. Expired sessions
    const expiredSessionsWhere = { expiresAt: { lt: nowDate } };
    const expiredSessions = dryRun
      ? await prisma.session.count({ where: expiredSessionsWhere })
      : (await prisma.session.deleteMany({ where: expiredSessionsWhere })).count;

    // 2. Expired or old used auth tokens
    const expiredTokensWhere = {
      OR: [{ expiresAt: { lt: nowDate } }, { usedAt: { lt: usedTokenCutoff } }],
    };
    const expiredAuthTokens = dryRun
      ? await prisma.authToken.count({ where: expiredTokensWhere })
      : (await prisma.authToken.deleteMany({ where: expiredTokensWhere })).count;

    // 3. Soft-deleted documents older than 30 days (with storage media cleanup)
    const expiredTrashDocs = await prisma.document.findMany({
      where: { deletedAt: { lt: trashCutoff } },
      select: { id: true, userId: true },
      take: 200,
    });
    let purgedTrashDocuments = expiredTrashDocs.length;
    if (!dryRun && expiredTrashDocs.length > 0) {
      for (const d of expiredTrashDocs) {
        await cleanupDocumentMediaAssets(d.userId, d.id).catch(() => {});
      }
      const delRes = await prisma.document.deleteMany({
        where: { id: { in: expiredTrashDocs.map((d) => d.id) } },
      });
      purgedTrashDocuments = delRes.count;
    }

    // 4. Old billing webhook idempotency records (>90 days)
    const oldWebhooksWhere = { processedAt: { lt: webhookCutoff } };
    const prunedWebhookEvents = dryRun
      ? await prisma.billingWebhookEvent.count({ where: oldWebhooksWhere })
      : (await prisma.billingWebhookEvent.deleteMany({ where: oldWebhooksWhere })).count;

    // 5. Truly unreferenced orphan MediaAssets (documentId=null, >24h old, NOT referenced in any doc/profile)
    const orphanCandidates = await prisma.mediaAsset.findMany({
      where: { documentId: null, createdAt: { lt: orphanCutoff } },
      select: { id: true, userId: true, storageKey: true, url: true },
      take: 200,
    });

    const unreferencedOrphans: typeof orphanCandidates = [];
    const byUser = new Map<string, typeof orphanCandidates>();
    for (const c of orphanCandidates) {
      const arr = byUser.get(c.userId) || [];
      arr.push(c);
      byUser.set(c.userId, arr);
    }

    for (const [userId, assets] of byUser.entries()) {
      const [docs, mp] = await Promise.all([
        prisma.document.findMany({ where: { userId }, select: { contentJson: true } }),
        prisma.masterProfile.findUnique({ where: { userId }, select: { contactJson: true } }),
      ]);
      const haystack = [mp?.contactJson || "", ...docs.map((d) => d.contentJson || "")].join("\n");
      for (const asset of assets) {
        const isReferenced = haystack.includes(asset.id) || haystack.includes(asset.url);
        if (!isReferenced) {
          unreferencedOrphans.push(asset);
        }
      }
    }

    let prunedOrphanMedia = unreferencedOrphans.length;
    if (!dryRun && unreferencedOrphans.length > 0) {
      for (const orphan of unreferencedOrphans) {
        await deleteStorageObject(orphan.storageKey).catch(() => {});
      }
      const delMed = await prisma.mediaAsset.deleteMany({
        where: { id: { in: unreferencedOrphans.map((o) => o.id) } },
      });
      prunedOrphanMedia = delMed.count;
    }

    // 6. Expired or old used MCP OAuth codes
    const expiredMcpCodesWhere = {
      OR: Array.of({ expiresAt: { lt: nowDate } }, { usedAt: { lt: usedTokenCutoff } }),
    };
    const prunedMcpOAuthCodes = dryRun
      ? await prisma.mcpOAuthCode.count({ where: expiredMcpCodesWhere })
      : (await prisma.mcpOAuthCode.deleteMany({ where: expiredMcpCodesWhere })).count;

    // 7. Expired or old revoked (>30d) MCP access tokens
    const expiredMcpTokensWhere = {
      OR: Array.of({ expiresAt: { lt: nowDate } }, { revokedAt: { lt: mcpRevokedCutoff } }),
    };
    const prunedMcpAccessTokens = dryRun
      ? await prisma.mcpAccessToken.count({ where: expiredMcpTokensWhere })
      : (await prisma.mcpAccessToken.deleteMany({ where: expiredMcpTokensWhere })).count;

    const summary = {
      ok: true,
      dryRun,
      ranAt: nowDate.toISOString(),
      counts: {
        expiredSessions,
        expiredAuthTokens,
        purgedTrashDocuments,
        prunedWebhookEvents,
        prunedOrphanMedia,
        prunedMcpOAuthCodes,
        prunedMcpAccessTokens,
      },
    };
    logger.info("maintenance.cleanup.completed", summary);
    return NextResponse.json(summary, { status: 200, headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    logger.error("maintenance.cleanup.failed", { error: err });
    return NextResponse.json({ error: "Maintenance cleanup failed" }, { status: 500 });
  }
}
