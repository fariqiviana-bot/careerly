import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "crypto";
import { prisma } from "@/lib/server/prisma";
import { withKeyLock } from "@/lib/server/concurrency";
import { requireSessionUser } from "@/lib/server/auth";
import { buildProRequiredResponse, FREE_MAX_DOCUMENTS, getUserEntitlements, isProSeries, requireEntitlement } from "@/lib/server/entitlements";
import { serializeDocument } from "@/lib/server/workspace";

export const runtime = "nodejs";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;
    const user = auth.user;

    const { id } = await context.params;
    const src = await prisma.document.findFirst({
      where: { id, userId: user.id, deletedAt: null },
    });
    if (!src) {
      return NextResponse.json({ error: "Source document not found" }, { status: 404 });
    }

    if (isProSeries(src.seriesId)) {
      const tplCheck = requireEntitlement(user, "premiumTemplate");
      if (!tplCheck.ok) return tplCheck.response;
    }
    const ent = getUserEntitlements(user);

    type DupOutcome =
      | { ok: true; copy: any }
      | { ok: false; response: NextResponse };

    const dupOutcome: DupOutcome = await withKeyLock(`doc-cap:${user.id}`, async () => {
      return prisma.$transaction(async (tx) => {
        await tx.user.update({
          where: { id: user.id },
          data: { updatedAt: new Date() },
          select: { id: true },
        });

        if (ent.plan === "free") {
          const activeCount = await tx.document.count({ where: { userId: user.id, deletedAt: null } });
          if (activeCount >= FREE_MAX_DOCUMENTS) {
            return {
              ok: false,
              response: buildProRequiredResponse(
                "premiumTemplate",
                `Free plan supports up to ${FREE_MAX_DOCUMENTS} active documents. Upgrade to Pro to duplicate more documents.`,
                { code: "DOCUMENT_LIMIT_REACHED", limit: FREE_MAX_DOCUMENTS, current: activeCount, canStartTrial: !user.trialStartedAt }
              ),
            };
          }
        }

        const copyId = `doc_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
        const copy = await tx.document.create({
          data: {
            id: copyId,
            userId: user.id,
            type: src.type,
            title: `${src.title} (Copy)`,
            seriesId: src.seriesId,
            activeTab: src.activeTab,
            language: src.language,
            accent: src.accent,
            font: src.font,
            score: src.score,
            pinned: false,
            label: src.label,
            schemaVersion: src.schemaVersion,
            targetJobTitle: src.targetJobTitle,
            targetCompany: src.targetCompany,
            targetJd: src.targetJd,
            contentJson: src.contentJson,
            settingsJson: src.settingsJson,
            visibilityJson: src.visibilityJson,
            sectionOrderJson: src.sectionOrderJson,
            customLabelsJson: src.customLabelsJson,
            headerFooterJson: src.headerFooterJson,
          },
        });

        await tx.documentVersion.create({
          data: {
            documentId: copy.id,
            label: `Duplicated from ${src.title}`,
            trigger: "auto",
            seriesId: copy.seriesId,
            schemaVersion: copy.schemaVersion,
            contentJson: copy.contentJson,
            settingsJson: copy.settingsJson,
            visibilityJson: copy.visibilityJson,
            sectionOrderJson: copy.sectionOrderJson,
            customLabelsJson: copy.customLabelsJson,
            headerFooterJson: copy.headerFooterJson,
          },
        });

        return { ok: true, copy };
      });
    });

    if (!dupOutcome.ok) return dupOutcome.response;
    return NextResponse.json({ document: serializeDocument(dupOutcome.copy) }, { status: 201 });
  } catch (err) {
    console.error("[POST /api/documents/[id]/duplicate]", err);
    return NextResponse.json({ error: "Failed to duplicate document" }, { status: 500 });
  }
}
