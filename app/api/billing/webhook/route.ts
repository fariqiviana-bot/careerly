import { NextRequest, NextResponse } from "next/server";
import { processNormalizedBillingEvent, verifyWebhookSignature } from "@/lib/server/billing-webhook";
import { resolveSkuFromDodoProductId } from "@/lib/server/dodo-payments";
import { logger } from "@/lib/server/logger";
import { recordFunnelEvent } from "@/lib/server/telemetry";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const standardWebhookId = req.headers.get("webhook-id");
    const standardWebhookTimestamp = req.headers.get("webhook-timestamp");
    const standardWebhookSignature = req.headers.get("webhook-signature");
    const stripeHeader = req.headers.get("stripe-signature");
    const genericHeader = req.headers.get("x-farnavi-signature") || req.headers.get("x-signature");

    const secret = standardWebhookSignature
      ? (process.env.DODO_PAYMENTS_WEBHOOK_KEY || process.env.BILLING_WEBHOOK_SECRET || "").trim()
      : stripeHeader || genericHeader
      ? (process.env.BILLING_WEBHOOK_SECRET || process.env.STRIPE_WEBHOOK_SECRET || "").trim()
      : (
          process.env.DODO_PAYMENTS_WEBHOOK_KEY ||
          process.env.BILLING_WEBHOOK_SECRET ||
          process.env.STRIPE_WEBHOOK_SECRET ||
          ""
        ).trim();
    if (!secret) {
      return NextResponse.json({ error: "Webhook secret is not configured" }, { status: 503 });
    }

    const rawBody = await req.text();
    if (!rawBody || Buffer.byteLength(rawBody, "utf8") > 512 * 1024) {
      return NextResponse.json({ error: "Invalid webhook payload size" }, { status: 400 });
    }

    const sigCheck = verifyWebhookSignature({
      rawBody,
      stripeHeader,
      genericHeader,
      standardWebhookId,
      standardWebhookTimestamp,
      standardWebhookSignature,
      secret,
    });
    if (!sigCheck.ok) {
      return NextResponse.json({ error: sigCheck.reason || "Invalid webhook signature" }, { status: 401 });
    }

    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: "Invalid JSON webhook payload" }, { status: 400 });
    }

    const eventId = String(standardWebhookId || payload?.id || payload?.event_id || payload?.meta?.event_name || "").trim();
    const eventType = String(payload?.type || payload?.event_type || payload?.meta?.event_name || "").trim();
    if (!eventId || !eventType) {
      return NextResponse.json({ error: "Missing event id or type" }, { status: 400 });
    }

    const obj = payload?.data?.object || payload?.data?.attributes || payload?.data || {};
    const custom = payload?.meta?.custom_data || obj?.custom_data || obj?.metadata || {};

    const userId =
      String(
        obj?.client_reference_id ||
          custom?.userId ||
          obj?.metadata?.userId ||
          payload?.userId ||
          ""
      ).trim() || undefined;

    const userEmail =
      String(
        obj?.customer?.email ||
          obj?.customer_email ||
          obj?.customer_details?.email ||
          obj?.billing_details?.email ||
          obj?.receipt_email ||
          obj?.user_email ||
          custom?.email ||
          payload?.email ||
          ""
      ).trim() || undefined;

    const dodoProductId =
      typeof obj?.product_id === "string"
        ? obj.product_id
        : Array.isArray(obj?.product_cart) && typeof obj.product_cart[0]?.product_id === "string"
        ? obj.product_cart[0].product_id
        : undefined;
    const sku =
      String(
        custom?.sku ||
          obj?.metadata?.sku ||
          obj?.subscription_details?.metadata?.sku ||
          payload?.sku ||
          resolveSkuFromDodoProductId(dodoProductId) ||
          ""
      ).trim() || undefined;

    let eventCreatedAt: string;
    if (typeof payload?.created === "number" && Number.isFinite(payload.created) && payload.created > 0) {
      const ms = payload.created > 1e12 ? payload.created : payload.created * 1000;
      eventCreatedAt = new Date(ms).toISOString();
    } else if (typeof payload?.timestamp === "string" && !Number.isNaN(Date.parse(payload.timestamp))) {
      eventCreatedAt = new Date(payload.timestamp).toISOString();
    } else if (typeof payload?.occurred_at === "string" && !Number.isNaN(Date.parse(payload.occurred_at))) {
      eventCreatedAt = new Date(payload.occurred_at).toISOString();
    } else if (typeof payload?.meta?.created_at === "string" && !Number.isNaN(Date.parse(payload.meta.created_at))) {
      eventCreatedAt = new Date(payload.meta.created_at).toISOString();
    } else {
      eventCreatedAt = new Date().toISOString();
    }

    const rawCust = obj?.customer?.customer_id ?? obj?.customer_id ?? obj?.customer ?? payload?.customerId;
    const customerId =
      typeof rawCust === "string"
        ? rawCust.trim() || undefined
        : typeof rawCust === "number"
        ? String(rawCust)
        : typeof rawCust?.customer_id === "string"
        ? rawCust.customer_id.trim() || undefined
        : typeof rawCust?.id === "string"
        ? rawCust.id.trim() || undefined
        : undefined;

    const rawSub =
      obj?.subscription ??
      obj?.subscription_id ??
      (eventType.includes("subscription") ? obj?.id : undefined) ??
      payload?.subscriptionId;
    const subscriptionId =
      typeof rawSub === "string"
        ? rawSub.trim() || undefined
        : typeof rawSub === "number"
        ? String(rawSub)
        : typeof rawSub?.id === "string"
        ? rawSub.id.trim() || undefined
        : undefined;

    const subscriptionStatus =
      String(obj?.status || payload?.status || "").trim().toLowerCase() || undefined;

    let periodEndIso: string | undefined;
    if (typeof obj?.current_period_end === "number") {
      periodEndIso = new Date(obj.current_period_end * 1000).toISOString();
    } else if (typeof obj?.renews_at === "string") {
      periodEndIso = obj.renews_at;
    } else if (typeof obj?.next_billing_date === "string" && !Number.isNaN(Date.parse(obj.next_billing_date))) {
      periodEndIso = new Date(obj.next_billing_date).toISOString();
    } else if (typeof obj?.expires_at === "string" && !Number.isNaN(Date.parse(obj.expires_at))) {
      periodEndIso = new Date(obj.expires_at).toISOString();
    } else if (typeof obj?.periodEnd === "string") {
      periodEndIso = obj.periodEnd;
    }

    const rawAmountDue = obj?.amount_due ?? obj?.total ?? payload?.amountDueCents;
    const amountDueCents =
      typeof rawAmountDue === "number" && Number.isFinite(rawAmountDue) && rawAmountDue >= 0
        ? Math.floor(rawAmountDue)
        : undefined;

    const rawAmountPaid =
      obj?.amount_paid ?? obj?.amount_total ?? obj?.total_amount ?? obj?.amount ?? payload?.amountPaidCents;
    const amountPaidCents =
      typeof rawAmountPaid === "number" && Number.isFinite(rawAmountPaid) && rawAmountPaid >= 0
        ? Math.floor(rawAmountPaid)
        : undefined;

    const paymentStatus =
      String(
        obj?.payment_status ??
          obj?.paymentStatus ??
          payload?.paymentStatus ??
          (eventType.startsWith("payment.") ? obj?.status : "") ??
          ""
      )
        .trim()
        .toLowerCase() || undefined;

    const rawCurrency = String(obj?.currency ?? payload?.currency ?? "").trim().toLowerCase();
    const currency = rawCurrency || undefined;

    let nextPaymentAtIso: string | undefined;
    if (typeof obj?.next_payment_attempt === "number" && Number.isFinite(obj.next_payment_attempt) && obj.next_payment_attempt > 0) {
      const ms = obj.next_payment_attempt > 1e12 ? obj.next_payment_attempt : obj.next_payment_attempt * 1000;
      nextPaymentAtIso = new Date(ms).toISOString();
    } else if (typeof obj?.period_end === "number" && Number.isFinite(obj.period_end) && obj.period_end > 0) {
      const ms = obj.period_end > 1e12 ? obj.period_end : obj.period_end * 1000;
      nextPaymentAtIso = new Date(ms).toISOString();
    } else if (typeof obj?.renews_at === "string" && !Number.isNaN(Date.parse(obj.renews_at))) {
      nextPaymentAtIso = new Date(obj.renews_at).toISOString();
    } else if (typeof payload?.nextPaymentAtIso === "string" && !Number.isNaN(Date.parse(payload.nextPaymentAtIso))) {
      nextPaymentAtIso = new Date(payload.nextPaymentAtIso).toISOString();
    }

    const provider =
      standardWebhookSignature || payload?.business_id
        ? "dodo"
        : stripeHeader
        ? "stripe"
        : req.headers.get("x-signature")
        ? "lemonsqueezy"
        : "paddle";

    const result = await processNormalizedBillingEvent({
      provider,
      eventId,
      eventType,
      userId,
      userEmail,
      customerId,
      subscriptionId,
      subscriptionStatus,
      periodEndIso,
      sku,
      eventCreatedAt,
      amountDueCents,
      amountPaidCents,
      paymentStatus,
      currency,
      nextPaymentAtIso,
    });

    if (result.ok && !result.duplicate && typeof result.action === "string" && (result.action.startsWith("activated-") || result.action === "upgraded-pro")) {
      const activatedSku = typeof sku === "string" && sku.trim() ? sku.trim() : result.action.replace(/^activated-/, "");
      await recordFunnelEvent({ event: "pass_activated", userId: userId || null, meta: { sku: activatedSku, source: provider } });
    }
    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    logger.error("billing.webhook.failed", { error: err });
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
