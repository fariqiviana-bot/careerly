import type { Metadata } from "next";
import { PLAN_PRICING } from "@/lib/billing/plan-policy";
import { PricingView } from "@/components/marketing/pricing-view";
import { getSiteUrl, serializeJsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Pricing — Farnavi | Free, Monthly Pro & One-Time Job Hunt Passes",
  description: `Transparent resume builder pricing: Free (${PLAN_PRICING.freeUsd}), Monthly Pro (${PLAN_PRICING.monthlyProUsd}/mo), ${PLAN_PRICING.pass30dDays}-Day Job Hunt Pass (${PLAN_PRICING.pass30dUsd}), and ${PLAN_PRICING.pass90dDays}-Day Job Hunt Pass (${PLAN_PRICING.pass90dUsd} Best Value). One-time Passes never auto-renew.`,
  alternates: {
    canonical: "/pricing",
  },
  openGraph: {
    title: "Transparent Resume Builder Pricing — No Auto-Renew Traps | Farnavi",
    description: `Free (${PLAN_PRICING.freeUsd}), Monthly Pro (${PLAN_PRICING.monthlyProUsd}/mo), or one-time Job Hunt Passes (${PLAN_PRICING.pass30dUsd} / ${PLAN_PRICING.pass90dUsd}) that never auto-renew.`,
    url: "/pricing",
    type: "website",
  },
};

export default function PricingPage() {
  const siteUrl = getSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "Farnavi Pricing",
    url: `${siteUrl}/pricing`,
    mainEntity: {
      "@type": "SoftwareApplication",
      name: "Farnavi",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      offers: [
        { "@type": "Offer", name: "Free", price: "0", priceCurrency: "USD" },
        {
          "@type": "Offer",
          name: `${PLAN_PRICING.pass30dDays}-Day Job Hunt Pass`,
          price: String(PLAN_PRICING.pass30dUsd),
          priceCurrency: "USD",
        },
        {
          "@type": "Offer",
          name: `${PLAN_PRICING.pass90dDays}-Day Job Hunt Pass`,
          price: String(PLAN_PRICING.pass90dUsd),
          priceCurrency: "USD",
        },
        {
          "@type": "Offer",
          name: "Monthly Pro",
          price: String(PLAN_PRICING.monthlyProUsd),
          priceCurrency: "USD",
        },
      ],
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <PricingView />
    </>
  );
}
