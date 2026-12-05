import crypto from "crypto";

export type LogLevel = "info" | "warn" | "error";

const SENSITIVE_KEY_RE =
  /pass(word)?|token|secret|cookie|auth(orization)?|api[_-]?key|email|phone|mobile|address|ssn|credit|card|cvv|content|summary|rawtext|resume|signature|photo|linkedin/i;

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER_RE = /\bBearer\s+[A-Za-z0-9._\-~+/]+=*/gi;
const LONG_HEX_RE = /\b[a-f0-9]{32,}\b/gi;
const PHONE_RE = /(?<!\d)(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,4}\)|\d{2,4})[\s.-]?\d{3,4}[\s.-]?\d{3,4}(?!\d)/g;

export function scrubPiiString(input: string): string {
  return String(input || "")
    .replace(BEARER_RE, "Bearer [REDACTED]")
    .replace(EMAIL_RE, "[REDACTED_EMAIL]")
    .replace(LONG_HEX_RE, "[REDACTED_TOKEN]")
    .replace(PHONE_RE, (m) => (m.replace(/\D/g, "").length >= 7 ? "[REDACTED_PHONE]" : m))
    .slice(0, 1500);
}

export function sanitizeLogMeta(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[MAX_DEPTH]";
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return scrubPiiString(value);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: scrubPiiString(value.message),
      ...(process.env.NODE_ENV !== "production" && value.stack
        ? { stack: scrubPiiString(value.stack) }
        : {}),
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeLogMeta(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        out[k] = "[REDACTED]";
      } else {
        out[k] = sanitizeLogMeta(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export function createRequestId(): string {
  return `req_${crypto.randomBytes(8).toString("hex")}`;
}

async function forwardToSentryIfConfigured(
  eventName: string,
  meta: Record<string, unknown>
): Promise<void> {
  const dsn = (process.env.SENTRY_DSN || "").trim();
  if (!dsn) return;
  try {
    const parsed = new URL(dsn);
    const publicKey = parsed.username;
    const projectId = parsed.pathname.replace(/^\/+/, "");
    if (!publicKey || !projectId) return;

    const envelopeUrl = `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/`;
    const eventId = crypto.randomBytes(16).toString("hex");
    const header = JSON.stringify({
      event_id: eventId,
      dsn,
      sent_at: new Date().toISOString(),
    });
    const itemHeader = JSON.stringify({ type: "event" });
    const payload = JSON.stringify({
      event_id: eventId,
      timestamp: Date.now() / 1000,
      level: "error",
      platform: "node",
      environment: process.env.NODE_ENV || "production",
      message: scrubPiiString(eventName),
      extra: sanitizeLogMeta(meta),
    });

    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    await fetch(envelopeUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-sentry-envelope",
        "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${publicKey}, sentry_client=farnavi-logger/1.0`,
      },
      body: `${header}\n${itemHeader}\n${payload}`,
      signal: ctrl.signal,
    }).catch(() => {});
    clearTimeout(timer);
  } catch {
    // Never let telemetry crash request handling
  }
}

async function forwardAlertWebhookIfConfigured(
  eventName: string,
  meta: Record<string, unknown>
): Promise<void> {
  const hook = (process.env.ALERT_WEBHOOK_URL || "").trim();
  if (!hook) return;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3000);
    await fetch(hook, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        service: "farnavi",
        level: "error",
        event: scrubPiiString(eventName),
        timestamp: new Date().toISOString(),
        meta: sanitizeLogMeta(meta),
      }),
      signal: ctrl.signal,
    }).catch(() => {});
    clearTimeout(timer);
  } catch {}
}

export function logStructured(
  level: LogLevel,
  event: string,
  meta: Record<string, unknown> = {}
): void {
  const cleanMeta = sanitizeLogMeta(meta) as Record<string, unknown>;
  const entry = {
    ts: new Date().toISOString(),
    level,
    service: "farnavi",
    event: scrubPiiString(event),
    ...cleanMeta,
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
    void forwardToSentryIfConfigured(event, cleanMeta);
    void forwardAlertWebhookIfConfigured(event, cleanMeta);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  info: (event: string, meta?: Record<string, unknown>) => logStructured("info", event, meta),
  warn: (event: string, meta?: Record<string, unknown>) => logStructured("warn", event, meta),
  error: (event: string, meta?: Record<string, unknown>) => logStructured("error", event, meta),
};