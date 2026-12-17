import type { BillingSku } from "@/lib/billing/features";

export type ActiveBillingProvider = "dodo" | "stripe";

export interface DodoConfig {
  apiKey: string;
  baseUrl: string;
  webhookKey: string;
  isTest: boolean;
}

export function resolveActiveBillingProvider(): ActiveBillingProvider {
  const explicit = (process.env.BILLING_PROVIDER || "").trim().toLowerCase();
  if (explicit === "dodo") return "dodo";
  if (explicit === "stripe") return "stripe";
  return (process.env.DODO_PAYMENTS_API_KEY || "").trim() ? "dodo" : "stripe";
}

export function getDodoConfig(): DodoConfig {
  const apiKey = (process.env.DODO_PAYMENTS_API_KEY || "").trim();
  const envRaw = (process.env.DODO_PAYMENTS_ENVIRONMENT || "").trim().toLowerCase();
  const isTest = envRaw === "test" || envRaw === "test_mode" || apiKey.startsWith("dodo_test_");
  const baseUrl = isTest ? "https://test.dodopayments.com" : "https://live.dodopayments.com";
  const webhookKey = (process.env.DODO_PAYMENTS_WEBHOOK_KEY || "").trim();
  return { apiKey, baseUrl, webhookKey, isTest };
}

export function getDodoProductIdForSku(sku: BillingSku): string {
  switch (sku) {
    case "pass_30d":
      return (process.env.DODO_PRODUCT_ID_PASS_30D || "").trim();
    case "pass_90d":
      return (process.env.DODO_PRODUCT_ID_PASS_90D || "").trim();
    case "monthly_pro":
      return (process.env.DODO_PRODUCT_ID_MONTHLY || "").trim();
    case "yearly_pro":
      return (process.env.DODO_PRODUCT_ID_YEARLY || "").trim();
  }
}

export function resolveSkuFromDodoProductId(productId: string | undefined): BillingSku | undefined {
  const needle = (productId || "").trim();
  if (!needle) return undefined;
  const entries: Array<[BillingSku, string]> = [
    ["pass_30d", (process.env.DODO_PRODUCT_ID_PASS_30D || "").trim()],
    ["pass_90d", (process.env.DODO_PRODUCT_ID_PASS_90D || "").trim()],
    ["monthly_pro", (process.env.DODO_PRODUCT_ID_MONTHLY || "").trim()],
    ["yearly_pro", (process.env.DODO_PRODUCT_ID_YEARLY || "").trim()],
  ];
  for (const [sku, configuredId] of entries) {
    if (configuredId && configuredId === needle) return sku;
  }
  return undefined;
}

export async function dodoFetch(url: string, init: RequestInit, timeoutMs = 12_000): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}