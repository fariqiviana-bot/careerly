import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import { requireSessionUser } from "@/lib/server/auth";
import { logger } from "@/lib/server/logger";

export const runtime = "nodejs";

const SafeOptionalUrl = z
  .string()
  .trim()
  .max(500)
  .refine((val) => {
    if (!val) return true;
    try {
      const u = new URL(val.includes("://") ? val : `https://${val}`);
      return (u.protocol === "http:" || u.protocol === "https:") && !/^(javascript|data|vbscript):/i.test(val);
    } catch {
      return false;
    }
  }, "URL must use http:// or https://");

const PatchTrackSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  company: z.string().trim().min(1).max(200).optional(),
  url: SafeOptionalUrl.optional(),
  status: z.enum(["recommended", "shortlist", "auto", "saved", "applied", "interviewing", "offer", "rejected", "archived"]).optional(),
  location: z.string().max(160).optional(),
  salary: z.string().max(120).optional(),
  notes: z.string().max(5000).optional(),
  date: z.string().max(60).optional(),
  resumeId: z.string().nullable().optional(),
  coverId: z.string().nullable().optional(),
});

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    const existing = await prisma.jobApplication.findFirst({ where: { id, userId: auth.user.id } });
    if (!existing) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 });
    }

    const raw = await req.json().catch(() => null);
    const parsed = PatchTrackSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid update payload", issues: parsed.error.flatten() }, { status: 400 });
    }

    for (const refId of [parsed.data.resumeId, parsed.data.coverId]) {
      if (refId) {
        const refDoc = await prisma.document.findUnique({ where: { id: refId }, select: { userId: true } });
        if (refDoc && refDoc.userId !== auth.user.id) {
          return NextResponse.json({ error: "Cannot link a document owned by another user" }, { status: 403 });
        }
      }
    }

    const item = await prisma.jobApplication.update({
      where: { id: existing.id },
      data: parsed.data,
    });
    return NextResponse.json({ item });
  } catch (err) {
    logger.error("tracker.patch.failed", { error: err });
    return NextResponse.json({ error: "Failed to update application" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    const existing = await prisma.jobApplication.findFirst({ where: { id, userId: auth.user.id } });
    if (!existing) {
      return NextResponse.json({ error: "Application not found" }, { status: 404 });
    }
    await prisma.jobApplication.delete({ where: { id: existing.id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("tracker.delete.failed", { error: err });
    return NextResponse.json({ error: "Failed to delete application" }, { status: 500 });
  }
}
