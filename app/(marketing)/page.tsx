import type { Metadata } from "next";
import { LandingPage } from "@/components/marketing/landing-page";
import { getSiteUrl, serializeJsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Free AI Resume Builder & ATS Checker | FARNAVI",
  description:
    "Write your resume, check it with our ATS resume checker, and tailor it to any job post in one click. Farnavi rewords what you've really done. It never makes anything up.",
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Free AI Resume Builder & ATS Checker | FARNAVI",
    description:
      "Write your resume, inspect the exact raw text ATS parsers extract, and tailor honestly to any job description.",
    url: "/",
    type: "website",
  },
};

export default function HomePage() {
  const siteUrl = getSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Farnavi",
    applicationCategory: "BusinessApplication",
    operatingSystem: "Web",
    url: `${siteUrl}/`,
    description:
      "Honest AI resume builder, zero-login ATS Raw-Text X-Ray, and Interview Defensibility Studio.",
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <LandingPage />
    </>
  );
}
