import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { requireSessionUser } from "@/lib/server/auth";
import { withKeyLock } from "@/lib/server/concurrency";
import { assertFreeDocumentCapInTx } from "@/lib/server/entitlements";
import { cleanupDocumentMediaAssets } from "@/lib/server/media";
import { UpdateDocumentSchema, MAX_DOCUMENT_PAYLOAD_BYTES } from "@/lib/server/schemas";
import { CURRENT_CONTENT_SCHEMA_VERSION, migrateDocumentContent } from "@/lib/server/content-migration";
import { MAX_VERSIONS_PER_DOC, serializeDocument } from "@/lib/server/workspace";

export const runtime = "nodejs";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;
    const user = auth.user;

    const { id } = await context.params;
    const includeDeleted = req.nextUrl.searchParams.get("includeDeleted") === "1";

    const doc = await prisma.document.findFirst({
      where: { id, userId: user.id, ...(includeDeleted ? {} : { deletedAt: null }) },
      include: { versions: { orderBy: [{ createdAt: "desc" }, { id: "desc" }], take: MAX_VERSIONS_PER_DOC } },
    });

    if (!doc) {
      if (req.nextUrl.searchParams.get("optional") === "1") {
        return NextResponse.json({ document: null }, { status: 200 });
      }
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    return NextResponse.json({ document: serializeDocument(doc) });
  } catch (err) {
    console.error("[GET /api/documents/[id]]", err);
    return NextResponse.json({ error: "Failed to fetch document" }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;
    const user = auth.user;

    const { id } = await context.params;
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
    const parsed = UpdateDocumentSchema.safeParse(raw);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid patch payload", issues: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const existing = await prisma.document.findFirst({
      where: { id, userId: user.id, deletedAt: null },
      select: { id: true, seriesId: true, updatedAt: true, type: true },
    });

    const d = parsed.data;
    if (existing && d.expectedUpdatedAt) {
      const expectedMs = Date.parse(d.expectedUpdatedAt);
      const actualMs = existing.updatedAt ? new Date(existing.updatedAt).getTime() : 0;
      if (Number.isFinite(expectedMs) && actualMs > expectedMs + 50) {
        const fullExisting = await prisma.document.findUnique({ where: { id } });
        return NextResponse.json(
          {
            error: "Document was updated in another session or tab",
            code: "CONFLICT",
            serverUpdatedAt: existing.updatedAt,
            document: fullExisting ? serializeDocument(fullExisting) : undefined,
          },
          { status: 409 }
        );
      }
    }

    // All 8 templates are open for Free users in editor/preview; Grandfathering ensures existing docs are always editable.

    const data: Record<string, any> = {};
    if (d.type !== undefined) data.type = d.type;
    if (d.slug !== undefined) data.slug = d.slug ? d.slug.toLowerCase() : null;
    if (d.title !== undefined) data.title = d.title;
    if (d.seriesId !== undefined) data.seriesId = d.seriesId;
    if (d.activeTab !== undefined) data.activeTab = d.activeTab;
    if (d.language !== undefined) data.language = d.language;
    if (d.accent !== undefined) data.accent = d.accent;
    if (d.font !== undefined) data.font = d.font;
    if (d.score !== undefined) data.score = d.score;
    if (d.pinned !== undefined) data.pinned = d.pinned;
    if (d.label !== undefined) data.label = d.label;
    if (d.targetJobTitle !== undefined) data.targetJobTitle = d.targetJobTitle;
    if (d.targetCompany !== undefined) data.targetCompany = d.targetCompany;
    if (d.targetJd !== undefined) data.targetJd = d.targetJd;
    if (d.content !== undefined) {
      const { content: migrated } = migrateDocumentContent(d.content, CURRENT_CONTENT_SCHEMA_VERSION);
      data.contentJson = JSON.stringify(migrated);
      data.schemaVersion = CURRENT_CONTENT_SCHEMA_VERSION;
    }
    if (d.settings !== undefined) data.settingsJson = JSON.stringify(d.settings);
    if (d.visibility !== undefined) data.visibilityJson = JSON.stringify(d.visibility);
    if (d.sectionOrder !== undefined) data.sectionOrderJson = JSON.stringify(d.sectionOrder);
    if (d.customLabels !== undefined) data.customLabelsJson = JSON.stringify(d.customLabels);
    if (d.headerFooter !== undefined) data.headerFooterJson = JSON.stringify(d.headerFooter);

    if (data.slug) {
      const slugOwner = await prisma.document.findFirst({
        where: { slug: data.slug, NOT: { id } },
        select: { id: true },
      });
      if (slugOwner) {
        return NextResponse.json(
          { error: "This public URL slug is already taken. Please choose another one." },
          { status: 409 }
        );
      }
    }

    let saved;
    if (!existing) {
      if (req.nextUrl.searchParams.get("upsert") !== "1") {
        return NextResponse.json({ error: "Document not found" }, { status: 404 });
      }
      const { content: migrated } = migrateDocumentContent(d.content ?? {}, CURRENT_CONTENT_SCHEMA_VERSION);
      type UpsertOutcome = { ok: true; saved: any } | { ok: false; response: NextResponse };
      const upsertOutcome: UpsertOutcome = await withKeyLock(`doc-cap:${user.id}`, async () => {
        return prisma.$transaction(async (tx) => {
          await tx.user.update({
            where: { id: user.id },
            data: { updatedAt: new Date() },
            select: { id: true },
          });

          const existingAny = await tx.document.findUnique({
            where: { id },
            select: { userId: true, deletedAt: true, type: true },
          });
          if (existingAny && existingAny.userId !== user.id) {
            return {
              ok: false,
              response: NextResponse.json({ error: "Document not found" }, { status: 404 }),
            };
          }

          if (!existingAny || existingAny.deletedAt !== null) {
            const targetType = d.type ?? existingAny?.type ?? "resume";
            const cap = await assertFreeDocumentCapInTx(tx, user, targetType);
            if (!cap.ok) return cap;
          }

          const row = await tx.document.upsert({
            where: { id },
            update: { ...data, deletedAt: null },
            create: {
              id,
              userId: user.id,
              schemaVersion: CURRENT_CONTENT_SCHEMA_VERSION,
              type: d.type ?? "resume",
              title: d.title ?? "Untitled Resume",
              seriesId: d.seriesId ?? "11",
              activeTab: d.activeTab ?? "resume",
              language: d.language ?? "English",
              accent: d.accent ?? "#202124",
              font: d.font ?? "Merriweather",
              score: d.score ?? 0,
              pinned: d.pinned ?? false,
              contentJson: JSON.stringify(migrated),
              settingsJson: JSON.stringify(d.settings ?? {}),
              visibilityJson: JSON.stringify(d.visibility ?? {}),
              sectionOrderJson: JSON.stringify(d.sectionOrder ?? []),
              customLabelsJson: JSON.stringify(d.customLabels ?? {}),
              headerFooterJson: JSON.stringify(d.headerFooter ?? { headerText: "", footerText: "", pageNumbering: "none" }),
            },
          });
          return { ok: true, saved: row };
        });
      });
      if (!upsertOutcome.ok) return upsertOutcome.response;
      saved = upsertOutcome.saved;
    } else {
      const bucketOf = (t: string | null | undefined) => {
        const n = String(t || "resume").trim().toLowerCase();
        if (n === "resume" || n === "tailored") return "resume";
        if (n === "cover") return "cover";
        return null;
      };
      const targetBucket = d.type !== undefined ? bucketOf(d.type) : null;
      const existingBucket = bucketOf(existing.type);
      if (d.type !== undefined && targetBucket !== null && targetBucket !== existingBucket) {
        type MutateOutcome = { ok: true; saved: any } | { ok: false; response: NextResponse };
        const mutateOutcome: MutateOutcome = await withKeyLock(`doc-cap:${user.id}`, async () => {
          return prisma.$transaction(async (tx) => {
            await tx.user.update({
              where: { id: user.id },
              data: { updatedAt: new Date() },
              select: { id: true },
            });
            const current = await tx.document.findUnique({
              where: { id },
              select: { userId: true, deletedAt: true, type: true },
            });
            if (!current || current.userId !== user.id || current.deletedAt !== null) {
              return {
                ok: false,
                response: NextResponse.json({ error: "Document not found" }, { status: 404 }),
              };
            }
            if (targetBucket !== bucketOf(current.type)) {
              const cap = await assertFreeDocumentCapInTx(tx, user, d.type!);
              if (!cap.ok) return cap;
            }
            const row = await tx.document.update({
              where: { id },
              data,
            });
            return { ok: true, saved: row };
          });
        });
        if (!mutateOutcome.ok) return mutateOutcome.response;
        saved = mutateOutcome.saved;
      } else {
        saved = await prisma.document.update({
          where: { id },
          data,
        });
      }
    }

    return NextResponse.json({
      document: serializeDocument(saved),
      savedAt: saved.updatedAt.toISOString(),
    });
  } catch (err: any) {
    if (err?.code === "P2002") {
      return NextResponse.json(
        { error: "This public URL slug is already taken. Please choose another one." },
        { status: 409 }
      );
    }
    console.error("[PATCH /api/documents/[id]]", err);
    return NextResponse.json({ error: "Failed to update document" }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;
    const user = auth.user;

    const { id } = await context.params;
    const permanent = req.nextUrl.searchParams.get("permanent") === "1";

    const existing = await prisma.document.findFirst({
      where: { id, userId: user.id },
    });
    if (!existing) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }

    if (permanent) {
      await cleanupDocumentMediaAssets(user.id, id).catch(() => {});
      await prisma.$transaction([
        prisma.jobApplication.updateMany({ where: { userId: user.id, resumeId: id }, data: { resumeId: null } }),
        prisma.jobApplication.updateMany({ where: { userId: user.id, coverId: id }, data: { coverId: null } }),
        prisma.interviewSession.updateMany({ where: { userId: user.id, resumeId: id }, data: { resumeId: null } }),
        prisma.document.delete({ where: { id } }),
      ]);
      return NextResponse.json({ ok: true, deletedId: id, permanent: true });
    }

    const now = new Date();
    await prisma.$transaction([
      prisma.jobApplication.updateMany({ where: { userId: user.id, resumeId: id }, data: { resumeId: null } }),
      prisma.jobApplication.updateMany({ where: { userId: user.id, coverId: id }, data: { coverId: null } }),
      prisma.interviewSession.updateMany({ where: { userId: user.id, resumeId: id }, data: { resumeId: null } }),
      prisma.document.update({ where: { id }, data: { deletedAt: now, pinned: false } }),
    ]);

    return NextResponse.json({
      ok: true,
      deletedId: id,
      softDeleted: true,
      deletedAt: now.toISOString(),
      recoverableUntil: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    });
  } catch (err) {
    console.error("[DELETE /api/documents/[id]]", err);
    return NextResponse.json({ error: "Failed to delete document" }, { status: 500 });
  }
}