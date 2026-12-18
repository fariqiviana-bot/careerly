import type { Metadata } from "next";
import { PublicToolsView } from "@/components/marketing/public-tools-view";
import { getSiteUrl, serializeJsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Free Career Tools & Salary Offer Benchmark Calculator | Farnavi",
  description:
    "Benchmark your job offer against market compensation ranges, inspect ATS resume parsing with zero login, and prepare grounded interview defense notes.",
  alternates: {
    canonical: "/tools",
  },
  openGraph: {
    title: "Free Career Tools & Salary Offer Calculator | Farnavi",
    description:
      "Evaluate your annual base salary offer against market bands and access Farnavi's free ATS X-Ray and resume checker.",
    url: "/tools",
    type: "website",
  },
};

export default function PublicToolsPage() {
  const siteUrl = getSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Farnavi Salary Insights & Career Tools",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: `${siteUrl}/tools`,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    description:
      "Interactive salary offer benchmark tool and career toolkit for job seekers.",
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <PublicToolsView />
    </>
  );
}
