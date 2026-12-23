export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
}

function escapeHtml(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function sendTransactionalEmail(
  input: SendEmailInput
): Promise<{ delivered: boolean; provider: "resend" | "console" }> {
  const apiKey = (process.env.RESEND_API_KEY || "").trim();
  const from = (process.env.EMAIL_FROM || "Farnavi <no-reply@farnavi.com>").trim();

  if (apiKey) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [input.to],
          subject: input.subject,
          html: input.html,
          text: input.text,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (res.ok) return { delivered: true, provider: "resend" };
      console.warn("[mailer] Resend HTTP error:", res.status);
    } catch (err) {
      console.warn("[mailer] Resend delivery failed:", err instanceof Error ? err.message : "unknown");
    }
  }

  if (process.env.NODE_ENV !== "production") {
    console.info(`[mailer:dev] Email queued subject="${input.subject}"`);
  }
  return { delivered: false, provider: "console" };
}

export function getAppBaseUrl(req?: Request): string {
  const configured = (process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL || "").trim().replace(/\/+$/, "");
  if (configured) return configured;
  if (process.env.NODE_ENV === "production") {
    console.error("[mailer] APP_URL / NEXT_PUBLIC_APP_URL is not configured in production; refusing untrusted Host header.");
    return "https://farnavi.com";
  }
  if (req) {
    const proto = (req.headers.get("x-forwarded-proto") || "http").split(",")[0].trim();
    const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "localhost:3000").split(",")[0].trim();
    return `${proto}://${host}`;
  }
  return "http://localhost:3000";
}

export interface RenewalReminderEmailInput {
  to: string;
  name?: string | null;
  planLabel: string;
  renewalDateIso: string;
  amountFormatted?: string | null;
  manageUrl?: string;
}

export async function sendRenewalReminderEmail(
  params: RenewalReminderEmailInput
): Promise<{ delivered: boolean; provider: "resend" | "console" }> {
  const manageUrl = (params.manageUrl || `${getAppBaseUrl()}/settings`).trim();
  const parsedDate = new Date(params.renewalDateIso);
  const formattedDate = Number.isNaN(parsedDate.getTime())
    ? params.renewalDateIso
    : parsedDate.toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
        timeZone: "UTC",
      });

  const greetingName = params.name?.trim() ? ` ${params.name.trim()}` : "";
  const amountLine = params.amountFormatted ? ` for ${params.amountFormatted}` : "";
  const subject = `Reminder: Your ${params.planLabel} plan renews on ${formattedDate}`;

  const text = [
    `Hi${greetingName},`,
    "",
    `This is a quick heads-up that your ${params.planLabel} subscription on Farnavi is scheduled to renew on ${formattedDate}${amountLine}.`,
    "",
    `If you would like to continue, no action is needed. If you prefer to review or cancel before the charge, you can do so in one click here:`,
    manageUrl,
    "",
    "- The Farnavi Team",
  ].join("\n");

  const safeGreetingName = escapeHtml(greetingName);
  const safePlanLabel = escapeHtml(params.planLabel);
  const safeDate = escapeHtml(formattedDate);
  const safeAmountHtml = params.amountFormatted ? ` for <strong>${escapeHtml(params.amountFormatted)}</strong>` : "";
  const safeManageUrl = escapeHtml(manageUrl);

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; color: #1f2937; line-height: 1.6;">
      <p>Hi${safeGreetingName},</p>
      <p>This is a quick heads-up that your <strong>${safePlanLabel}</strong> subscription on Farnavi is scheduled to renew on <strong>${safeDate}</strong>${safeAmountHtml}.</p>
      <p>If you'd like to keep your Pro access, no action is needed. If you prefer to review your plan or cancel before the charge, you can manage it anytime in your account settings:</p>
      <p style="margin: 24px 0;">
        <a href="${safeManageUrl}" style="display: inline-block; background: #111827; color: #ffffff; text-decoration: none; padding: 10px 18px; border-radius: 8px; font-weight: 600;">Review or Cancel Subscription</a>
      </p>
      <p style="font-size: 13px; color: #6b7280;">Direct link: <a href="${safeManageUrl}" style="color: #374151;">${safeManageUrl}</a></p>
      <p style="margin-top: 24px;">- The Farnavi Team</p>
    </div>
  `.trim();

  return sendTransactionalEmail({
    to: params.to,
    subject,
    html,
    text,
  });
}
