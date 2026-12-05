import crypto from "crypto";
import sharp from "sharp";
import { prisma } from "@/lib/server/prisma";
import { deleteStorageObject, putStorageObject } from "@/lib/server/storage";

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB raw upload cap
export type MediaKind = "photo" | "signature";

export type DetectedImageFormat = "png" | "jpeg" | "webp";

/**
 * Inspects true leading magic bytes (NEVER trusts file extension or client MIME header).
 * Rejects SVG, HTML, scripts, ZIP/PDF polyglots, and unsupported binary formats.
 */
export function detectImageMagicBytes(buf: Buffer): DetectedImageFormat | null {
  if (!buf || buf.length < 12) return null;

  // Reject any XML/SVG/HTML header masquerading as an image
  const headAscii = buf.subarray(0, Math.min(buf.length, 512)).toString("utf8").trimStart().toLowerCase();
  if (
    headAscii.startsWith("<svg") ||
    headAscii.startsWith("<?xml") ||
    headAscii.startsWith("<!doctype") ||
    headAscii.startsWith("<html") ||
    headAscii.includes("<script")
  ) {
    return null;
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return "png";
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpeg";
  }

  // WebP: RIFF....WEBP
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x50 &&
    buf[11] === 0x56
  ) {
    return null; // Not valid WEBP
  }
  if (
    buf[0] === 0x52 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x46 &&
    buf[8] === 0x57 &&
    buf[9] === 0x45 &&
    buf[10] === 0x50 &&
    buf[11] === 0x50
  ) {
    return "webp";
  }

  return null;
}

export async function sanitizeAndStoreImage(params: {
  userId: string;
  documentId?: string | null;
  kind: MediaKind;
  rawBuffer: Buffer;
}) {
  const { userId, documentId, kind, rawBuffer } = params;
  if (!rawBuffer.length || rawBuffer.length > MAX_IMAGE_UPLOAD_BYTES) {
    throw new Error("Image size must be between 1 byte and 5 MB.");
  }

  const detected = detectImageMagicBytes(rawBuffer);
  if (!detected) {
    throw new Error("Invalid image binary signature. Only genuine PNG, JPEG, or WebP images are accepted.");
  }

  // Re-encode with sharp: validates pixel stream, auto-rotates, resizes safely, strips ALL EXIF/XMP/IPTC metadata
  let pipeline = sharp(rawBuffer, {
    limitInputPixels: 25_000_000, // prevents decompression bombs
    failOn: "error",
  })
    .rotate()
    .resize({
      width: kind === "signature" ? 1000 : 800,
      height: kind === "signature" ? 400 : 800,
      fit: "inside",
      withoutEnlargement: true,
    });

  let outBuffer: Buffer;
  let mimeType: string;
  let ext: string;

  if (kind === "signature") {
    outBuffer = await pipeline.png({ compressionLevel: 9, palette: false }).toBuffer();
    mimeType = "image/png";
    ext = "png";
  } else {
    outBuffer = await pipeline.webp({ quality: 86 }).toBuffer();
    mimeType = "image/webp";
    ext = "webp";
  }

  const meta = await sharp(outBuffer).metadata();
  const assetId = `med_${crypto.randomBytes(12).toString("hex")}`;
  const storageKey = `${userId}/${kind}/${assetId}.${ext}`;

  const stored = await putStorageObject(storageKey, outBuffer, mimeType);
  const url = stored.publicUrl || `/api/media/${assetId}`;

  // Orphan cleanup: remove previous replaced assets of the same kind on the same document
  if (documentId) {
    const previous = await prisma.mediaAsset.findMany({
      where: { userId, documentId, kind },
      select: { id: true, storageKey: true },
    });
    for (const old of previous) {
      await deleteStorageObject(old.storageKey);
    }
    if (previous.length > 0) {
      await prisma.mediaAsset.deleteMany({
        where: { id: { in: previous.map((p) => p.id) } },
      });
    }
  }

  const created = await prisma.mediaAsset.create({
    data: {
      id: assetId,
      userId,
      documentId: documentId || null,
      kind,
      storageKey,
      url,
      mimeType,
      sizeBytes: outBuffer.length,
      width: meta.width ?? null,
      height: meta.height ?? null,
    },
  });

  return created;
}

export async function cleanupDocumentMediaAssets(userId: string, documentId: string): Promise<number> {
  const assets = await prisma.mediaAsset.findMany({
    where: { userId, documentId },
    select: { id: true, storageKey: true },
  });
  for (const a of assets) {
    await deleteStorageObject(a.storageKey);
  }
  if (assets.length > 0) {
    await prisma.mediaAsset.deleteMany({ where: { id: { in: assets.map((a) => a.id) } } });
  }
  return assets.length;
}

export async function cleanupUserMediaAssets(userId: string): Promise<number> {
  const assets = await prisma.mediaAsset.findMany({
    where: { userId },
    select: { id: true, storageKey: true },
  });
  for (const a of assets) {
    await deleteStorageObject(a.storageKey);
  }
  return assets.length;
}
