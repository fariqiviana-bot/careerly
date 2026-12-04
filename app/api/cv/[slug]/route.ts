import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { migrateDocumentContent } from "@/lib/server/content-migration";

export const runtime = "nodejs";

function safeParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch (err) {
    console.warn("[api/cv] JSON parse fallback:", err);
    return fallback;
  }
}

export async function GET(req: NextRequest, context: { params: Promise<{ slug: string }> }) {
  try {
    const rl = await enforceRateLimit(req, { scope: "public:cv", limit: 60, windowMs: 60_000 });
    if (!rl.ok) return rl.response;

    const { slug } = await context.params;
    const cleanSlug = decodeURIComponent(slug || "").trim().toLowerCase();
    if (!cleanSlug || cleanSlug.length > 120) {
      return NextResponse.json({ error: "Invalid slug" }, { status: 400 });
    }

    const doc = await prisma.document.findFirst({
      where: {
        type: "website",
        deletedAt: null,
        OR: [{ slug: cleanSlug }, { id: cleanSlug }],
      },
    });

    if (!doc) {
      return NextResponse.json({ error: "Personal website not found" }, { status: 404 });
    }

    const { content } = migrateDocumentContent(safeParse(doc.contentJson, {}), doc.schemaVersion ?? 1);

    return NextResponse.json({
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
    });
  } catch (err) {
    console.error("[GET /api/cv/[slug]]", err);
    return NextResponse.json({ error: "Failed to load personal website" }, { status: 500 });
  }
}
