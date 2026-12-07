import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { serializeDocument } from "@/lib/server/workspace";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { assertFeature, isProSeries } from "@/lib/server/entitlements";
import { logger } from "@/lib/server/logger";

export const runtime = "nodejs";

function redactContactDeep(content: Record<string, any>): Record<string, any> {
  const redacted: Record<string, any> = {
    ...content,
    email: "hidden@private.link",
    phone: "(Hidden for privacy)",
    location: content.location ? "Location hidden" : "",
    address: "",
    linkedin: "",
    website: "",
    github: "",
    portfolio: "",
    postalCode: "",
    dob: "",
    drivingLicense: "",
  };
  if (content.personal && typeof content.personal === "object") {
    redacted.personal = {
      ...content.personal,
      email: "hidden@private.link",
      phone: "(Hidden for privacy)",
      location: content.personal.location ? "Location hidden" : "",
      address: "",
      linkedin: "",
      website: "",
      github: "",
      portfolio: "",
      postalCode: "",
      dob: "",
      drivingLicense: "",
    };
  }
  if (Array.isArray(content.references)) {
    redacted.references = content.references.map((ref: any) =>
      ref && typeof ref === "object"
        ? { ...ref, email: "", phone: "(Hidden for privacy)" }
        : ref
    );
  }
  return redacted;
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ token: string }> }
) {
  try {
    const rl = await enforceRateLimit(req, { scope: "public:share", limit: 60, windowMs: 60_000 });
    if (!rl.ok) return rl.response;

    const { token } = await context.params;
    if (!token || token.length > 128) {
      return NextResponse.json({ error: "Invalid share token" }, { status: 400 });
    }

    const share = await prisma.shareLink.findUnique({
      where: { token },
      include: { document: { include: { user: true } } },
    });

    if (!share || !share.document || share.document.deletedAt) {
      return NextResponse.json(
        { error: "Shared resume not found" },
        { status: 404, headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    if (!share.active) {
      return NextResponse.json(
        { error: "This share link has been disabled by the owner." },
        { status: 403, headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    if (share.expiresAt && share.expiresAt.getTime() < Date.now()) {
      return NextResponse.json(
        { error: "This share link has expired." },
        { status: 410, headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    if (isProSeries(share.document.seriesId) && share.document.user) {
      const ownerGate = assertFeature(share.document.user, "premiumTemplate", {
        reason: "This shared resume uses a Pro design template and is currently unavailable on a Free plan.",
      });
      if (!ownerGate.ok) return ownerGate.response;
    }

    const updated = await prisma.shareLink.update({
      where: { id: share.id },
      data: { viewCount: { increment: 1 } },
    });

    const doc = serializeDocument(share.document);
    delete (doc as any).tailoredJd;
    if (!share.showContact && doc.content) {
      doc.content = redactContactDeep(doc.content);
    }

    return NextResponse.json(
      {
        document: doc,
        share: {
          token: updated.token,
          viewCount: updated.viewCount,
          showContact: updated.showContact,
          expiresAt: updated.expiresAt ? updated.expiresAt.toISOString() : null,
        },
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    logger.error("public.share.failed", { error: err });
    return NextResponse.json({ error: "Failed to load shared resume" }, { status: 500 });
  }
}