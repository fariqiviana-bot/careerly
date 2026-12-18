import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { COMPARE_ENTRIES, getCompareBySlug } from "@/lib/compare-seo";
import { CompareDetailView } from "@/components/marketing/compare-detail-view";
import { getSiteUrl, serializeJsonLd } from "@/lib/seo";

export const dynamicParams = false;

export function generateStaticParams() {
  return COMPARE_ENTRIES.map((entry) => ({ slug: entry.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const entry = getCompareBySlug(slug);
  if (!entry) {
    return { title: "Comparison Not Found | Farnavi" };
  }
  return {
    title: entry.seoTitle,
    description: entry.seoDescription,
    alternates: {
      canonical: `/compare/${entry.slug}`,
    },
    openGraph: {
      title: entry.seoTitle,
      description: entry.seoDescription,
      url: `/compare/${entry.slug}`,
      type: "website",
    },
  };
}

export default async function CompareSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const entry = getCompareBySlug(slug);
  if (!entry) notFound();

  const siteUrl = getSiteUrl();
  const pageUrl = `${siteUrl}/compare/${entry.slug}`;
  const siblings = COMPARE_ENTRIES.filter((e) => e.slug !== entry.slug);

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
      { "@type": "ListItem", position: 2, name: "Compare", item: `${siteUrl}/compare` },
      {
        "@type": "ListItem",
        position: 3,
        name: `Farnavi vs ${entry.competitorName}`,
        item: pageUrl,
      },
    ],
  };

  const faqLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    name: `Farnavi vs ${entry.competitorName} Frequently Asked Questions`,
    url: pageUrl,
    mainEntity: entry.faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(faqLd) }}
      />
      <CompareDetailView entry={entry} siblings={siblings} />
    </>
  );
}
