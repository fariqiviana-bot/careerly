import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import { requireSessionUser } from "@/lib/server/auth";
import { logger } from "@/lib/server/logger";

export const runtime = "nodejs";
const MAX_ANSWERS_BYTES = 100_000;

const PatchInterviewSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  company: z.string().trim().min(1).max(200).optional(),
  seniority: z.string().max(60).optional(),
  mode: z.string().max(60).optional(),
  answers: z.array(z.any()).max(50, "Maximum 50 interview answers allowed").optional(),
  score: z.number().int().min(0).max(100).optional(),
});

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    const existing = await prisma.interviewSession.findFirst({ where: { id, userId: auth.user.id } });
    if (!existing) {
      return NextResponse.json({ error: "Interview session not found" }, { status: 404 });
    }

    const raw = await req.json().catch(() => null);
    const parsed = PatchInterviewSchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid update payload", issues: parsed.error.flatten() }, { status: 400 });
    }

    const { answers, ...rest } = parsed.data;
    let answersJson: string | undefined;
    if (answers !== undefined) {
      answersJson = JSON.stringify(answers);
      if (Buffer.byteLength(answersJson, "utf8") > MAX_ANSWERS_BYTES) {
        return NextResponse.json({ error: "Interview answers payload exceeds 100 KB limit" }, { status: 400 });
      }
    }

    const updated = await prisma.interviewSession.update({
      where: { id: existing.id },
      data: {
        ...rest,
        ...(answersJson !== undefined ? { answersJson } : {}),
      },
    });
    return NextResponse.json({ item: updated });
  } catch (err) {
    logger.error("interviews.patch.failed", { error: err });
    return NextResponse.json({ error: "Failed to update interview" }, { status: 500 });
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    const existing = await prisma.interviewSession.findFirst({ where: { id, userId: auth.user.id } });
    if (!existing) {
      return NextResponse.json({ error: "Interview session not found" }, { status: 404 });
    }
    await prisma.interviewSession.delete({ where: { id: existing.id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    logger.error("interviews.delete.failed", { error: err });
    return NextResponse.json({ error: "Failed to delete interview" }, { status: 500 });
  }
}
