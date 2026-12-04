import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { requireSessionUser } from "@/lib/server/auth";
import { serializeDocument, TRASH_RETENTION_DAYS } from "@/lib/server/workspace";

export const runtime = "nodejs";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    const doc = await prisma.document.findFirst({
      where: { id, userId: auth.user.id },
    });

    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }
    if (!doc.deletedAt) {
      return NextResponse.json({ document: serializeDocument(doc), alreadyActive: true });
    }

    const ageMs = Date.now() - doc.deletedAt.getTime();
    if (ageMs > TRASH_RETENTION_DAYS * 24 * 60 * 60 * 1000) {
      await prisma.document.delete({ where: { id: doc.id } }).catch(() => {});
      return NextResponse.json(
        { error: "Recovery window (30 days) has expired for this document" },
        { status: 410 }
      );
    }

    const restored = await prisma.document.update({
      where: { id: doc.id },
      data: { deletedAt: null },
    });

    return NextResponse.json({ ok: true, document: serializeDocument(restored) });
  } catch (err) {
    console.error("[POST /api/documents/[id]/restore]", err);
    return NextResponse.json({ error: "Failed to restore document" }, { status: 500 });
  }
}
