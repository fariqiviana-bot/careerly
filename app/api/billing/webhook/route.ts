import { NextRequest, NextResponse } from "next/server";
import { processNormalizedBillingEvent, verifyWebhookSignature } from "@/lib/server/billing-webhook";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  try {
    const secret = (process.env.BILLING_WEBHOOK_SECRET || process.env.STRIPE_WEBHOOK_SECRET || "").trim();
    if (!secret) {
      return NextResponse.json({ error: "Webhook secret is not configured" }, { status: 503 });
    }

    const rawBody = await req.text();
    if (!rawBody || Buffer.byteLength(rawBody, "utf8") > 512 * 1024) {
      return NextResponse.json({ error: "Invalid webhook payload size" }, { status: 400 });
    }

    const sigCheck = verifyWebhookSignature({
      rawBody,
      stripeHeader: req.headers.get("stripe-signature"),
      genericHeader: req.headers.get("x-farnavi-signature"),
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

    const eventId = String(payload?.id || payload?.event_id || "").trim();
    const eventType = String(payload?.type || payload?.event_type || "").trim();
    if (!eventId || !eventType) {
      return NextResponse.json({ error: "Missing event id or type" }, { status: 400 });
    }

    const obj = payload?.data?.object || payload?.data || {};
    const userId = String(obj?.client_reference_id || obj?.metadata?.userId || payload?.userId || "").trim() || undefined;
    const userEmail =
      String(obj?.customer_email || obj?.customer_details?.email || obj?.metadata?.email || payload?.email || "").trim() ||
      undefined;

    let periodEndIso: string | undefined;
    if (typeof obj?.current_period_end === "number") {
      periodEndIso = new Date(obj.current_period_end * 1000).toISOString();
    } else if (typeof obj?.periodEnd === "string") {
      periodEndIso = obj.periodEnd;
    }

    const provider = req.headers.get("stripe-signature") ? "stripe" : "paddle";
    const result = await processNormalizedBillingEvent({
      provider,
      eventId,
      eventType,
      userId,
      userEmail,
      periodEndIso,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (err) {
    console.error("[POST /api/billing/webhook]", err);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
