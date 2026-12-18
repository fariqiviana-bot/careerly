import type { Metadata } from "next";
import { AtsXrayView } from "@/components/marketing/ats-xray-view";
import { getSiteUrl, serializeJsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Free ATS Resume X-Ray — See What Workday & Greenhouse Actually Parse | Farnavi",
  description:
    "No-login ATS resume parser & raw-text X-Ray. Upload PDF, DOCX, or TXT to inspect the exact reading-order text ATS parsers extract, detect scanned PDFs, and see 100% unblurred blockers.",
  alternates: {
    canonical: "/ats-xray",
  },
  openGraph: {
    title: "Free ATS Resume X-Ray — No Login Required | Farnavi",
    description:
      "See the exact raw reading-order text ATS parsers extract from your resume. Zero login, zero blurred blockers, zero fake scores.",
    url: "/ats-xray",
    type: "website",
  },
};

export default function AtsXrayPage() {
  const siteUrl = getSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: "Farnavi Free ATS Resume X-Ray",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: `${siteUrl}/ats-xray`,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    description:
      "Zero-login ATS raw-text parser and scanned-PDF diagnostic tool showing exact reading-order output.",
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <AtsXrayView />
    </>
  );
}
