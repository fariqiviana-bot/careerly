import { prisma } from "@/lib/server/prisma";
import {
  isValidFunnelEvent,
  sanitizeAnonId,
  sanitizeFunnelMeta,
  type FunnelEventName,
} from "@/lib/telemetry/funnel";

export interface RecordFunnelEventInput {
  event: FunnelEventName;
  userId?: string | null;
  anonId?: string | null;
  meta?: Record<string, unknown> | null;
}

const MAX_EDIT_DEDUPE_ENTRIES = 10_000;
const recentEditKeys = new Map<string, string>();

/**
 * In-memory per-process daily deduplication guard for `resume_edited`
 * to prevent DB write amplification from repeated autosaves/tabs.
 */
export function shouldRecordResumeEdit(userId: string | null | undefined, docKey: string): boolean {
  if (!userId) return true;
  const day = new Date().toISOString().slice(0, 10);
  const key = `${userId}:${docKey}`;
  if (recentEditKeys.get(key) === day) {
    return false;
  }
  if (recentEditKeys.size >= MAX_EDIT_DEDUPE_ENTRIES) {
    recentEditKeys.clear();
  }
  recentEditKeys.set(key, day);
  return true;
}

/**
 * Records a first-party, zero-PII funnel event.
 * Never throws so telemetry cannot break or slow down any user-facing route.
 */
export async function recordFunnelEvent(input: RecordFunnelEventInput): Promise<boolean> {
  try {
    if (!isValidFunnelEvent(input.event)) return false;
    const cleanMeta = sanitizeFunnelMeta(input.meta);
    const cleanAnonId = sanitizeAnonId(input.anonId) ?? null;
    const cleanUserId =
      typeof input.userId === "string" && input.userId.trim().length > 0 && input.userId.trim().length <= 128
        ? input.userId.trim()
        : null;

    if (input.event === "resume_edited") {
      const docKey = String(cleanMeta.seriesId || "default");
      if (!shouldRecordResumeEdit(cleanUserId, docKey)) {
        return true;
      }
    }

    await prisma.funnelEvent.create({
      data: {
        event: input.event,
        userId: cleanUserId,
        anonId: cleanAnonId,
        metaJson: JSON.stringify(cleanMeta),
      },
    });
    return true;
  } catch (err) {
    console.warn("[telemetry] Failed to record funnel event:", err instanceof Error ? err.message : String(err));
    return false;
  }
}