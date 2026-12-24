import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { requireSessionUser } from "@/lib/server/auth";
import { deleteStorageObject, getStorageObject } from "@/lib/server/storage";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!id || !/^med_[a-f0-9]{24}$/i.test(id)) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const asset = await prisma.mediaAsset.findUnique({ where: { id } });
    if (!asset) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const buf = await getStorageObject(asset.storageKey);
    if (!buf) {
      return NextResponse.json({ error: "Media file missing" }, { status: 404 });
    }

    return new NextResponse(new Uint8Array(buf), {
      status: 200,
      headers: {
        "Content-Type": asset.mimeType,
        "Content-Length": String(buf.length),
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cache-Control": "private, max-age=3600, must-revalidate",
      },
    });
  } catch (err) {
    console.error("[GET /api/media/[id]]", err);
    return NextResponse.json({ error: "Failed to load media" }, { status: 500 });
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
    const asset = await prisma.mediaAsset.findFirst({
      where: { id, userId: auth.user.id },
    });
    if (!asset) {
      return NextResponse.json({ error: "Media asset not found" }, { status: 404 });
    }

    await deleteStorageObject(asset.storageKey);
    await prisma.mediaAsset.delete({ where: { id: asset.id } });

    return NextResponse.json({ ok: true, deletedId: id });
  } catch (err) {
    console.error("[DELETE /api/media/[id]]", err);
    return NextResponse.json({ error: "Failed to delete media" }, { status: 500 });
  }
}
