import type { Metadata } from "next";
import { TEMPLATE_CATALOG } from "@/lib/template-catalog";
import { PublicTemplatesView } from "@/components/marketing/public-templates-view";
import { getSiteUrl, serializeJsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "ATS-Friendly Resume Templates (Word, PDF & Google Docs) | Farnavi",
  description:
    "Browse 8 recruiter-tested resume templates with matching cover letters in A4 and US Letter. True Word (.docx) and PDF parity, instant live Studio editing, and zero watermarks on free templates.",
  alternates: {
    canonical: "/templates",
  },
  openGraph: {
    title: "ATS-Friendly Resume Templates — Word, PDF & Studio | Farnavi",
    description:
      "8 single-column ATS and two-column executive resume templates with matching cover letters in A4 and US Letter.",
    url: "/templates",
    type: "website",
  },
};

export default function PublicTemplatesPage() {
  const siteUrl = getSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Farnavi ATS Resume Templates",
    url: `${siteUrl}/templates`,
    description:
      "8 recruiter-tested resume templates with matching cover letters in A4 and US Letter across PDF, Word (.docx), and Google Docs.",
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: TEMPLATE_CATALOG.length,
      itemListElement: TEMPLATE_CATALOG.map((tpl, idx) => ({
        "@type": "ListItem",
        position: idx + 1,
        name: tpl.name,
        description: `${tpl.columns === 2 ? "Two-column" : "Single-column ATS"} resume template (${tpl.tier === "free" ? "Free" : "Pro"}) with A4 and US Letter layouts.`,
      })),
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <PublicTemplatesView />
    </>
  );
}
