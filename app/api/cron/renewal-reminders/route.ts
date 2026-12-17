import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { sendRenewalReminderEmail } from "@/lib/server/mailer";
import { logger } from "@/lib/server/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HOURS_48_MS = 48 * 60 * 60 * 1000;
const HOURS_84_MS = 84 * 60 * 60 * 1000;

function verifyCronAuth(req: NextRequest): { ok: true } | { ok: false; status: number; error: string } {
  const expected = (process.env.CRON_SECRET || "").trim();
  if (!expected) {
    return { ok: false, status: 503, error: "CRON_SECRET is not configured" };
  }
  const authHeader = (req.headers.get("authorization") || "").trim();
  const token = authHeader.toLowerCase().startsWith("bearer ") ? authHeader.slice(7).trim() : "";
  if (!token) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  const a = crypto.createHash("sha256").update(token).digest();
  const b = crypto.createHash("sha256").update(expected).digest();
  if (!crypto.timingSafeEqual(a, b)) {
    return { ok: false, status: 401, error: "Unauthorized" };
  }
  return { ok: true };
}

function getPlanLabel(plan: string): string {
  switch (String(plan || "").trim().toLowerCase()) {
    case "yearly_pro":
      return "Yearly Pro";
    case "monthly_pro":
      return "Monthly Pro";
    default:
      return "Pro";
  }
}

async function runRenewalReminders(req: NextRequest): Promise<NextResponse> {
  const auth = verifyCronAuth(req);
  if (!auth.ok) {
    return NextResponse.json(
      { error: auth.error },
      { status: auth.status, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const now = Date.now();
    const windowStart = new Date(now + HOURS_48_MS);
    const windowEnd = new Date(now + HOURS_84_MS);

    const candidates = await prisma.user.findMany({
      where: {
        plan: { in: ["pro", "monthly_pro", "yearly_pro"] },
        billingStatus: { in: ["active", "trialing"] },
        billingSubscriptionId: { not: null },
        proUntil: {
          gte: windowStart,
          lte: windowEnd,
        },
      },
      select: {
        id: true,
        email: true,
        name: true,
        plan: true,
        proUntil: true,
        billingProvider: true,
      },
    });

    let sent = 0;
    let skippedDuplicate = 0;

    for (const user of candidates) {
      if (!user.proUntil || !user.email) continue;
      const cycleDay = user.proUntil.toISOString().slice(0, 10);
      const eventId = `cron:renewal-reminder:${user.id}:${cycleDay}`;

      try {
        await prisma.billingWebhookEvent.create({
          data: {
            provider: user.billingProvider || "cron",
            eventId,
            eventType: "cron.renewal_reminder",
            status: "processing",
          },
        });
      } catch (err: any) {
        if (err?.code === "P2002") {
          skippedDuplicate++;
          continue;
        }
        throw err;
      }

      try {
        const res = await sendRenewalReminderEmail({
          to: user.email,
          name: user.name,
          planLabel: getPlanLabel(user.plan),
          renewalDateIso: user.proUntil.toISOString(),
        });

        await prisma.billingWebhookEvent.update({
          where: { eventId },
          data: {
            status: res.delivered ? "processed:renewal-reminder-sent" : "processed:renewal-reminder-logged",
          },
        });
        sent++;
      } catch (err) {
        await prisma.billingWebhookEvent.delete({ where: { eventId } }).catch(() => {});
        throw err;
      }
    }

    return NextResponse.json(
      { ok: true, scanned: candidates.length, sent, skippedDuplicate },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    logger.error("cron.renewal_reminders.failed", { error: err });
    return NextResponse.json(
      { error: "Renewal reminder job failed" },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

export async function POST(req: NextRequest) {
  return runRenewalReminders(req);
}

export async function GET(req: NextRequest) {
  return runRenewalReminders(req);
}
