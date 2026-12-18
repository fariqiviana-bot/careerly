import type { Metadata } from "next";
import { COMPARE_ENTRIES } from "@/lib/compare-seo";
import { CompareHubView } from "@/components/marketing/compare-hub-view";
import { getSiteUrl, serializeJsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Compare Farnavi vs Zety, Resume.io, Jobscan, Teal, Enhancv, Rezi & FlowCV | Farnavi",
  description:
    "Evidence-based, side-by-side comparison of Farnavi against 7 leading resume builders on pricing transparency, native Word (.docx) parity, watermark-free free PDFs, zero-login ATS X-Ray, and fact-locked AI.",
  alternates: {
    canonical: "/compare",
  },
  openGraph: {
    title: "Compare Farnavi vs 7 Leading Resume Builders (2026) | Farnavi",
    description:
      "Honest, proof-first comparisons of Farnavi against Zety, Resume.io, Jobscan, Teal, Enhancv, Rezi, and FlowCV.",
    url: "/compare",
    type: "website",
  },
};

export default function CompareHubPage() {
  const siteUrl = getSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Farnavi Competitor Comparisons",
    url: `${siteUrl}/compare`,
    description:
      "Evidence-based comparisons of Farnavi against Zety, Resume.io, Jobscan, Teal, Enhancv, Rezi, and FlowCV.",
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: COMPARE_ENTRIES.length,
      itemListElement: COMPARE_ENTRIES.map((entry, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        name: `Farnavi vs ${entry.competitorName}`,
        url: `${siteUrl}/compare/${entry.slug}`,
      })),
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <CompareHubView />
    </>
  );
}
