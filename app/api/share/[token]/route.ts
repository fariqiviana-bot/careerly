import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { serializeDocument } from "@/lib/server/workspace";
import { enforceRateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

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
      include: { document: true },
    });

    if (!share || !share.document || share.document.deletedAt) {
      return NextResponse.json({ error: "Shared resume not found" }, { status: 404 });
    }

    if (!share.active) {
      return NextResponse.json(
        { error: "This share link has been disabled by the owner." },
        { status: 403 }
      );
    }

    if (share.expiresAt && share.expiresAt.getTime() < Date.now()) {
      return NextResponse.json({ error: "This share link has expired." }, { status: 410 });
    }

    const updated = await prisma.shareLink.update({
      where: { id: share.id },
      data: { viewCount: { increment: 1 } },
    });

    const doc = serializeDocument(share.document);
    if (!share.showContact && doc.content) {
      doc.content = {
        ...doc.content,
        email: "hidden@private.link",
        phone: "(Hidden for privacy)",
        location: doc.content.location ? "Location hidden" : "",
        linkedin: "",
        website: "",
        postalCode: "",
        dob: "",
        drivingLicense: "",
      };
    }

    return NextResponse.json({
      document: doc,
      share: {
        token: updated.token,
        viewCount: updated.viewCount,
        showContact: updated.showContact,
        expiresAt: updated.expiresAt ? updated.expiresAt.toISOString() : null,
      },
    });
  } catch (err) {
    console.error("[GET /api/share/[token]]", err);
    return NextResponse.json({ error: "Failed to load shared resume" }, { status: 500 });
  }
}
