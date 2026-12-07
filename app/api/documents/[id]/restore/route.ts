import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { requireSessionUser } from "@/lib/server/auth";
import { withKeyLock } from "@/lib/server/concurrency";
import { assertFreeDocumentCapInTx } from "@/lib/server/entitlements";
import { serializeDocument, TRASH_RETENTION_DAYS } from "@/lib/server/workspace";

export const runtime = "nodejs";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;
    const user = auth.user;

    const { id } = await context.params;
    const doc = await prisma.document.findFirst({
      where: { id, userId: user.id },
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

    type RestoreOutcome =
      | { ok: true; restored: any }
      | { ok: false; response: NextResponse };

    const outcome: RestoreOutcome = await withKeyLock(`doc-cap:${user.id}`, async () => {
      return prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: user.id },
          data: { updatedAt: new Date() },
          select: { id: true },
        });

        const currentDoc = await tx.document.findFirst({
          where: { id, userId: user.id },
        });
        if (!currentDoc) {
          return {
            ok: false,
            response: NextResponse.json({ error: "Document not found" }, { status: 404 }),
          };
        }
        if (!currentDoc.deletedAt) {
          return { ok: true, restored: currentDoc };
        }

        const cap = await assertFreeDocumentCapInTx(tx, user, currentDoc.type);
        if (!cap.ok) return cap;

        const restored = await tx.document.update({
          where: { id: currentDoc.id },
          data: { deletedAt: null },
        });
        return { ok: true, restored };
      });
    });

    if (!outcome.ok) return outcome.response;
    return NextResponse.json({ ok: true, document: serializeDocument(outcome.restored) });
  } catch (err) {
    console.error("[POST /api/documents/[id]/restore]", err);
    return NextResponse.json({ error: "Failed to restore document" }, { status: 500 });
  }
}