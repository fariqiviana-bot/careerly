import { PLAN_PRICING } from "@/lib/billing/plan-policy";
import type { Metadata } from "next";
import { PricingView } from "@/components/marketing/pricing-view";

export const metadata: Metadata = {
  title: "Pricing — Farnavi | Free, Monthly Pro & One-Time Job Hunt Passes",
  description:
    `Transparent resume builder pricing: Free (${PLAN_PRICING.freeUsd}), Monthly Pro (${PLAN_PRICING.monthlyProUsd}/mo), ${PLAN_PRICING.pass30dDays}-Day Job Hunt Pass (${PLAN_PRICING.pass30dUsd}), and ${PLAN_PRICING.pass90dDays}-Day Job Hunt Pass (${PLAN_PRICING.pass90dUsd} Best Value). One-time Passes never auto-renew.`,
};

export default function PricingPage() {
  return <PricingView />;
}