export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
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
  if (req) {
    const proto = (req.headers.get("x-forwarded-proto") || "http").split(",")[0].trim();
    const host = (req.headers.get("x-forwarded-host") || req.headers.get("host") || "localhost:3000").split(",")[0].trim();
    return `${proto}://${host}`;
  }
  return "http://localhost:3000";
}
