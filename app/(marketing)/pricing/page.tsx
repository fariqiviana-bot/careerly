import type { Metadata } from "next";
import { PricingView } from "@/components/marketing/pricing-view";

export const metadata: Metadata = {
  title: "Pricing — Farnavi | Free, Monthly Pro & One-Time Job Hunt Passes",
  description:
    "Transparent resume builder pricing: Free ($0), Monthly Pro ($12/mo), 30-Day Job Hunt Pass ($15), and 90-Day Job Hunt Pass ($39 Best Value). One-time Passes never auto-renew.",
};

export default function PricingPage() {
  return <PricingView />;
}