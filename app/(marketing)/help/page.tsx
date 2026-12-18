import type { Metadata } from "next";
import { HELP_FAQ_ITEMS } from "@/lib/help-faq";
import { PublicHelpView } from "@/components/marketing/public-help-view";
import { getSiteUrl, serializeJsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Help Center & FAQ — Resumes, ATS Parsing & Transparent Billing | Farnavi",
  description:
    "Answers to common questions about Farnavi's ATS-friendly templates, zero-login ATS X-Ray, Fact-Guard tailoring, one-time Job Hunt Passes, and account privacy.",
  alternates: {
    canonical: "/help",
  },
  openGraph: {
    title: "Farnavi Help Center & FAQ",
    description:
      "Guides and answers for ATS templates, Word/PDF exports, honest AI tailoring, and transparent billing.",
    url: "/help",
    type: "website",
  },
};

export default function PublicHelpPage() {
  const siteUrl = getSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    name: "Farnavi Help Center & Frequently Asked Questions",
    url: `${siteUrl}/help`,
    mainEntity: HELP_FAQ_ITEMS.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <PublicHelpView />
    </>
  );
}
