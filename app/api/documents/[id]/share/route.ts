import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { prisma } from "@/lib/server/prisma";
import { requireSessionUser } from "@/lib/server/auth";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    const doc = await prisma.document.findFirst({
      where: { id, userId: auth.user.id, deletedAt: null },
      select: { id: true },
    });
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    const share = await prisma.shareLink.findFirst({
      where: { documentId: id },
      orderBy: { createdAt: "desc" },
    });

    return NextResponse.json({ share });
  } catch (err) {
    console.error("[GET /api/documents/[id]/share]", err);
    return NextResponse.json({ error: "Failed to load share settings" }, { status: 500 });
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));

    const doc = await prisma.document.findFirst({
      where: { id, userId: auth.user.id, deletedAt: null },
      select: { id: true },
    });
    if (!doc) {
      return NextResponse.json({ error: "Save document first before sharing." }, { status: 404 });
    }

    const existing = await prisma.shareLink.findFirst({
      where: { documentId: id },
      orderBy: { createdAt: "desc" },
    });

    if (existing) {
      const updated = await prisma.shareLink.update({
        where: { id: existing.id },
        data: {
          active: typeof body.active === "boolean" ? body.active : true,
          showContact: typeof body.showContact === "boolean" ? body.showContact : existing.showContact,
        },
      });
      return NextResponse.json({ share: updated });
    }

    const token = randomBytes(12).toString("base64url");
    const created = await prisma.shareLink.create({
      data: {
        token,
        documentId: id,
        active: typeof body.active === "boolean" ? body.active : true,
        showContact: typeof body.showContact === "boolean" ? body.showContact : true,
      },
    });

    return NextResponse.json({ share: created }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/documents/[id]/share]", err);
    return NextResponse.json({ error: "Failed to update share link" }, { status: 500 });
  }
}
