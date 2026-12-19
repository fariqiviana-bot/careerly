import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { requireSessionUser } from "@/lib/server/auth";
import { requireEntitlement } from "@/lib/server/entitlements";
import { FREE_BASIC_VERSION_RESTORE_LIMIT } from "@/lib/billing/plan-policy";
import { MAX_VERSIONS_PER_DOC, pruneDocumentVersions, serializeDocument } from "@/lib/server/workspace";

export const runtime = "nodejs";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string; versionId: string }> }
) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const { id, versionId } = await context.params;
    const doc = await prisma.document.findFirst({
      where: { id, userId: auth.user.id, deletedAt: null },
    });
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const version = await prisma.documentVersion.findFirst({
      where: { id: versionId, documentId: doc.id },
    });
    if (!version) {
      return NextResponse.json({ error: "Version not found" }, { status: 404 });
    }

    const ent = requireEntitlement(auth.user, "versionHistory");
    if (!ent.ok) {
      const latestFreeVersions = await prisma.documentVersion.findMany({
        where: { documentId: doc.id },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: FREE_BASIC_VERSION_RESTORE_LIMIT,
        select: { id: true },
      });
      if (!latestFreeVersions.some((v) => v.id === version.id)) {
        return ent.response;
      }
    }

    await prisma.documentVersion.create({
      data: {
        documentId: doc.id,
        label: `Auto-Backup before restoring "${version.label}"`,
        trigger: "pre-restore",
        seriesId: doc.seriesId,
        schemaVersion: doc.schemaVersion,
        contentJson: doc.contentJson,
        settingsJson: doc.settingsJson,
        visibilityJson: doc.visibilityJson,
        sectionOrderJson: doc.sectionOrderJson,
        customLabelsJson: doc.customLabelsJson,
        headerFooterJson: doc.headerFooterJson,
      },
    });

    await pruneDocumentVersions(doc.id);

    const restored = await prisma.document.update({
      where: { id: doc.id },
      data: {
        seriesId: version.seriesId,
        schemaVersion: version.schemaVersion,
        contentJson: version.contentJson,
        settingsJson: version.settingsJson,
        visibilityJson: version.visibilityJson,
        sectionOrderJson: version.sectionOrderJson,
        customLabelsJson: version.customLabelsJson,
        headerFooterJson: version.headerFooterJson,
      },
      include: { versions: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: MAX_VERSIONS_PER_DOC } },
    });

    return NextResponse.json({ document: serializeDocument(restored) });
  } catch (err) {
    console.error("[POST /api/documents/[id]/versions/[versionId]/restore]", err);
    return NextResponse.json({ error: "Failed to restore version" }, { status: 500 });
  }
}
