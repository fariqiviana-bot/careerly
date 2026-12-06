import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/server/prisma";
import { withKeyLock } from "@/lib/server/concurrency";
import { requireSessionUser } from "@/lib/server/auth";
import { buildProRequiredResponse, FREE_MAX_DOCUMENTS, getUserEntitlements, isProSeries, requireEntitlement } from "@/lib/server/entitlements";
import { CreateDocumentSchema, MAX_DOCUMENT_PAYLOAD_BYTES } from "@/lib/server/schemas";
import { CURRENT_CONTENT_SCHEMA_VERSION, migrateDocumentContent } from "@/lib/server/content-migration";
import {
  MAX_VERSIONS_PER_DOC,
  purgeExpiredTrashForUser,
  serializeDocument,
  serializeDocumentSummary,
} from "@/lib/server/workspace";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;
    const user = auth.user;

    purgeExpiredTrashForUser(user.id).catch(() => {});

    const { searchParams } = new URL(req.url);
    const type = searchParams.get("type");
    const seriesId = searchParams.get("seriesId");
    const trash = searchParams.get("trash") === "1";
    const summaryOnly = searchParams.get("fields") === "summary";
    const cursor = searchParams.get("cursor")?.trim() || undefined;
    const rawLimit = Number(searchParams.get("limit") || 50);
    const limit = Number.isFinite(rawLimit) ? Math.min(100, Math.max(1, Math.floor(rawLimit))) : 50;

    const where = {
      userId: user.id,
      deletedAt: trash ? { not: null } : null,
      ...(type ? { type } : {}),
      ...(seriesId ? { seriesId } : {}),
    };

    const orderBy = trash
      ? [{ deletedAt: "desc" as const }, { id: "asc" as const }]
      : [{ pinned: "desc" as const }, { updatedAt: "desc" as const }, { id: "asc" as const }];

    if (summaryOnly) {
      const rows = await prisma.document.findMany({
        where,
        orderBy,
        take: limit + 1,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: {
          id: true,
          type: true,
          slug: true,
          title: true,
          seriesId: true,
          activeTab: true,
          language: true,
          accent: true,
          font: true,
          score: true,
          pinned: true,
          label: true,
          schemaVersion: true,
          targetJobTitle: true,
          targetCompany: true,
          deletedAt: true,
          createdAt: true,
          updatedAt: true,
        },
      });
      const hasMore = rows.length > limit;
      const pageRows = hasMore ? rows.slice(0, limit) : rows;
      const nextCursor = hasMore ? pageRows[pageRows.length - 1]?.id ?? null : null;
      return NextResponse.json({
        documents: pageRows.map(serializeDocumentSummary),
        nextCursor,
        hasMore,
      });
    }

    const docs = await prisma.document.findMany({
      where,
      orderBy,
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    });

    const hasMore = docs.length > limit;
    const pageDocs = hasMore ? docs.slice(0, limit) : docs;
    const nextCursor = hasMore ? pageDocs[pageDocs.length - 1]?.id ?? null : null;

    return NextResponse.json({
      documents: pageDocs.map((d) => serializeDocument(d)),
      nextCursor,
      hasMore,
    });
  } catch (err) {
    console.error("[GET /api/documents]", err);
    return NextResponse.json({ error: "Failed to load documents" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;
    const user = auth.user;

    const declaredLen = Number(req.headers.get("content-length") || 0);
    if (declaredLen > MAX_DOCUMENT_PAYLOAD_BYTES) {
      return NextResponse.json({ error: "Document payload exceeds the 4 MB limit." }, { status: 413 });
    }
    const rawText = await req.text();
    if (Buffer.byteLength(rawText, "utf8") > MAX_DOCUMENT_PAYLOAD_BYTES) {
      return NextResponse.json({ error: "Document payload exceeds the 4 MB limit." }, { status: 413 });
    }
    let raw: any;
    try {
      raw = JSON.parse(rawText);
    } catch {
      return NextResponse.json({ error: "Invalid JSON payload" }, { status: 400 });
    }
    const parsed = CreateDocumentSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid document payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const id = d.id || `doc_${randomUUID().replace(/-/g, "").slice(0, 12)}`;

    // Server-side template entitlement check before locking
    if (isProSeries(d.seriesId)) {
      const tplCheck = requireEntitlement(user, "premiumTemplate");
      if (!tplCheck.ok) return tplCheck.response;
    }

    const normalizedSlug = d.slug !== undefined ? (d.slug ? d.slug.toLowerCase() : null) : undefined;
    const { content: migratedContent } = migrateDocumentContent(d.content, CURRENT_CONTENT_SCHEMA_VERSION);
    const contentStr = JSON.stringify(migratedContent);
    const settingsStr = JSON.stringify(d.settings);
    const visibilityStr = JSON.stringify(d.visibility);
    const sectionOrderStr = JSON.stringify(d.sectionOrder);
    const customLabelsStr = JSON.stringify(d.customLabels);
    const headerFooterStr = JSON.stringify(d.headerFooter);

    type TxOutcome =
      | { ok: true; saved: any }
      | { ok: false; response: NextResponse };

    const txOutcome: TxOutcome = await withKeyLock(`doc-cap:${user.id}`, async () => {
      return prisma.$transaction(async (tx) => {
        // Acquire exclusive write lock on User row (serializes concurrent Free-cap checks across PostgreSQL replicas)
        await tx.user.update({
          where: { id: user.id },
          data: { updatedAt: new Date() },
          select: { id: true },
        });

        const existingOwner = await tx.document.findUnique({ where: { id }, select: { userId: true } });
        if (existingOwner && existingOwner.userId !== user.id) {
          return {
            ok: false,
            response: NextResponse.json({ error: "Document belongs to another user" }, { status: 403 }),
          };
        }

        if (!existingOwner) {
          const ent = getUserEntitlements(user);
          if (ent.plan === "free") {
            const activeCount = await tx.document.count({ where: { userId: user.id, deletedAt: null } });
            if (activeCount >= FREE_MAX_DOCUMENTS) {
              return {
                ok: false,
                response: buildProRequiredResponse(
                  "premiumTemplate",
                  `Free plan supports up to ${FREE_MAX_DOCUMENTS} active documents. Start a 7-day free trial or upgrade to Pro for unlimited documents.`,
                  { code: "DOCUMENT_LIMIT_REACHED", limit: FREE_MAX_DOCUMENTS, current: activeCount, canStartTrial: !user.trialStartedAt }
                ),
              };
            }
          }
        }

        if (normalizedSlug) {
          const slugOwner = await tx.document.findFirst({
            where: { slug: normalizedSlug, NOT: { id } },
            select: { id: true },
          });
          if (slugOwner) {
            return {
              ok: false,
              response: NextResponse.json(
                { error: "This public URL slug is already taken. Please choose another one." },
                { status: 409 }
              ),
            };
          }
        }

        const saved = await tx.document.upsert({
          where: { id },
          update: {
            userId: user.id,
            deletedAt: null,
            schemaVersion: CURRENT_CONTENT_SCHEMA_VERSION,
            type: d.type,
            ...(d.slug !== undefined ? { slug: d.slug ? d.slug.toLowerCase() : null } : {}),
            title: d.title,
            seriesId: d.seriesId,
            activeTab: d.activeTab,
            language: d.language,
            accent: d.accent,
            font: d.font,
            score: d.score,
            pinned: d.pinned,
            label: d.label ?? null,
            targetJobTitle: d.targetJobTitle ?? null,
            targetCompany: d.targetCompany ?? null,
            targetJd: d.targetJd ?? null,
            contentJson: contentStr,
            settingsJson: settingsStr,
            visibilityJson: visibilityStr,
            sectionOrderJson: sectionOrderStr,
            customLabelsJson: customLabelsStr,
            headerFooterJson: headerFooterStr,
          },
          create: {
            id,
            userId: user.id,
            schemaVersion: CURRENT_CONTENT_SCHEMA_VERSION,
            type: d.type,
            ...(d.slug !== undefined ? { slug: d.slug ? d.slug.toLowerCase() : null } : {}),
            title: d.title,
            seriesId: d.seriesId,
            activeTab: d.activeTab,
            language: d.language,
            accent: d.accent,
            font: d.font,
            score: d.score,
            pinned: d.pinned,
            label: d.label ?? null,
            targetJobTitle: d.targetJobTitle ?? null,
            targetCompany: d.targetCompany ?? null,
            targetJd: d.targetJd ?? null,
            contentJson: contentStr,
            settingsJson: settingsStr,
            visibilityJson: visibilityStr,
            sectionOrderJson: sectionOrderStr,
            customLabelsJson: customLabelsStr,
            headerFooterJson: headerFooterStr,
          },
        });

        return { ok: true, saved };
      });
    });

    if (!txOutcome.ok) return txOutcome.response;
    const saved = txOutcome.saved;

    const existingCount = await prisma.documentVersion.count({
      where: { documentId: saved.id },
    });
    if (existingCount === 0) {
      await prisma.documentVersion.create({
        data: {
          documentId: saved.id,
          label: "Initial Version",
          trigger: "auto",
          seriesId: saved.seriesId,
          schemaVersion: CURRENT_CONTENT_SCHEMA_VERSION,
          contentJson: saved.contentJson,
          settingsJson: saved.settingsJson,
          visibilityJson: saved.visibilityJson,
          sectionOrderJson: saved.sectionOrderJson,
          customLabelsJson: saved.customLabelsJson,
          headerFooterJson: saved.headerFooterJson,
        },
      });
    }

    const withVersions = await prisma.document.findUnique({
      where: { id: saved.id },
      include: { versions: { orderBy: { createdAt: "desc" }, take: MAX_VERSIONS_PER_DOC } },
    });

    return NextResponse.json(
      { document: serializeDocument(withVersions ?? saved) },
      { status: 201 }
    );
  } catch (err: any) {
    if (err?.code === "P2002") {
      return NextResponse.json(
        { error: "This public URL slug is already taken. Please choose another one." },
        { status: 409 }
      );
    }
    console.error("[POST /api/documents]", err);
    return NextResponse.json({ error: "Failed to save document" }, { status: 500 });
  }
}
