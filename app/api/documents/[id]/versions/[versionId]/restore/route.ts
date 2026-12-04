import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { requireSessionUser } from "@/lib/server/auth";
import { serializeDocument } from "@/lib/server/workspace";

export const runtime = "nodejs";

const MAX_VERSIONS_PER_DOC = 30;

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string; versionId: string }> }
) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;
    const user = auth.user;

    const { id, versionId } = await context.params;
    const doc = await prisma.document.findFirst({
      where: { id, userId: user.id },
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

    await prisma.documentVersion.create({
      data: {
        documentId: doc.id,
        label: `Auto-Backup before restoring "${version.label}"`,
        trigger: "pre-restore",
        seriesId: doc.seriesId,
        contentJson: doc.contentJson,
        settingsJson: doc.settingsJson,
        visibilityJson: doc.visibilityJson,
        sectionOrderJson: doc.sectionOrderJson,
      },
    });

    const overflow = await prisma.documentVersion.findMany({
      where: { documentId: doc.id },
      orderBy: { createdAt: "desc" },
      skip: MAX_VERSIONS_PER_DOC,
      select: { id: true },
    });
    if (overflow.length > 0) {
      await prisma.documentVersion.deleteMany({
        where: { id: { in: overflow.map((o) => o.id) } },
      });
    }

    const restored = await prisma.document.update({
      where: { id: doc.id },
      data: {
        seriesId: version.seriesId,
        contentJson: version.contentJson,
        settingsJson: version.settingsJson,
        visibilityJson: version.visibilityJson,
        sectionOrderJson: version.sectionOrderJson,
      },
      include: { versions: { orderBy: { createdAt: "desc" }, take: MAX_VERSIONS_PER_DOC } },
    });

    return NextResponse.json({ document: serializeDocument(restored) });
  } catch (err) {
    console.error("[POST /api/documents/[id]/versions/[versionId]/restore]", err);
    return NextResponse.json({ error: "Failed to restore version" }, { status: 500 });
  }
}
