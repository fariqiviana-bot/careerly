import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { requireSessionUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { getAppBaseUrl } from "@/lib/server/mailer";
import { dodoFetch, getDodoConfig, resolveActiveBillingProvider } from "@/lib/server/dodo-payments";
import { logger } from "@/lib/server/logger";

export const runtime = "nodejs";

async function fetchWithTimeout(url: string, init: RequestInit, timeoutMs = 12_000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await requireSessionUser();
    if (!auth.ok) return auth.response;

    const rl = await enforceRateLimit(req, {
      scope: "billing:portal",
      limit: 10,
      windowMs: 60_000,
      keySuffix: auth.user.id,
    });
    if (!rl.ok) return rl.response;

    const useDodo =
      auth.user.billingProvider === "dodo" ||
      (!auth.user.billingProvider && resolveActiveBillingProvider() === "dodo");

    if (useDodo) {
      const { apiKey, baseUrl: dodoBaseUrl } = getDodoConfig();
      if (!apiKey) {
        return NextResponse.json(
          { error: "Billing portal is not configured yet.", code: "BILLING_NOT_CONFIGURED" },
          { status: 503 }
        );
      }
      const customerId = (auth.user.billingCustomerId || "").trim();
      if (!customerId) {
        return NextResponse.json({ error: "No active billing profile found for this account" }, { status: 404 });
      }
      const returnUrl = `${getAppBaseUrl(req)}/pricing`;
      const portalRes = await dodoFetch(
        `${dodoBaseUrl}/customers/${encodeURIComponent(customerId)}/customer-portal/session?return_url=${encodeURIComponent(returnUrl)}`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}` },
        }
      );
      if (!portalRes.ok) {
        logger.error("billing.portal.dodo_upstream_error", {
          status: portalRes.status,
          userId: auth.user.id,
        });
        return NextResponse.json({ error: "Could not open billing portal" }, { status: 502 });
      }
      const portal = await portalRes.json();
      return NextResponse.json({ url: portal.link });
    }

    const stripeKey = (process.env.STRIPE_SECRET_KEY || "").trim();
    if (!stripeKey) {
      return NextResponse.json(
        { error: "Billing portal is not configured yet.", code: "BILLING_NOT_CONFIGURED" },
        { status: 503 }
      );
    }

    let customerId =
      auth.user.billingProvider === "stripe" && auth.user.billingCustomerId
        ? auth.user.billingCustomerId
        : null;

    if (!customerId) {
      const custRes = await fetchWithTimeout(
        `https://api.stripe.com/v1/customers?email=${encodeURIComponent(auth.user.email)}&limit=1`,
        { headers: { Authorization: `Bearer ${stripeKey}` } }
      );
      const custData = custRes.ok ? await custRes.json() : null;
      customerId = custData?.data?.[0]?.id || null;
      if (customerId) {
        await prisma.user
          .update({
            where: { id: auth.user.id },
            data: { billingProvider: "stripe", billingCustomerId: customerId },
          })
          .catch(() => {});
      }
    }

    if (!customerId) {
      return NextResponse.json({ error: "No active billing profile found for this account" }, { status: 404 });
    }

    const portalRes = await fetchWithTimeout("https://api.stripe.com/v1/billing_portal/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        customer: customerId,
        return_url: `${getAppBaseUrl(req)}/pricing`,
      }),
    });
    if (!portalRes.ok) {
      logger.error("billing.portal.upstream_error", { status: portalRes.status, userId: auth.user.id });
      return NextResponse.json({ error: "Could not open billing portal" }, { status: 502 });
    }
    const portal = await portalRes.json();
    return NextResponse.json({ url: portal.url });
  } catch (err) {
    logger.error("billing.portal.failed", { error: err });
    return NextResponse.json({ error: "Billing portal failed" }, { status: 500 });
  }
}
