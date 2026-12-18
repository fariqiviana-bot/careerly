import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  TEMPLATE_SEO_ENTRIES,
  getAllTemplateSeoWithCatalog,
  getTemplateSeoWithCatalogBySlug,
} from "@/lib/template-seo";
import { TemplateDetailView } from "@/components/marketing/template-detail-view";
import { getSiteUrl, serializeJsonLd } from "@/lib/seo";
import { PLAN_PRICING } from "@/lib/billing/plan-policy";

export const dynamicParams = false;

export function generateStaticParams() {
  return TEMPLATE_SEO_ENTRIES.map((entry) => ({ slug: entry.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const item = getTemplateSeoWithCatalogBySlug(slug);
  if (!item) {
    return {
      title: "Template Not Found | Farnavi",
    };
  }

  return {
    title: item.seo.seoTitle,
    description: item.seo.seoDescription,
    alternates: {
      canonical: `/templates/${item.seo.slug}`,
    },
    openGraph: {
      title: item.seo.seoTitle,
      description: item.seo.seoDescription,
      url: `/templates/${item.seo.slug}`,
      type: "website",
      images: [
        {
          url: item.primaryPreviewUrl,
          alt: `${item.tpl.name} resume template preview`,
        },
      ],
    },
  };
}

export default async function TemplateSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const item = getTemplateSeoWithCatalogBySlug(slug);
  if (!item) notFound();

  const siteUrl = getSiteUrl();
  const pageUrl = `${siteUrl}/templates/${item.seo.slug}`;
  const related = getAllTemplateSeoWithCatalog()
    .filter((entry) => entry.seo.slug !== item.seo.slug)
    .slice(0, 4);

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: `${siteUrl}/` },
      { "@type": "ListItem", position: 2, name: "Templates", item: `${siteUrl}/templates` },
      { "@type": "ListItem", position: 3, name: item.tpl.name, item: pageUrl },
    ],
  };

  const templateLd = {
    "@context": "https://schema.org",
    "@type": "CreativeWork",
    name: item.seo.headline,
    url: pageUrl,
    image: `${siteUrl}${item.primaryPreviewUrl}`,
    description: item.seo.seoDescription,
    encodingFormat: [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/pdf",
    ],
    offers: {
      "@type": "Offer",
      price: item.tpl.tier === "free" ? "0" : String(PLAN_PRICING.pass30dUsd),
      priceCurrency: "USD",
      availability: "https://schema.org/InStock",
      url: pageUrl,
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(breadcrumbLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(templateLd) }}
      />
      <TemplateDetailView item={item} related={related} />
    </>
  );
}
