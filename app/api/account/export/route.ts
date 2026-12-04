import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { requireSessionUser, toPublicUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { serializeDocument, serializeMasterProfile } from "@/lib/server/workspace";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const rl = await enforceRateLimit(req, {
      scope: "account:export",
      limit: 5,
      windowMs: 15 * 60_000,
      keySuffix: auth.user.id,
    });
    if (!rl.ok) return rl.response;

    const [masterProfile, documents, applications, interviews, shareLinks, mediaAssets] = await Promise.all([
      prisma.masterProfile.findUnique({ where: { userId: auth.user.id } }),
      prisma.document.findMany({
        where: { userId: auth.user.id },
        include: { versions: { orderBy: { createdAt: "desc" } } },
        orderBy: { updatedAt: "desc" },
      }),
      prisma.jobApplication.findMany({ where: { userId: auth.user.id }, orderBy: { createdAt: "desc" } }),
      prisma.interviewSession.findMany({ where: { userId: auth.user.id }, orderBy: { createdAt: "desc" } }),
      prisma.shareLink.findMany({ where: { document: { userId: auth.user.id } } }),
      prisma.mediaAsset.findMany({
        where: { userId: auth.user.id },
        select: { id: true, kind: true, url: true, mimeType: true, sizeBytes: true, createdAt: true },
      }),
    ]);

    const bundle = {
      exportedAt: new Date().toISOString(),
      schema: "farnavi-gdpr-export-v1",
      account: toPublicUser(auth.user),
      masterProfile: masterProfile ? serializeMasterProfile(masterProfile) : null,
      documents: documents.map(serializeDocument),
      shareLinks: shareLinks.map((s) => ({
        id: s.id,
        documentId: s.documentId,
        active: s.active,
        showContact: s.showContact,
        viewCount: s.viewCount,
        expiresAt: s.expiresAt ? s.expiresAt.toISOString() : null,
        createdAt: s.createdAt.toISOString(),
      })),
      jobApplications: applications,
      interviewSessions: interviews,
      mediaAssets,
    };

    return new NextResponse(JSON.stringify(bundle, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="farnavi-data-export-${new Date().toISOString().slice(0, 10)}.json"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[GET /api/account/export]", err);
    return NextResponse.json({ error: "Failed to export account data" }, { status: 500 });
  }
}
