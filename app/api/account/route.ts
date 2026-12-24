import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import { clearSessionCookie, requireSessionUser, verifyPassword } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { cleanupUserMediaAssets } from "@/lib/server/media";
import { cancelBillingSubscriptionForUser } from "@/lib/server/billing-webhook";
import { logger } from "@/lib/server/logger";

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
      if (!parsed.data.password || !(await verifyPassword(parsed.data.password, auth.user.passwordHash))) {
        return NextResponse.json(
          { error: "Current password is required to permanently delete your account" },
          { status: 403 }
        );
      }
    }

    // Fail-closed: cancel any active recurring subscription BEFORE erasing account records
    const cancelRes = await cancelBillingSubscriptionForUser({
      id: auth.user.id,
      plan: auth.user.plan,
      proUntil: auth.user.proUntil,
      entitlementExpiresAt: auth.user.entitlementExpiresAt,
      billingProvider: auth.user.billingProvider,
      billingSubscriptionId: auth.user.billingSubscriptionId,
      billingStatus: auth.user.billingStatus,
    });
    if (!cancelRes.ok) {
      logger.error("account.delete.subscription_cancel_failed", {
        userId: auth.user.id,
        action: cancelRes.action,
        reason: cancelRes.reason,
      });
      return NextResponse.json(
        {
          error:
            "Could not automatically cancel your active Pro subscription. To prevent future charges, please cancel your subscription in the Billing Portal first or contact support.",
          code: "SUBSCRIPTION_CANCEL_REQUIRED",
        },
        { status: cancelRes.action === "gateway_unconfigured" ? 503 : 502, headers: { "Cache-Control": "no-store" } }
      );
    }

    await cleanupUserMediaAssets(auth.user.id).catch((err) => {
      logger.warn("account.delete.media_cleanup_warning", { userId: auth.user.id, error: err });
    });
    await prisma.funnelEvent.deleteMany({ where: { userId: auth.user.id } });
    await prisma.user.delete({ where: { id: auth.user.id } });

    const res = NextResponse.json(
      { ok: true, deleted: true, subscriptionAction: cancelRes.action },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
    clearSessionCookie(res, req);
    return res;
  } catch (err) {
    logger.error("account.delete.failed", { error: err });
    return NextResponse.json({ error: "Failed to delete account" }, { status: 500 });
  }
}
