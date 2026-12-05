import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { requireSessionUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { requireEntitlement } from "@/lib/server/entitlements";
import { MAX_IMAGE_UPLOAD_BYTES, sanitizeAndStoreImage, type MediaKind } from "@/lib/server/media";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const rl = await enforceRateLimit(req, {
      scope: "media:upload",
      limit: 20,
      windowMs: 60_000,
      keySuffix: auth.user.id,
    });
    if (!rl.ok) return rl.response;

    const contentType = req.headers.get("content-type") || "";
    if (!contentType.includes("multipart/form-data")) {
      return NextResponse.json({ error: "Expected multipart/form-data upload" }, { status: 400 });
    }

    const form = await req.formData();
    const file = form.get("file");
    const rawKind = String(form.get("kind") || "photo").trim().toLowerCase();
    const kind: MediaKind = rawKind === "signature" ? "signature" : "photo";
    const documentId = String(form.get("documentId") || "").trim() || null;

    if (kind === "photo") {
      const ent = requireEntitlement(auth.user, "photo");
      if (!ent.ok) return ent.response;
    }

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No image file provided" }, { status: 400 });
    }
    if (file.size === 0 || file.size > MAX_IMAGE_UPLOAD_BYTES) {
      return NextResponse.json({ error: "Image must be under 5 MB" }, { status: 400 });
    }

    if (documentId) {
      const doc = await prisma.document.findFirst({
        where: { id: documentId, userId: auth.user.id, deletedAt: null },
        select: { id: true },
      });
      if (!doc) {
        return NextResponse.json({ error: "Target document not found" }, { status: 404 });
      }
    }

    const rawBuffer = Buffer.from(await file.arrayBuffer());
    try {
      const asset = await sanitizeAndStoreImage({
        userId: auth.user.id,
        documentId,
        kind,
        rawBuffer,
      });
      return NextResponse.json(
        {
          asset: {
            id: asset.id,
            url: asset.url,
            kind: asset.kind,
            mimeType: asset.mimeType,
            sizeBytes: asset.sizeBytes,
            width: asset.width,
            height: asset.height,
          },
        },
        { status: 201, headers: { "Cache-Control": "no-store" } }
      );
    } catch (imgErr: any) {
      return NextResponse.json(
        { error: imgErr?.message || "Invalid or corrupted image file" },
        { status: 400 }
      );
    }
  } catch (err) {
    console.error("[POST /api/media/upload]", err);
    return NextResponse.json({ error: "Failed to upload image" }, { status: 500 });
  }
}
