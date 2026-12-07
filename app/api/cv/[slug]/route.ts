import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { migrateDocumentContent } from "@/lib/server/content-migration";
import { assertFeature, isProSeries } from "@/lib/server/entitlements";
import { logger } from "@/lib/server/logger";

export const runtime = "nodejs";

function safeParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function GET(req: NextRequest, context: { params: Promise<{ slug: string }> }) {
  try {
    const rl = await enforceRateLimit(req, { scope: "public:cv", limit: 60, windowMs: 60_000 });
    if (!rl.ok) return rl.response;

    const { slug } = await context.params;
    let decoded = "";
    try {
      decoded = decodeURIComponent(slug || "");
    } catch {
      return NextResponse.json({ error: "Malformed slug encoding" }, { status: 400 });
    }
    const cleanSlug = decoded.trim().toLowerCase();
    if (!cleanSlug || cleanSlug.length > 120) {
      return NextResponse.json({ error: "Invalid slug" }, { status: 400 });
    }

    const doc = await prisma.document.findFirst({
      where: {
        type: "website",
        deletedAt: null,
        OR: [{ slug: cleanSlug }, { id: cleanSlug }],
      },
      include: { user: true },
    });

    if (!doc) {
      return NextResponse.json(
        { error: "Personal website not found" },
        { status: 404, headers: { "Cache-Control": "no-store, max-age=0" } }
      );
    }

    if (isProSeries(doc.seriesId) && doc.user) {
      const ownerGate = assertFeature(doc.user, "premiumTemplate", {
        reason: "This public CV uses a Pro design template and requires an active Pro plan.",
      });
      if (!ownerGate.ok) return ownerGate.response;
    }

    const { content } = migrateDocumentContent(safeParse(doc.contentJson, {}), doc.schemaVersion ?? 1);

    return NextResponse.json(
      {
        document: {
          id: doc.id,
          slug: doc.slug || cleanSlug,
          type: "website",
          title: doc.title,
          series: doc.seriesId,
          seriesId: doc.seriesId,
          template: doc.seriesId,
          activeTab: doc.activeTab,
          language: doc.language,
          accent: doc.accent,
          font: doc.font,
          score: doc.score,
          content,
          settings: safeParse(doc.settingsJson, {}),
          visibility: safeParse(doc.visibilityJson, {}),
          sectionOrder: safeParse(doc.sectionOrderJson, []),
          updatedAt: doc.updatedAt.toISOString(),
          createdAt: doc.createdAt.toISOString(),
        },
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    logger.error("public.cv.failed", { error: err });
    return NextResponse.json({ error: "Failed to load personal website" }, { status: 500 });
  }
}