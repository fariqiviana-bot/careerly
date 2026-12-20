/**
 * FARNAVI - FIRST-PARTY, ZERO-PII CONVERSION FUNNEL TELEMETRY.
 * Pure TypeScript (zero node:*, Prisma, React, or Next imports).
 */

export const FUNNEL_EVENTS = [
  "xray_run",
  "try_opened",
  "signup_completed",
  "resume_imported",
  "resume_edited",
  "export_completed",
  "pass_checkout_started",
  "pass_activated",
  "billing_complaint",
] as const;

export type FunnelEventName = (typeof FUNNEL_EVENTS)[number];

const FUNNEL_EVENT_SET: ReadonlySet<string> = new Set<string>(FUNNEL_EVENTS);

export const ALLOWED_FUNNEL_META_KEYS = [
  "source",
  "format",
  "sku",
  "seriesId",
  "isFree",
  "fromXray",
  "ttfvSec",
] as const;

export type FunnelMetaKey = (typeof ALLOWED_FUNNEL_META_KEYS)[number];
export type FunnelMetaScalar = string | number | boolean;
export type FunnelMeta = Partial<Record<FunnelMetaKey, FunnelMetaScalar>>;

const ALLOWED_META_KEY_SET: ReadonlySet<string> = new Set<string>(ALLOWED_FUNNEL_META_KEYS);
const MAX_META_STRING_LEN = 64;
const ANON_ID_RE = /^[a-zA-Z0-9_-]{1,64}$/;
const TTFV_WINDOW_MS = 600_000; // 10 minutes

export function isValidFunnelEvent(value: unknown): value is FunnelEventName {
  return typeof value === "string" && FUNNEL_EVENT_SET.has(value);
}

export function sanitizeAnonId(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!ANON_ID_RE.test(trimmed)) return undefined;
  return trimmed;
}

export function sanitizeFunnelMeta(raw: unknown): FunnelMeta {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const clean: FunnelMeta = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!ALLOWED_META_KEY_SET.has(key)) continue;
    if (typeof val === "string") {
      const trimmed = val.trim();
      if (trimmed.length === 0 || trimmed.length > MAX_META_STRING_LEN) continue;
      clean[key as FunnelMetaKey] = trimmed;
    } else if (typeof val === "boolean") {
      clean[key as FunnelMetaKey] = val;
    } else if (typeof val === "number") {
      if (!Number.isFinite(val)) continue;
      clean[key as FunnelMetaKey] = val;
    }
  }
  return clean;
}

export interface FunnelEventRow {
  event: string;
  userId?: string | null;
  anonId?: string | null;
  metaJson?: string | null;
  meta?: Record<string, unknown> | null;
  createdAt: Date | string;
}

export interface Month1KpiSummary {
  stageCounts: Record<FunnelEventName, number>;
  xrayToSignupRate: number;
  ttfvUnder10MinRate: number;
  passActivationRate: number;
  billingComplaintRate: number;
}

function safeRate(numerator: number, denominator: number): number {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) {
    return 0;
  }
  return Number((numerator / denominator).toFixed(4));
}

function parseMeta(row: FunnelEventRow): FunnelMeta {
  if (row.meta && typeof row.meta === "object") {
    return sanitizeFunnelMeta(row.meta);
  }
  if (typeof row.metaJson === "string" && row.metaJson.length > 0 && row.metaJson !== "{}") {
    try {
      return sanitizeFunnelMeta(JSON.parse(row.metaJson));
    } catch {
      return {};
    }
  }
  return {};
}

function toMs(ts: Date | string): number {
  const n = ts instanceof Date ? ts.getTime() : Date.parse(ts);
  return Number.isFinite(n) ? n : 0;
}

export function computeMonth1Kpis(events: readonly FunnelEventRow[]): Month1KpiSummary {
  const stageCounts: Record<FunnelEventName, number> = {
    xray_run: 0,
    try_opened: 0,
    signup_completed: 0,
    resume_imported: 0,
    resume_edited: 0,
    export_completed: 0,
    pass_checkout_started: 0,
    pass_activated: 0,
    billing_complaint: 0,
  };

  const xrayAnonIds = new Set<string>();
  const signupRows: Array<{ userId: string | null; anonId: string | null; fromXray: boolean; ts: number }> = [];
  const exportTimestampsByUser = new Map<string, number[]>();

  for (const row of events) {
    if (!isValidFunnelEvent(row.event)) continue;
    stageCounts[row.event] += 1;

    const ts = toMs(row.createdAt);
    if (row.event === "xray_run" && row.anonId) {
      xrayAnonIds.add(row.anonId);
    } else if (row.event === "signup_completed") {
      const meta = parseMeta(row);
      signupRows.push({
        userId: row.userId || null,
        anonId: row.anonId || null,
        fromXray: meta.fromXray === true,
        ts,
      });
    } else if (row.event === "export_completed" && row.userId) {
      const list = exportTimestampsByUser.get(row.userId);
      if (list) list.push(ts);
      else exportTimestampsByUser.set(row.userId, [ts]);
    }
  }

  let xraySignups = 0;
  const earliestSignupByUser = new Map<string, number>();

  for (const s of signupRows) {
    if (s.fromXray || (s.anonId && xrayAnonIds.has(s.anonId))) {
      xraySignups += 1;
    }
    if (s.userId) {
      const prev = earliestSignupByUser.get(s.userId);
      if (prev === undefined || s.ts < prev) {
        earliestSignupByUser.set(s.userId, s.ts);
      }
    }
  }

  let ttfvUnder10MinCount = 0;
  for (const [userId, signupTs] of earliestSignupByUser.entries()) {
    const exportsForUser = exportTimestampsByUser.get(userId);
    if (!exportsForUser || exportsForUser.length === 0) continue;
    let earliestAfterSignup = Infinity;
    for (const expTs of exportsForUser) {
      if (expTs >= signupTs && expTs < earliestAfterSignup) {
        earliestAfterSignup = expTs;
      }
    }
    if (earliestAfterSignup - signupTs <= TTFV_WINDOW_MS) {
      ttfvUnder10MinCount += 1;
    }
  }

  return {
    stageCounts,
    xrayToSignupRate: safeRate(xraySignups, stageCounts.xray_run),
    ttfvUnder10MinRate: safeRate(ttfvUnder10MinCount, earliestSignupByUser.size),
    passActivationRate: safeRate(stageCounts.pass_activated, stageCounts.pass_checkout_started),
    billingComplaintRate: safeRate(stageCounts.billing_complaint, stageCounts.pass_activated),
  };
}