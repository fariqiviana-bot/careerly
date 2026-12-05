import { NextRequest, NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/server/auth";
import { enforceRateLimit } from "@/lib/server/rate-limit";
import { getAppBaseUrl } from "@/lib/server/mailer";

export const runtime = "nodejs";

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

    const stripeKey = (process.env.STRIPE_SECRET_KEY || "").trim();
    if (!stripeKey) {
      return NextResponse.json(
        { error: "Billing portal is not configured yet.", code: "BILLING_NOT_CONFIGURED" },
        { status: 503 }
      );
    }

    // Look up Stripe customer by email
    const custRes = await fetch(
      `https://api.stripe.com/v1/customers?email=${encodeURIComponent(auth.user.email)}&limit=1`,
      { headers: { Authorization: `Bearer ${stripeKey}` } }
    );
    const custData = custRes.ok ? await custRes.json() : null;
    const customerId = custData?.data?.[0]?.id;
    if (!customerId) {
      return NextResponse.json({ error: "No active billing profile found for this account" }, { status: 404 });
    }

    const portalRes = await fetch("https://api.stripe.com/v1/billing_portal/sessions", {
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
      return NextResponse.json({ error: "Could not open billing portal" }, { status: 502 });
    }
    const portal = await portalRes.json();
    return NextResponse.json({ url: portal.url });
  } catch (err) {
    console.error("[POST /api/billing/portal]", err);
    return NextResponse.json({ error: "Billing portal failed" }, { status: 500 });
  }
}
