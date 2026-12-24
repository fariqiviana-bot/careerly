import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { prisma } from "@/lib/server/prisma";
import { requireSessionUser } from "@/lib/server/auth";
import { assertFeature, isProSeries } from "@/lib/server/entitlements";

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
      select: { id: true, seriesId: true },
    });
    if (!doc) {
      return NextResponse.json({ error: "Save document first before sharing." }, { status: 404 });
    }

    let parsedExpiresAt: Date | null | undefined = undefined;
    if (body.expiresInDays === null || body.expiresInDays === 0) {
      parsedExpiresAt = null;
    } else if (typeof body.expiresInDays === "number" && Number.isFinite(body.expiresInDays) && body.expiresInDays > 0) {
      const clampedDays = Math.min(365, Math.max(1, Math.round(body.expiresInDays)));
      parsedExpiresAt = new Date(Date.now() + clampedDays * 86_400_000);
    }

    const existing = await prisma.shareLink.findFirst({
      where: { documentId: id },
      orderBy: { createdAt: "desc" },
    });

    const targetActive = typeof body.active === "boolean"
      ? body.active
      : existing
        ? existing.active
        : true;

    if (targetActive && isProSeries(doc.seriesId)) {
      const tplCheck = assertFeature(auth.user, "premiumTemplate", {
        reason: "Public sharing of Pro design templates requires Pro. Switch to a free ATS template (Ivy League, Single Column, or Minimal) or upgrade to Pro.",
      });
      if (!tplCheck.ok) return tplCheck.response;
    }

    if (existing) {
      const reEnabling = !existing.active && targetActive === true;
      const updated = await prisma.shareLink.update({
        where: { id: existing.id },
        data: {
          active: targetActive,
          ...(reEnabling ? { token: randomBytes(12).toString("base64url") } : {}),
          showContact: typeof body.showContact === "boolean" ? body.showContact : existing.showContact,
          ...(parsedExpiresAt !== undefined ? { expiresAt: parsedExpiresAt } : {}),
        },
      });
      return NextResponse.json({ share: updated });
    }

    const token = randomBytes(12).toString("base64url");
    const created = await prisma.shareLink.create({
      data: {
        token,
        documentId: id,
        active: targetActive,
        showContact: typeof body.showContact === "boolean" ? body.showContact : false,
        ...(parsedExpiresAt !== undefined ? { expiresAt: parsedExpiresAt } : {}),
      },
    });

    return NextResponse.json({ share: created }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/documents/[id]/share]", err);
    return NextResponse.json({ error: "Failed to update share link" }, { status: 500 });
  }
}

export async function DELETE(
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

    const result = await prisma.shareLink.updateMany({
      where: { documentId: id, active: true },
      data: { active: false },
    });

    return NextResponse.json({ revoked: true, count: result.count });
  } catch (err) {
    console.error("[DELETE /api/documents/[id]/share]", err);
    return NextResponse.json({ error: "Failed to revoke share link" }, { status: 500 });
  }
}