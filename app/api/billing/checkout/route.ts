import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { getAppBaseUrl } from "@/lib/server/mailer";
import { logger } from "@/lib/server/logger";

export const runtime = "nodejs";

const CheckoutSchema = z.object({
  interval: z.enum(["monthly", "yearly"]).optional().default("yearly"),
});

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
      return NextResponse.json({ error: "Invalid billing interval" }, { status: 400 });
    }

    const stripeKey = (process.env.STRIPE_SECRET_KEY || "").trim();
    const priceId = (
      parsed.data.interval === "yearly"
        ? process.env.STRIPE_PRICE_ID_YEARLY
        : process.env.STRIPE_PRICE_ID_MONTHLY
    )?.trim();

    if (!stripeKey || !priceId) {
      return NextResponse.json(
        {
          error: "Online billing gateway is not configured yet. Start a 7-day free trial or configure your billing gateway.",
          code: "BILLING_NOT_CONFIGURED",
        },
        { status: 503 }
      );
    }

    const baseUrl = getAppBaseUrl(req);
    const params = new URLSearchParams({
      mode: "subscription",
      "line_items[0][price]": priceId,
      "line_items[0][quantity]": "1",
      client_reference_id: auth.user.id,
      "metadata[userId]": auth.user.id,
      "subscription_data[metadata][userId]": auth.user.id,
      success_url: `${baseUrl}/pricing?checkout=success`,
      cancel_url: `${baseUrl}/pricing?checkout=canceled`,
    });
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
      logger.error("billing.checkout.upstream_error", { status: stripeRes.status, userId: auth.user.id });
      return NextResponse.json({ error: "Could not initialize checkout session" }, { status: 502 });
    }

    const session = await stripeRes.json();
    return NextResponse.json({ url: session.url, sessionId: session.id });
  } catch (err) {
    logger.error("billing.checkout.failed", { error: err });
    return NextResponse.json({ error: "Checkout initialization failed" }, { status: 500 });
  }
}
