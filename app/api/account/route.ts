import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import { clearSessionCookie, requireSessionUser, verifyPassword } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { cleanupUserMediaAssets } from "@/lib/server/media";

export const runtime = "nodejs";

const DeleteAccountSchema = z.object({
  confirm: z.literal("DELETE", {
    errorMap: () => ({ message: 'Type "DELETE" to confirm permanent account erasure' }),
  }),
  password: z.string().optional(),
});

export async function DELETE(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const rl = await enforceRateLimit(req, {
      scope: "account:delete",
      limit: 5,
      windowMs: 15 * 60_000,
      keySuffix: auth.user.id,
    });
    if (!rl.ok) return rl.response;

    const body = await req.json().catch(() => null);
    const parsed = DeleteAccountSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid account deletion request" },
        { status: 400 }
      );
    }

    if (auth.user.passwordHash) {
      if (!parsed.data.password || !verifyPassword(parsed.data.password, auth.user.passwordHash)) {
        return NextResponse.json(
          { error: "Current password is required to permanently delete your account" },
          { status: 403 }
        );
      }
    }

    await cleanupUserMediaAssets(auth.user.id).catch(() => {});
    await prisma.user.delete({ where: { id: auth.user.id } });

    const res = NextResponse.json(
      { ok: true, deleted: true },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
    clearSessionCookie(res, req);
    return res;
  } catch (err) {
    console.error("[DELETE /api/account]", err);
    return NextResponse.json({ error: "Failed to delete account" }, { status: 500 });
  }
}
