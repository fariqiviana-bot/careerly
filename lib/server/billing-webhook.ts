import crypto from "crypto";
import type { BillingSku } from "@/lib/billing/features";
import { withKeyLock } from "@/lib/server/concurrency";
import { sendRenewalReminderEmail } from "@/lib/server/mailer";
import { getDodoConfig } from "@/lib/server/dodo-payments";
import { prisma } from "@/lib/server/prisma";

export const PAYMENT_GRACE_PERIOD_MS = 3 * 24 * 60 * 60 * 1000; // 3-day grace period on failed invoice
const SIGNATURE_TOLERANCE_SEC = 300; // 5-minute replay protection
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

export function normalizeBillingSku(raw: unknown): BillingSku | undefined {
  const v = String(raw || "").trim().toLowerCase();
  switch (v) {
    case "pass_30d":
    case "pass_30":
      return "pass_30d";
    case "pass_90d":
    case "pass_90":
      return "pass_90d";
    case "monthly_pro":
    case "pro_monthly":
    case "monthly":
      return "monthly_pro";
    case "yearly_pro":
    case "pro_yearly":
    case "yearly":
      return "yearly_pro";
    default:
      return undefined;
  }
}

function formatBillingAmount(cents?: number, currency?: string): string | null {
  if (typeof cents !== "number" || !Number.isFinite(cents) || cents <= 0) return null;
  const code = (currency || "usd").trim().toUpperCase() || "USD";
  const amount = (cents / 100).toFixed(2);
  const symbol = code === "USD" ? "$" : code === "EUR" ? "EUR " : code === "GBP" ? "GBP " : `${code} `;
  return code === "USD" ? `${symbol}${amount} ${code}` : `${symbol}${amount}`;
}

function resolvePlanDisplayLabel(planOrSku?: string | null): string {
  switch (String(planOrSku || "").trim().toLowerCase()) {
    case "yearly_pro":
    case "pro_yearly":
      return "Yearly Pro";
    case "monthly_pro":
    case "pro_monthly":
      return "Monthly Pro";
    case "pass_90d":
      return "90-Day Pass";
    case "pass_30d":
      return "30-Day Pass";
    default:
      return "Pro";
  }
}

export function parseEventCreatedAtMs(
  raw: string | number | Date | null | undefined,
  fallbackMs: number
): number {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return raw.getTime();
  }
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) {
    return raw > 1e12 ? Math.floor(raw) : Math.floor(raw * 1000);
  }
  if (typeof raw === "string" && raw.trim()) {
    const trimmed = raw.trim();
    if (/^\d+(\.\d+)?$/.test(trimmed)) {
      const n = Number(trimmed);
      if (Number.isFinite(n) && n > 0) {
        return n > 1e12 ? Math.floor(n) : Math.floor(n * 1000);
      }
    }
    const parsed = Date.parse(trimmed);
    if (!Number.isNaN(parsed)) return parsed;
  }
  return fallbackMs;
}

export function computeStripeSignatureHeader(rawBody: string, secret: string, timestampSec?: number): string {
  const t = timestampSec ?? Math.floor(Date.now() / 1000);
  const sig = crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  return `t=${t},v1=${sig}`;
}

export function verifyWebhookSignature(params: {
  rawBody: string;
  stripeHeader: string | null;
  genericHeader: string | null;
  standardWebhookId?: string | null;
  standardWebhookTimestamp?: string | null;
  standardWebhookSignature?: string | null;
  secret: string;
}): { ok: boolean; reason?: string } {
  const {
    rawBody,
    stripeHeader,
    genericHeader,
    standardWebhookId,
    standardWebhookTimestamp,
    standardWebhookSignature,
    secret,
  } = params;
  if (!secret) return { ok: false, reason: "Webhook secret not configured" };

  if (standardWebhookSignature || standardWebhookId || standardWebhookTimestamp) {
    if (!standardWebhookId || !standardWebhookTimestamp || !standardWebhookSignature) {
      return { ok: false, reason: "Missing Standard Webhooks headers" };
    }
    const ts = Number(standardWebhookTimestamp);
    if (!Number.isFinite(ts) || Math.abs(Math.floor(Date.now() / 1000) - ts) > SIGNATURE_TOLERANCE_SEC) {
      return { ok: false, reason: "Standard Webhooks timestamp outside tolerance window" };
    }
    const keyBytes = secret.startsWith("whsec_")
      ? Buffer.from(secret.slice(6), "base64")
      : Buffer.from(secret, "utf8");
    const expected = crypto
      .createHmac("sha256", keyBytes)
      .update(`${standardWebhookId}.${standardWebhookTimestamp}.${rawBody}`)
      .digest("base64");
    const expectedBuf = Buffer.from(expected, "utf8");
    const tokens = standardWebhookSignature.trim().split(/\s+/);
    for (const token of tokens) {
      if (!token.startsWith("v1,")) continue;
      const candBuf = Buffer.from(token.slice(3), "utf8");
      if (candBuf.length === expectedBuf.length && crypto.timingSafeEqual(candBuf, expectedBuf)) {
        return { ok: true };
      }
    }
    return { ok: false, reason: "Invalid Standard Webhooks signature" };
  }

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
  provider: "stripe" | "paddle" | "lemonsqueezy" | "dodo";
  eventId: string;
  eventType: string;
  userId?: string;
  userEmail?: string;
  customerId?: string;
  subscriptionId?: string;
  subscriptionStatus?: string;
  periodEndIso?: string;
  sku?: string;
  eventCreatedAt?: string | number | Date;
  amountDueCents?: number;
  amountPaidCents?: number;
  paymentStatus?: string;
  currency?: string;
  nextPaymentAtIso?: string;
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
    let resolvedUser = ev.userId ? await prisma.user.findUnique({ where: { id: ev.userId } }) : null;
    if (!resolvedUser && ev.customerId) {
      resolvedUser = await prisma.user.findUnique({ where: { billingCustomerId: ev.customerId } });
    }
    if (!resolvedUser && ev.subscriptionId) {
      resolvedUser = await prisma.user.findUnique({ where: { billingSubscriptionId: ev.subscriptionId } });
    }
    if (!resolvedUser && ev.userEmail) {
      resolvedUser = await prisma.user.findUnique({ where: { email: ev.userEmail.toLowerCase() } });
    }

    if (!resolvedUser) {
      await prisma.billingWebhookEvent.update({
        where: { eventId: ev.eventId },
        data: { status: "ignored_unknown_user" },
      });
      return { ok: true, action: "unknown-user" };
    }

    const targetUserId = resolvedUser.id;
    return await withKeyLock(`billing-webhook:${targetUserId}`, async () => {
      const user = await prisma.user.findUnique({ where: { id: targetUserId } });
      if (!user) {
        await prisma.billingWebhookEvent.update({
          where: { eventId: ev.eventId },
          data: { status: "ignored_unknown_user" },
        });
        return { ok: true, action: "unknown-user" };
      }

      const now = Date.now();
      const eventCreatedAtMs = parseEventCreatedAtMs(ev.eventCreatedAt, now);
      const t = ev.eventType;
      const subStatus = (ev.subscriptionStatus || "").trim().toLowerCase();
      const normalizedSku = normalizeBillingSku(ev.sku);

      const isUpcomingReminderEvent =
        t === "invoice.upcoming" || t === "subscription.renewal_upcoming";

      const isRefundOrDisputeEvent =
        t === "charge.refunded" ||
        t === "charge.dispute.created" ||
        t === "order_refunded" ||
        t === "transaction.refunded" ||
        t === "refund.succeeded" ||
        t === "dispute.opened";

      if (
        !isRefundOrDisputeEvent &&
        !isUpcomingReminderEvent &&
        user.lastBillingEventAt &&
        eventCreatedAtMs < user.lastBillingEventAt.getTime()
      ) {
        await prisma.billingWebhookEvent.update({
          where: { eventId: ev.eventId },
          data: { status: "ignored_stale_out_of_order" },
        });
        return { ok: true, action: "ignored-stale" };
      }

      const nextLastBillingEventAt = new Date(
        Math.max(user.lastBillingEventAt?.getTime() ?? 0, eventCreatedAtMs)
      );

      const linkFields: Record<string, any> = {
        billingProvider: ev.provider,
        ...(ev.customerId ? { billingCustomerId: ev.customerId } : {}),
        ...(ev.subscriptionId ? { billingSubscriptionId: ev.subscriptionId } : {}),
      };

      const isGraceEvent =
        t === "invoice.payment_failed" ||
        t === "subscription.past_due" ||
        t === "subscription.on_hold" ||
        ((t === "customer.subscription.updated" || t === "subscription.updated") &&
          (subStatus === "past_due" || subStatus === "on_hold" || subStatus === "unpaid" || subStatus === "paused"));

      const isCancelEvent =
        t === "customer.subscription.deleted" ||
        t === "subscription.canceled" ||
        t === "subscription.cancelled" ||
        t === "subscription.expired" ||
        t === "subscription.failed" ||
        ((t === "customer.subscription.updated" || t === "subscription.updated") &&
          (subStatus === "canceled" ||
            subStatus === "cancelled" ||
            subStatus === "incomplete_expired" ||
            subStatus === "expired" ||
            subStatus === "failed"));

      const isOneTimePassEvent =
        (t === "checkout.session.completed" || t === "payment.succeeded") &&
        (normalizedSku === "pass_30d" || normalizedSku === "pass_90d");

      const isNewCycleEvent =
        t === "checkout.session.completed" ||
        t === "invoice.paid" ||
        t === "customer.subscription.created" ||
        t === "subscription.activated" ||
        t === "subscription.active" ||
        t === "subscription.renewed";

      const isActiveUpdateEvent =
        (t === "customer.subscription.updated" || t === "subscription.updated" || t === "subscription.plan_changed") &&
        (!subStatus || subStatus === "active" || subStatus === "trialing");

      let action = "noop";

      if (isUpcomingReminderEvent) {
        const renewalDateIso =
          ev.nextPaymentAtIso ||
          ev.periodEndIso ||
          user.proUntil?.toISOString() ||
          new Date(now + 3 * ONE_DAY_MS).toISOString();
        const amountFormatted = formatBillingAmount(ev.amountDueCents, ev.currency);
        const planLabel = resolvePlanDisplayLabel(normalizedSku || user.plan);
        const mail = await sendRenewalReminderEmail({
          to: user.email,
          name: user.name,
          planLabel,
          renewalDateIso,
          amountFormatted,
        });
        action = mail.delivered ? "renewal-reminder-sent" : "renewal-reminder-logged";
      } else if (isRefundOrDisputeEvent) {
        const isStaleUnscopedRefund =
          Boolean(user.billingSubscriptionId) &&
          !ev.subscriptionId &&
          Boolean(user.lastBillingEventAt) &&
          eventCreatedAtMs < user.lastBillingEventAt!.getTime();
        if (
          (user.billingSubscriptionId && ev.subscriptionId && ev.subscriptionId !== user.billingSubscriptionId) ||
          isStaleUnscopedRefund
        ) {
          action = "ignored-mismatched-subscription";
        } else {
          const isDispute = t.includes("dispute");
          await prisma.user.update({
            where: { id: user.id },
            data: {
              ...linkFields,
              plan: "free",
              proUntil: null,
              entitlementExpiresAt: null,
              billingStatus: isDispute ? "disputed" : "refunded",
              lastBillingEventAt: nextLastBillingEventAt,
            },
          });
          action = isDispute ? "revoked-dispute" : "revoked-refund";
        }
      } else if (isCancelEvent) {
        if (user.billingSubscriptionId && (!ev.subscriptionId || ev.subscriptionId !== user.billingSubscriptionId)) {
          action = "ignored-mismatched-subscription";
        } else {
          await prisma.user.update({
            where: { id: user.id },
            data: {
              ...linkFields,
              plan: "free",
              proUntil: null,
              entitlementExpiresAt: null,
              billingStatus: "canceled",
              lastBillingEventAt: nextLastBillingEventAt,
            },
          });
          action = "downgraded-free";
        }
      } else if (isGraceEvent) {
        const currentExpiryMs = Math.max(user.entitlementExpiresAt?.getTime() ?? 0, user.proUntil?.getTime() ?? 0);
        const currentStatus = String(user.billingStatus || "").trim().toLowerCase();
        const isAlreadyInGrace = ["past_due", "on_hold", "unpaid", "paused"].includes(currentStatus);
        const hasActivePaid = user.plan !== "free" && (currentExpiryMs > now || currentStatus === "active");
        if (user.billingSubscriptionId && ev.subscriptionId && ev.subscriptionId !== user.billingSubscriptionId) {
          action = "ignored-mismatched-subscription";
        } else if (!hasActivePaid) {
          await prisma.user.update({
            where: { id: user.id },
            data: {
              billingProvider: ev.provider,
              billingStatus: subStatus || "payment_failed",
              lastBillingEventAt: nextLastBillingEventAt,
            },
          });
          action = "ignored-unpaid-grace";
        } else {
          const graceEnd = isAlreadyInGrace
            ? new Date(currentExpiryMs || now)
            : new Date(Math.max(currentExpiryMs, now + PAYMENT_GRACE_PERIOD_MS));
          const existingSku = normalizeBillingSku(user.plan);
          await prisma.user.update({
            where: { id: user.id },
            data: {
              ...linkFields,
              plan: normalizedSku || existingSku || user.plan,
              proUntil: graceEnd,
              entitlementExpiresAt: graceEnd,
              billingStatus: subStatus || "past_due",
              lastBillingEventAt: nextLastBillingEventAt,
            },
          });
          action = "grace-period-applied";
        }
      } else if (isOneTimePassEvent && (normalizedSku === "pass_30d" || normalizedSku === "pass_90d")) {
        const unpaidStatuses = new Set(["unpaid", "failed", "requires_payment_method", "canceled", "cancelled", "expired", "open", "void", "draft", "pending", "processing"]);
        const allowedCurrencies = new Set(
          (process.env.BILLING_ALLOWED_CURRENCIES || "usd")
            .split(",")
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean)
        );
        const ratioRaw = Number(process.env.BILLING_MIN_AMOUNT_RATIO || "1");
        const ratio = Number.isFinite(ratioRaw) && ratioRaw >= 0 && ratioRaw <= 1 ? ratioRaw : 1;
        const minCents = Math.floor((normalizedSku === "pass_90d" ? 3900 : 1500) * ratio);
        const paidPassStatuses = new Set(Array.of("paid", "succeeded", "complete", "completed", "no_payment_required"));
        const payStatus = (ev.paymentStatus || "").trim().toLowerCase();
        const isZeroAllowed = payStatus === "no_payment_required";
        if (
          (payStatus && unpaidStatuses.has(payStatus)) ||
          (t === "checkout.session.completed" && !paidPassStatuses.has(payStatus))
        ) {
          action = "ignored-unpaid-status";
        } else if (ev.currency && !allowedCurrencies.has(ev.currency.trim().toLowerCase())) {
          action = "ignored-invalid-currency";
        } else if (typeof ev.amountPaidCents !== "number") {
          action = "ignored-missing-amount";
        } else if (ev.amountPaidCents < minCents && !(isZeroAllowed && ev.amountPaidCents === 0)) {
          action = "ignored-invalid-amount";
        } else {
          const days = normalizedSku === "pass_90d" ? 90 : 30;
          const baseMs = Math.max(
            now,
            user.entitlementExpiresAt?.getTime() ?? 0,
            user.proUntil?.getTime() ?? 0
          );
          const passEnd = new Date(baseMs + days * ONE_DAY_MS);
          await prisma.user.update({
            where: { id: user.id },
            data: {
              ...linkFields,
              plan: normalizedSku,
              proUntil: passEnd,
              entitlementExpiresAt: passEnd,
              billingStatus: "paid_pass",
              aiWordsUsed: 0,
              aiQuotaResetAt: passEnd,
              lastBillingEventAt: nextLastBillingEventAt,
            },
          });
          action = `activated-${normalizedSku}`;
        }
      } else if (isNewCycleEvent || isActiveUpdateEvent) {
        const unpaidStatuses = new Set(["unpaid", "failed", "requires_payment_method", "canceled", "cancelled", "expired", "open", "void", "draft", "pending", "processing"]);
        const existingSku = normalizeBillingSku(user.plan);
        const resolvedPlan =
          normalizedSku === "yearly_pro" || normalizedSku === "monthly_pro"
            ? normalizedSku
            : existingSku === "yearly_pro" || existingSku === "monthly_pro"
            ? existingSku
            : "pro";
        const allowedCurrencies = new Set(
          (process.env.BILLING_ALLOWED_CURRENCIES || "usd")
            .split(",")
            .map((s) => s.trim().toLowerCase())
            .filter(Boolean)
        );
        const ratioRaw = Number(process.env.BILLING_MIN_AMOUNT_RATIO || "1");
        const ratio = Number.isFinite(ratioRaw) && ratioRaw >= 0 && ratioRaw <= 1 ? ratioRaw : 1;
        const minCents = Math.floor((resolvedPlan === "yearly_pro" ? 7900 : 1200) * ratio);
        const payStatus = (ev.paymentStatus || "").trim().toLowerCase();
        const isZeroAllowed =
          payStatus === "trialing" ||
          payStatus === "no_payment_required" ||
          subStatus === "trialing";
        const paidSubStatuses = new Set(Array.of("paid", "succeeded", "complete", "completed", "no_payment_required", "trialing"));
        const requiresActiveSubStatus =
          t === "customer.subscription.created" ||
          t === "customer.subscription.updated" ||
          t === "subscription.updated" ||
          t === "subscription.plan_changed";
        const requiresPaymentProof =
          t === "checkout.session.completed" ||
          t === "invoice.paid";
        const isBrandNewSub = t === "checkout.session.completed" || t === "customer.subscription.created" || t === "subscription.activated" || t === "subscription.active";
        if (!isBrandNewSub && user.billingSubscriptionId && ev.subscriptionId && ev.subscriptionId !== user.billingSubscriptionId) {
          action = "ignored-mismatched-subscription";
        } else if (
          (requiresActiveSubStatus && subStatus !== "active" && subStatus !== "trialing") ||
          (subStatus && subStatus !== "active" && subStatus !== "trialing")
        ) {
          action = "ignored-unpaid-status";
        } else if (
          (payStatus && unpaidStatuses.has(payStatus)) ||
          (t === "checkout.session.completed" && !paidSubStatuses.has(payStatus))
        ) {
          action = "ignored-unpaid-status";
        } else if (ev.currency && !allowedCurrencies.has(ev.currency.trim().toLowerCase())) {
          action = "ignored-invalid-currency";
        } else if (requiresPaymentProof && typeof ev.amountPaidCents !== "number") {
          action = "ignored-missing-amount";
        } else if (typeof ev.amountPaidCents === "number" && ev.amountPaidCents < minCents && !(isZeroAllowed && ev.amountPaidCents === 0)) {
          action = "ignored-invalid-amount";
        } else {
          const fallbackDays = resolvedPlan === "yearly_pro" ? 366 : 31;
          const defaultPeriodEnd = new Date(now + fallbackDays * ONE_DAY_MS);
          const parsedEnd =
            ev.periodEndIso && !Number.isNaN(Date.parse(ev.periodEndIso))
              ? new Date(ev.periodEndIso)
              : defaultPeriodEnd;

          const periodAdvanced =
            !user.aiQuotaResetAt || parsedEnd.getTime() > user.aiQuotaResetAt.getTime() + ONE_DAY_MS;
          const shouldResetQuota = isNewCycleEvent || periodAdvanced;

          await prisma.user.update({
            where: { id: user.id },
            data: {
              ...linkFields,
              plan: resolvedPlan,
              proUntil: parsedEnd,
              entitlementExpiresAt: parsedEnd,
              billingStatus: subStatus || "active",
              lastBillingEventAt: nextLastBillingEventAt,
              ...(shouldResetQuota ? { aiWordsUsed: 0, aiQuotaResetAt: parsedEnd } : {}),
            },
          });
          action = shouldResetQuota ? "upgraded-pro" : "synced-pro";
        }
      }

      await prisma.billingWebhookEvent.update({
        where: { eventId: ev.eventId },
        data: { status: `processed:${action}` },
      });

      return { ok: true, action };
    });
  } catch (err) {
    await prisma.billingWebhookEvent.delete({ where: { eventId: ev.eventId } }).catch(() => {});
    throw err;
  }
}

export interface CancelSubscriptionResult {
  ok: boolean;
  action: "none" | "canceled" | "already_canceled" | "failed" | "gateway_unconfigured";
  reason?: string;
}

/**
 * Provider-agnostic subscription cancellation invoked before permanent account deletion.
 * Fails closed when an active paid subscription cannot be canceled so users are never billed after erasure.
 */
export async function cancelBillingSubscriptionForUser(user: {
  id: string;
  plan: string;
  proUntil: Date | null;
  entitlementExpiresAt?: Date | null;
  billingProvider: string | null;
  billingSubscriptionId: string | null;
  billingStatus: string | null;
}): Promise<CancelSubscriptionResult> {
  const subId = (user.billingSubscriptionId || "").trim();
  const status = (user.billingStatus || "").trim().toLowerCase();
  const effectiveExpiry = user.entitlementExpiresAt ?? user.proUntil;
  const hasActivePaidTerm =
    Boolean(subId) &&
    status !== "canceled" &&
    status !== "cancelled" &&
    status !== "expired" &&
    status !== "refunded" &&
    status !== "disputed" &&
    (!effectiveExpiry || effectiveExpiry.getTime() > Date.now());

  if (!hasActivePaidTerm) {
    return { ok: true, action: subId ? "already_canceled" : "none" };
  }

  const provider = (user.billingProvider || "stripe").trim().toLowerCase();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12_000);

  try {
    if (provider === "dodo") {
      const { apiKey, baseUrl } = getDodoConfig();
      if (!apiKey) {
        return {
          ok: false,
          action: "gateway_unconfigured",
          reason: "DODO_PAYMENTS_API_KEY not configured",
        };
      }
      const res = await fetch(`${baseUrl}/subscriptions/${encodeURIComponent(subId)}`, {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ status: "cancelled" }),
        signal: ctrl.signal,
      });
      if (res.ok || res.status === 404) {
        return { ok: true, action: "canceled" };
      }
      return { ok: false, action: "failed", reason: `Dodo Payments cancellation returned HTTP ${res.status}` };
    }

    if (provider === "stripe") {
      const key = (process.env.STRIPE_SECRET_KEY || "").trim();
      if (!key) {
        return {
          ok: false,
          action: "gateway_unconfigured",
          reason: "Active paid subscription must be canceled before account deletion, but Stripe API key is not configured.",
        };
      }
      const res = await fetch(`https://api.stripe.com/v1/subscriptions/${encodeURIComponent(subId)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${key}` },
        signal: ctrl.signal,
      });
      if (res.ok || res.status === 404) {
        return { ok: true, action: "canceled" };
      }
      return { ok: false, action: "failed", reason: `Stripe cancellation returned HTTP ${res.status}` };
    }

    if (provider === "paddle") {
      const key = (process.env.PADDLE_API_KEY || "").trim();
      if (!key) {
        return {
          ok: false,
          action: "gateway_unconfigured",
          reason: "Active Paddle subscription must be canceled before deletion, but PADDLE_API_KEY is not configured.",
        };
      }
      const base = (process.env.PADDLE_API_BASE || "https://api.paddle.com").replace(/\/+$/, "");
      const res = await fetch(`${base}/subscriptions/${encodeURIComponent(subId)}/cancel`, {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ effective_from: "immediately" }),
        signal: ctrl.signal,
      });
      if (res.ok || res.status === 404) return { ok: true, action: "canceled" };
      return { ok: false, action: "failed", reason: `Paddle cancellation returned HTTP ${res.status}` };
    }

    if (provider === "lemonsqueezy") {
      const key = (process.env.LEMONSQUEEZY_API_KEY || "").trim();
      if (!key) {
        return {
          ok: false,
          action: "gateway_unconfigured",
          reason: "Active LemonSqueezy subscription must be canceled before deletion, but LEMONSQUEEZY_API_KEY is not configured.",
        };
      }
      const res = await fetch(`https://api.lemonsqueezy.com/v1/subscriptions/${encodeURIComponent(subId)}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${key}`,
          Accept: "application/vnd.api+json",
        },
        signal: ctrl.signal,
      });
      if (res.ok || res.status === 404) return { ok: true, action: "canceled" };
      return { ok: false, action: "failed", reason: `LemonSqueezy cancellation returned HTTP ${res.status}` };
    }

    return {
      ok: false,
      action: "gateway_unconfigured",
      reason: `Unsupported billing provider "${provider}" for automatic subscription cancellation.`,
    };
  } catch (err: any) {
    return {
      ok: false,
      action: "failed",
      reason: err?.name === "AbortError" ? "Billing cancellation request timed out" : "Billing cancellation failed",
    };
  } finally {
    clearTimeout(timer);
  }
}

export const cancelRemoteSubscription = cancelBillingSubscriptionForUser;
