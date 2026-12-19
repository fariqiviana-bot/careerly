import type { Metadata } from "next";
import { TryStudioView } from "@/components/marketing/try-studio-view";
import { getSiteUrl, serializeJsonLd } from "@/lib/seo";
import { FREE_TEMPLATE_COUNT, PLAN_PRICING } from "@/lib/billing/plan-policy";

export const metadata: Metadata = {
  title: "Try Resume Builder Free — No Signup Required | Farnavi",
  description: `Edit a live ATS-safe resume right now with zero signup. Preview across ${FREE_TEMPLATE_COUNT} free ATS templates with realistic sample data, and create a free account ($${PLAN_PRICING.freeUsd}, no credit card) only when you're ready to save or export.`,
  alternates: {
    canonical: "/try",
  },
  openGraph: {
    title: "Try Farnavi Resume Editor Free — Zero Signup | Farnavi",
    description: `Instant interactive resume sandbox with live 1:1 preview across ${FREE_TEMPLATE_COUNT} free ATS templates. Zero signup required to edit.`,
    url: "/try",
    type: "website",
  },
};

export default function TryPage() {
  const siteUrl = getSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Farnavi Try-First Resume Editor Sandbox",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: `${siteUrl}/try`,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    description:
      "Zero-login interactive resume editor sandbox with live 1:1 ATS template preview and upfront export terms.",
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <TryStudioView />
    </>
  );
}
