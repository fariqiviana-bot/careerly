import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import type { BillingSku } from "@/lib/billing/features";
import { requireSessionUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { getAppBaseUrl } from "@/lib/server/mailer";
import { dodoFetch, getDodoConfig, getDodoProductIdForSku, resolveActiveBillingProvider } from "@/lib/server/dodo-payments";
import { logger } from "@/lib/server/logger";
import { recordFunnelEvent } from "@/lib/server/telemetry";

export const runtime = "nodejs";

const CheckoutSchema = z.object({
  sku: z
    .enum([
      "pass_30d",
      "pass_90d",
      "pass_30",
      "pass_90",
      "monthly_pro",
      "pro_monthly",
      "yearly_pro",
      "pro_yearly",
    ])
    .optional(),
  interval: z.enum(["monthly", "yearly"]).optional(),
});

function resolveCanonicalSku(input: z.infer<typeof CheckoutSchema>): BillingSku {
  switch (input.sku) {
    case "pass_30d":
    case "pass_30":
      return "pass_30d";
    case "pass_90d":
    case "pass_90":
      return "pass_90d";
    case "monthly_pro":
    case "pro_monthly":
      return "monthly_pro";
    case "yearly_pro":
    case "pro_yearly":
      return "yearly_pro";
    default:
      return input.interval === "monthly" ? "monthly_pro" : "yearly_pro";
  }
}

function getStripeConfigForSku(sku: BillingSku): {
  mode: "payment" | "subscription";
  priceId: string;
} {
  switch (sku) {
    case "pass_30d":
      return { mode: "payment", priceId: (process.env.STRIPE_PRICE_ID_PASS_30D || "").trim() };
    case "pass_90d":
      return { mode: "payment", priceId: (process.env.STRIPE_PRICE_ID_PASS_90D || "").trim() };
    case "monthly_pro":
      return { mode: "subscription", priceId: (process.env.STRIPE_PRICE_ID_MONTHLY || "").trim() };
    case "yearly_pro":
      return { mode: "subscription", priceId: (process.env.STRIPE_PRICE_ID_YEARLY || "").trim() };
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const rl = await enforceRateLimit(req, {
      scope: "billing:checkout",
      limit: 10,
      windowMs: 60_000,
      keySuffix: auth.user.id,
    });
    if (!rl.ok) return rl.response;

    const body = await req.json().catch(() => ({}));
    const parsed = CheckoutSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid billing plan or interval" }, { status: 400 });
    }

    const canonicalSku = resolveCanonicalSku(parsed.data);

    const existingSubStatus = (auth.user.billingStatus || "").trim().toLowerCase();
    const hasBlockingSubscription =
      (existingSubStatus === "active" || existingSubStatus === "past_due" || existingSubStatus === "on_hold") &&
      Boolean(auth.user.billingSubscriptionId);

    if (hasBlockingSubscription && (canonicalSku === "monthly_pro" || canonicalSku === "yearly_pro")) {
      const isRecoveryState = existingSubStatus === "past_due" || existingSubStatus === "on_hold";
      return NextResponse.json(
        {
          error: isRecoveryState
            ? "Your existing subscription needs a payment method update. Open the billing portal to resolve it instead of starting a duplicate subscription."
            : "You already have an active subscription. Open the billing portal to manage or change your plan.",
          code: "ALREADY_SUBSCRIBED",
        },
        { status: 409 }
      );
    }

    if (resolveActiveBillingProvider() === "dodo") {
      const { apiKey, baseUrl: dodoBaseUrl } = getDodoConfig();
      const productId = getDodoProductIdForSku(canonicalSku);
      if (!apiKey || !productId) {
        return NextResponse.json(
          {
            error: "Dodo Payments checkout is not configured for this plan yet.",
            code: "BILLING_NOT_CONFIGURED",
            sku: canonicalSku,
          },
          { status: 503 }
        );
      }

      const appBaseUrl = getAppBaseUrl(req);
      const dodoRes = await dodoFetch(`${dodoBaseUrl}/checkouts`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          product_cart: [{ product_id: productId, quantity: 1 }],
          customer: { email: auth.user.email, name: auth.user.name || auth.user.email },
          return_url: `${appBaseUrl}/pricing?checkout=success&sku=${encodeURIComponent(canonicalSku)}`,
          cancel_url: `${appBaseUrl}/pricing?checkout=canceled`,
          metadata: { userId: auth.user.id, sku: canonicalSku },
        }),
      });

      if (!dodoRes.ok) {
        logger.error("billing.checkout.dodo_upstream_error", {
          status: dodoRes.status,
          userId: auth.user.id,
          sku: canonicalSku,
        });
        return NextResponse.json({ error: "Could not initialize checkout session" }, { status: 502 });
      }

      const data = await dodoRes.json();
      await recordFunnelEvent({ event: "pass_checkout_started", userId: auth.user.id, meta: { sku: canonicalSku, source: "dodo" } });
      return NextResponse.json({
        url: data.checkout_url,
        sessionId: data.session_id,
        sku: canonicalSku,
        provider: "dodo",
      });
    }

    const { mode, priceId } = getStripeConfigForSku(canonicalSku);
    const stripeKey = (process.env.STRIPE_SECRET_KEY || "").trim();

    if (!stripeKey || !priceId) {
      return NextResponse.json(
        {
          error: "Online billing gateway is not configured yet. Start a 7-day free trial or configure your billing gateway.",
          code: "BILLING_NOT_CONFIGURED",
          sku: canonicalSku,
        },
        { status: 503 }
      );
    }

    const baseUrl = getAppBaseUrl(req);
    const params = new URLSearchParams({
      mode,
      "line_items[0][price]": priceId,
      "line_items[0][quantity]": "1",
      client_reference_id: auth.user.id,
      "metadata[userId]": auth.user.id,
      "metadata[sku]": canonicalSku,
      success_url: `${baseUrl}/pricing?checkout=success&sku=${encodeURIComponent(canonicalSku)}`,
      cancel_url: `${baseUrl}/pricing?checkout=canceled`,
    });

    if (mode === "payment") {
      params.set("payment_intent_data[metadata][userId]", auth.user.id);
      params.set("payment_intent_data[metadata][sku]", canonicalSku);
    } else {
      params.set("subscription_data[metadata][userId]", auth.user.id);
      params.set("subscription_data[metadata][sku]", canonicalSku);
    }

    if (auth.user.billingCustomerId && auth.user.billingProvider === "stripe") {
      params.set("customer", auth.user.billingCustomerId);
    } else {
      params.set("customer_email", auth.user.email);
    }

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 12_000);
    let stripeRes: Response;
    try {
      stripeRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${stripeKey}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: params,
        signal: ctrl.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (!stripeRes.ok) {
      logger.error("billing.checkout.upstream_error", {
        status: stripeRes.status,
        userId: auth.user.id,
        sku: canonicalSku,
      });
      return NextResponse.json({ error: "Could not initialize checkout session" }, { status: 502 });
    }

    const session = await stripeRes.json();
    await recordFunnelEvent({ event: "pass_checkout_started", userId: auth.user.id, meta: { sku: canonicalSku, source: "stripe" } });
    return NextResponse.json({
      url: session.url,
      sessionId: session.id,
      sku: canonicalSku,
      mode,
    });
  } catch (err) {
    logger.error("billing.checkout.failed", { error: err });
    return NextResponse.json({ error: "Checkout initialization failed" }, { status: 500 });
  }
}
