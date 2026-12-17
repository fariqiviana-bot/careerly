import { NextResponse } from "next/server";
import type { User } from "@prisma/client";
import { TEMPLATE_CATALOG } from "@/lib/template-catalog";
import designMap from "@/lib/template-design.json";
import { assertFeature, isProSeries } from "@/lib/server/entitlements";

export const MAX_PDF_EXPORT_BYTES = 4 * 1024 * 1024;
const GENERIC_DEFAULT_ACCENT = "#202124";
const GENERIC_DEFAULT_FONT = "merriweather";

type DesignEntry = {
  accent?: string | null;
  heading?: string | null;
  body?: string | null;
};

const DESIGN_MAP = designMap as Record<string, DesignEntry>;

function norm(v: unknown): string {
  return typeof v === "string" ? v.trim().toLowerCase() : "";
}

function getAllowedDefaultAccents(seriesId: string): Set<string> {
  const allowed = new Set<string>([GENERIC_DEFAULT_ACCENT]);
  const key = String(seriesId || "11").trim();
  const catalog = TEMPLATE_CATALOG.find((t) => t.id === key);
  if (catalog?.accent) allowed.add(norm(catalog.accent));
  const design = DESIGN_MAP[key];
  if (design?.accent) allowed.add(norm(design.accent));
  return allowed;
}

function getAllowedDefaultFonts(seriesId: string): Set<string> {
  const allowed = new Set<string>([GENERIC_DEFAULT_FONT]);
  const key = String(seriesId || "11").trim();
  const catalog = TEMPLATE_CATALOG.find((t) => t.id === key);
  if (catalog?.fonts?.heading) allowed.add(norm(catalog.fonts.heading));
  if (catalog?.fonts?.body) allowed.add(norm(catalog.fonts.body));
  const design = DESIGN_MAP[key];
  if (design?.heading) allowed.add(norm(design.heading));
  if (design?.body) allowed.add(norm(design.body));
  return allowed;
}

export function hasEmbeddedPhoto(content: Record<string, any> | null | undefined): boolean {
  if (!content || typeof content !== "object") return false;
  const candidates = [
    content.photo,
    content.photoUrl,
    content.personal?.photo,
    content.personal?.photoUrl,
    content.contact?.photo,
    content.contact?.photoUrl,
  ];
  return candidates.some((val) => typeof val === "string" && val.trim().length > 0);
}

export function checkPdfPayloadSize(params: {
  contentLengthHeader?: string | null;
  rawText?: string;
}): { ok: true } | { ok: false; response: NextResponse } {
  const headerLen = Number(params.contentLengthHeader || 0);
  if (Number.isFinite(headerLen) && headerLen > MAX_PDF_EXPORT_BYTES) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "PDF export payload exceeds 4 MB limit" },
        { status: 413, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }
  if (
    typeof params.rawText === "string" &&
    Buffer.byteLength(params.rawText, "utf8") > MAX_PDF_EXPORT_BYTES
  ) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "PDF export payload exceeds 4 MB limit" },
        { status: 413, headers: { "Cache-Control": "no-store" } }
      ),
    };
  }
  return { ok: true };
}

export function validatePdfExportEntitlements(params: {
  user: User;
  seriesId: string;
  accent?: string | null;
  font?: string | null;
  content?: Record<string, any> | null;
}): { ok: true } | { ok: false; response: NextResponse } {
  const { user, seriesId } = params;

  if (isProSeries(seriesId)) {
    const tplCheck = assertFeature(user, "premiumTemplate");
    if (!tplCheck.ok) return tplCheck;
  }

  const requestedAccent = norm(params.accent);
  if (requestedAccent) {
    const allowedAccents = getAllowedDefaultAccents(seriesId);
    if (!allowedAccents.has(requestedAccent)) {
      const colorCheck = assertFeature(user, "designColors");
      if (!colorCheck.ok) return colorCheck;
    }
  }

  const requestedFont = norm(params.font);
  if (requestedFont) {
    const allowedFonts = getAllowedDefaultFonts(seriesId);
    if (!allowedFonts.has(requestedFont)) {
      const fontCheck = assertFeature(user, "designFonts");
      if (!fontCheck.ok) return fontCheck;
    }
  }

  if (hasEmbeddedPhoto(params.content)) {
    const photoCheck = assertFeature(user, "photo");
    if (!photoCheck.ok) return photoCheck;
  }

  return { ok: true };
}
