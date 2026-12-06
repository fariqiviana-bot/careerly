import crypto from "crypto";
import { prisma } from "@/lib/server/prisma";

export const PAYMENT_GRACE_PERIOD_MS = 3 * 24 * 60 * 60 * 1000; // 3-day grace period on failed invoice
const SIGNATURE_TOLERANCE_SEC = 300; // 5-minute replay protection
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function computeStripeSignatureHeader(rawBody: string, secret: string, timestampSec?: number): string {
  const t = timestampSec ?? Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  return `t=${t},v1=${sig}`;
}

export function verifyWebhookSignature(params: {
  rawBody: string;
  stripeHeader: string | null;
  genericHeader: string | null;
  secret: string;
}): { ok: boolean; reason?: string } {
  const { rawBody, stripeHeader, genericHeader, secret } = params;
  if (!secret) return { ok: false, reason: "Webhook secret not configured" };

  if (stripeHeader) {
    const parts = stripeHeader.split(",").map((p) => p.trim());
    const tPart = parts.find((p) => p.startsWith("t="));
    const v1Parts = parts.filter((p) => p.startsWith("v1=")).map((p) => p.slice(3));
    if (!tPart || v1Parts.length === 0) {
      return { ok: false, reason: "Malformed signature header" };
    }
    const ts = Number(tPart.slice(2));
    if (!Number.isFinite(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > SIGNATURE_TOLERANCE_SEC) {
      return { ok: false, reason: "Signature timestamp outside tolerance window" };
    }
    const expected = crypto.createHmac("sha256", secret).update(`${ts}.${rawBody}`).digest("hex");
    const expectedBuf = Buffer.from(expected, "hex");
    for (const candidate of v1Parts) {
      if (!/^[0-9a-f]{64}$/i.test(candidate)) continue;
      const candBuf = Buffer.from(candidate, "hex");
      if (candBuf.length === expectedBuf.length && crypto.timingSafeEqual(candBuf, expectedBuf)) {
        return { ok: true };
      }
    }
    return { ok: false, reason: "Signature mismatch" };
  }

  if (genericHeader) {
    const clean = genericHeader.replace(/^sha256=/i, "").trim();
    if (!/^[0-9a-f]{64}$/i.test(clean)) return { ok: false, reason: "Malformed signature" };
    const expected = crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
    const ok = crypto.timingSafeEqual(Buffer.from(clean, "hex"), Buffer.from(expected, "hex"));
    return ok ? { ok: true } : { ok: false, reason: "Signature mismatch" };
  }

  return { ok: false, reason: "Missing webhook signature header" };
}

export interface NormalizedWebhookEvent {
  provider: "stripe" | "paddle" | "lemonsqueezy";
  eventId: string;
  eventType: string;
  userId?: string;
  userEmail?: string;
  customerId?: string;
  subscriptionId?: string;
  subscriptionStatus?: string;
  periodEndIso?: string;
}

export async function processNormalizedBillingEvent(
  ev: NormalizedWebhookEvent
): Promise<{ ok: true; duplicate?: boolean; action: string }> {
  try {
    await prisma.billingWebhookEvent.create({
      data: {
        provider: ev.provider,
        eventId: ev.eventId,
        eventType: ev.eventType,
        status: "processing",
      },
    });
  } catch (err: any) {
    if (err?.code === "P2002") {
      return { ok: true, duplicate: true, action: "ignored-duplicate" };
    }
    throw err;
  }

  try {
    let user = ev.userId ? await prisma.user.findUnique({ where: { id: ev.userId } }) : null;
    if (!user && ev.customerId) {
      user = await prisma.user.findUnique({ where: { billingCustomerId: ev.customerId } });
    }
    if (!user && ev.subscriptionId) {
      user = await prisma.user.findUnique({ where: { billingSubscriptionId: ev.subscriptionId } });
    }
    if (!user && ev.userEmail) {
      user = await prisma.user.findUnique({ where: { email: ev.userEmail.toLowerCase() } });
    }

    if (!user) {
      await prisma.billingWebhookEvent.update({
        where: { eventId: ev.eventId },
        data: { status: "ignored_unknown_user" },
      });
      return { ok: true, action: "unknown-user" };
    }

    const now = Date.now();
    const defaultPeriodEnd = new Date(now + 31 * ONE_DAY_MS);
    const parsedEnd =
      ev.periodEndIso && !Number.isNaN(Date.parse(ev.periodEndIso))
        ? new Date(ev.periodEndIso)
        : defaultPeriodEnd;

    const linkFields: Record<string, any> = {
      billingProvider: ev.provider,
      ...(ev.customerId ? { billingCustomerId: ev.customerId } : {}),
      ...(ev.subscriptionId ? { billingSubscriptionId: ev.subscriptionId } : {}),
    };

    const t = ev.eventType;
    const subStatus = (ev.subscriptionStatus || "").trim().toLowerCase();
    let action = "noop";

    const isGraceEvent =
      t === "invoice.payment_failed" ||
      t === "subscription.past_due" ||
      ((t === "customer.subscription.updated" || t === "subscription.updated") &&
        (subStatus === "past_due" || subStatus === "unpaid" || subStatus === "paused"));

    const isCancelEvent =
      t === "customer.subscription.deleted" ||
      t === "subscription.canceled" ||
      t === "subscription.expired" ||
      ((t === "customer.subscription.updated" || t === "subscription.updated") &&
        (subStatus === "canceled" || subStatus === "cancelled" || subStatus === "incomplete_expired" || subStatus === "expired"));

    const isNewCycleEvent =
      t === "checkout.session.completed" ||
      t === "invoice.paid" ||
      t === "customer.subscription.created" ||
      t === "subscription.activated";

    const isActiveUpdateEvent =
      (t === "customer.subscription.updated" || t === "subscription.updated") &&
      (!subStatus || subStatus === "active" || subStatus === "trialing");

    if (isCancelEvent) {
      await prisma.user.update({
        where: { id: user.id },
        data: {
          ...linkFields,
          plan: "free",
          proUntil: null,
          billingStatus: "canceled",
        },
      });
      action = "downgraded-free";
    } else if (isGraceEvent) {
      const graceEnd = new Date(Math.max(user.proUntil?.getTime() ?? 0, now + PAYMENT_GRACE_PERIOD_MS));
      await prisma.user.update({
        where: { id: user.id },
        data: {
          ...linkFields,
          plan: "pro",
          proUntil: graceEnd,
          billingStatus: subStatus || "past_due",
        },
      });
      action = "grace-period-applied";
    } else if (isNewCycleEvent || isActiveUpdateEvent) {
      const periodAdvanced =
        !user.aiQuotaResetAt || parsedEnd.getTime() > user.aiQuotaResetAt.getTime() + ONE_DAY_MS;
      const shouldResetQuota = isNewCycleEvent || periodAdvanced;
      await prisma.user.update({
        where: { id: user.id },
        data: {
          ...linkFields,
          plan: "pro",
          proUntil: parsedEnd,
          billingStatus: subStatus || "active",
          ...(shouldResetQuota ? { aiWordsUsed: 0, aiQuotaResetAt: parsedEnd } : {}),
        },
      });
      action = shouldResetQuota ? "upgraded-pro" : "synced-pro";
    }

    await prisma.billingWebhookEvent.update({
      where: { eventId: ev.eventId },
      data: { status: `processed:${action}` },
    });

    return { ok: true, action };
  } catch (err) {
    await prisma.billingWebhookEvent.delete({ where: { eventId: ev.eventId } }).catch(() => {});
    throw err;
  }
}
