"use client";

import { useCallback, useEffect, useState } from "react";
import type { FeatureId, PlanId } from "@/lib/billing/features";

export interface CreditBucket {
  used: number;
  limit: number;
  remaining: number;
  resetAt?: string | null;
}

export interface EntitlementsPayload {
  tier: "free" | "pro";
  plan: PlanId;
  sku: string;
  entitlementExpiresAt: string | null;
  proUntil: string | null;
  can: Record<FeatureId, boolean>;
  lockedFeatures: FeatureId[];
  aiWordsQuota: number;
  aiWordsLeft: number;
  trialDaysLeft: number;
  canStartTrial: boolean;
  freeCredits: {
    aiRewrites: CreditBucket;
    semanticAudits: CreditBucket;
    visionImports: CreditBucket;
  };
  policy: {
    pdfWatermarkOnFreeTemplates: boolean;
    requireVerifiedEmailForFreeVision: boolean;
  };
  proQuotas: {
    visionImportsMonthly: CreditBucket;
  };
  limits: {
    maxResumes: number;
    maxCoverLetters: number;
    freeMaxResumes: number;
    freeMaxCoverLetters: number;
    freeMaxDocuments: number;
    freeSeriesIds: string[];
    proSeriesIds: string[];
  };
}

export type PaywallCode = "PAYWALL_FEATURE_LOCKED" | "PAYWALL_LIMIT_REACHED";

export interface PaywallErrorInfo {
  code: PaywallCode;
  feature: string;
  reason: string;
  upgradeUrl: string;
  limit?: number;
  current?: number;
  limitKey?: string;
}

export class PaywallError extends Error {
  public readonly info: PaywallErrorInfo;

  constructor(info: PaywallErrorInfo) {
    super(info.reason);
    this.name = "PaywallError";
    this.info = info;
  }
}

export function extractPaywallError(status: number, body: any): PaywallErrorInfo | null {
  if (status !== 403 || !body || typeof body !== "object") return null;
  const code = body.code;
  if (code !== "PAYWALL_FEATURE_LOCKED" && code !== "PAYWALL_LIMIT_REACHED") return null;
  return {
    code,
    feature: String(body.feature || "pro"),
    reason: String(body.error || "This feature requires a Farnavi Pro plan or Job Hunt Pass."),
    upgradeUrl: String(body.upgradeUrl || "/pricing"),
    limit: typeof body.limit === "number" ? body.limit : undefined,
    current: typeof body.current === "number" ? body.current : undefined,
    limitKey: typeof body.limitKey === "string" ? body.limitKey : undefined,
  };
}

export async function apiGetEntitlements(signal?: AbortSignal): Promise<EntitlementsPayload> {
  const res = await fetch("/api/me/entitlements", {
    method: "GET",
    cache: "no-store",
    credentials: "same-origin",
    signal,
  });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new Error(data?.error || `Failed to load entitlements (${res.status})`);
  }
  return (await res.json()) as EntitlementsPayload;
}

/**
 * Loads `/api/me/entitlements` ONLY when `enabled` is true (i.e. authenticated user),
 * preventing noisy 401 network calls on public marketing / pricing pages.
 */
export function useEntitlements(enabled: boolean) {
  const [data, setData] = useState<EntitlementsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!enabled) {
      setData(null);
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const next = await apiGetEntitlements();
      setData(next);
    } catch (err: any) {
      if (err?.name !== "AbortError") {
        setError(err?.message || "Could not load account entitlements");
      }
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) {
      setData(null);
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    apiGetEntitlements(ctrl.signal)
      .then((res) => {
        if (!ctrl.signal.aborted) setData(res);
      })
      .catch((err: any) => {
        if (!ctrl.signal.aborted && err?.name !== "AbortError") {
          setError(err?.message || "Could not load account entitlements");
        }
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [enabled]);

  return { entitlements: data, loading, error, refresh };
}