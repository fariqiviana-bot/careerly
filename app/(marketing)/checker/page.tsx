import type { Metadata } from "next";
import { PublicCheckerView } from "@/components/marketing/public-checker-view";
import { getSiteUrl, serializeJsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Free ATS Resume Checker — Honest Score & Keyword Audit | Farnavi",
  description:
    "Check your resume against any job description with zero blurred paywall traps. See real ATS parse health, subscores, matched vs. missing keywords, and jump straight into Raw-Text X-Ray or Studio.",
  alternates: {
    canonical: "/checker",
  },
  openGraph: {
    title: "Free ATS Resume Checker — Zero Blurred Blockers | Farnavi",
    description:
      "Honest, unblurred ATS resume checker and job-description keyword audit. No login required to run a real scan.",
    url: "/checker",
    type: "website",
  },
};

export default function PublicCheckerPage() {
  const siteUrl = getSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Farnavi Free ATS Resume Checker",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: `${siteUrl}/checker`,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    description:
      "Free unblurred ATS resume checker and job-description keyword audit powered by Farnavi's deterministic ATS parser.",
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <PublicCheckerView />
    </>
  );
}
