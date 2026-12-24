import React from "react";
import Link from "next/link";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { MarketingFooter } from "@/components/marketing/footer";
import { getSiteUrl, serializeJsonLd } from "@/lib/seo";

export function LegalPageShell({
  eyebrow,
  title,
  updatedAt,
  activeSlug,
  children,
}: {
  eyebrow: string;
  title: string;
  updatedAt: string;
  activeSlug: "terms" | "privacy" | "refund";
  children: React.ReactNode;
}) {
  const navItems: Array<{ slug: "terms" | "privacy" | "refund"; href: string; label: string }> = [
    { slug: "terms", href: "/terms", label: "Terms of Service" },
    { slug: "privacy", href: "/privacy", label: "Privacy Policy" },
    { slug: "refund", href: "/refund", label: "Refund Policy" },
  ];

  const siteUrl = getSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: `${title} — Farnavi`,
    url: `${siteUrl}/${activeSlug}`,
    isPartOf: { "@type": "WebSite", name: "Farnavi", url: siteUrl },
  };

  return (
    <div className="min-h-screen">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }} />
      <MarketingNavbar variant="page" />

      <main className="mx-auto max-w-[900px] px-5 pt-12 pb-6 sm:pt-16">
        <div className="mb-8 flex flex-wrap gap-2">
          {navItems.map((item) => (
            <Link
              key={item.slug}
              href={item.href}
              className={
                item.slug === activeSlug
                  ? "rounded-full bg-[var(--fnv-forest)] px-4 py-1.5 text-xs font-semibold text-[#F8F4EC]"
                  : "rounded-full border border-[var(--fnv-hairline)] bg-[var(--fnv-paper)] px-4 py-1.5 text-xs font-medium text-[var(--fnv-ink2)] hover:border-[var(--fnv-sage400)]"
              }
            >
              {item.label}
            </Link>
          ))}
        </div>

        <article className="fnv-glass2 rounded-[26px] p-6 sm:p-10">
          <div className="fnv-mono text-[var(--fnv-sage600)]">{eyebrow}</div>
          <h1 className="mt-3 fnv-serif text-3xl sm:text-5xl font-light leading-[1.08] tracking-[-0.02em]">
            {title}
          </h1>
          <p className="mt-3 text-xs text-[var(--fnv-ink3)]">Last updated: {updatedAt}</p>

          <div className="mt-8 space-y-6 text-[15px] leading-[1.72] text-[var(--fnv-ink2)] [&_h2]:mt-8 [&_h2]:fnv-serif [&_h2]:text-2xl [&_h2]:font-normal [&_h2]:text-[var(--fnv-ink)] [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-5 [&_strong]:font-semibold [&_strong]:text-[var(--fnv-ink)]">
            {children}
          </div>
        </article>
      </main>

      <MarketingFooter variant="compact" />
    </div>
  );
}