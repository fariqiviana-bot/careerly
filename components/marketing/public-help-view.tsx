"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { MarketingFooter } from "@/components/marketing/footer";
import { FarnaviTag } from "@/components/ds/primitives";
import { Input } from "@/components/ui/input";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { HELP_FAQ_ITEMS, HELP_GUIDES, type HelpFaqItem } from "@/lib/help-faq";
import { ArrowRight, BookOpen, LifeBuoy, Search } from "lucide-react";
import { cn } from "@/lib/utils";

const CATEGORIES: Array<HelpFaqItem["category"]> = [
  "Resumes & ATS",
  "Billing & Passes",
  "Jobs & Tailoring",
];

export function PublicHelpView() {
  const [query, setQuery] = useState("");
  const [selectedCat, setSelectedCat] = useState<HelpFaqItem["category"] | null>(null);

  const visibleItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return HELP_FAQ_ITEMS.filter((item) => {
      if (selectedCat && item.category !== selectedCat) return false;
      if (!q) return true;
      return (
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [query, selectedCat]);

  return (
    <div className="min-h-screen bg-[#f1efe9] text-[#202124]">
      <MarketingNavbar variant="page" />

      <main className="mx-auto max-w-[980px] px-4 pt-24 pb-20 sm:px-6 sm:pt-28">
        <section className="mx-auto max-w-[720px] text-center">
          <FarnaviTag>Farnavi Help Center &amp; Guides</FarnaviTag>
          <h1 className="fnv-serif mt-4 text-[34px] leading-[1.12] tracking-[-0.02em] text-[#1d2a22] sm:text-[46px]">
            Clear answers on ATS parsing, tailoring, and billing.
          </h1>
          <p className="mx-auto mt-3.5 max-w-[580px] text-[15px] leading-[1.6] text-[#4a5a4f]">
            Everything you need to know about exporting watermark-free PDFs, one-time Job Hunt
            Passes, and keeping every tailored claim interview-defensible.
          </p>
        </section>

        {/* Search Input */}
        <div className="relative mx-auto mt-8 max-w-[640px]">
          <Search
            strokeWidth={1.6}
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5c6b60]"
          />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search help topics (ATS, DOCX, Passes, Fact-Guard...)"
            className="h-11 rounded-full border-[#dad5cb] bg-white pl-11 pr-4 text-[14px] text-[#1d2a22]"
          />
        </div>

        {/* Category Filter Tiles */}
        <div className="mt-6 grid gap-3.5 sm:grid-cols-3">
          {CATEGORIES.map((cat) => {
            const count = HELP_FAQ_ITEMS.filter((i) => i.category === cat).length;
            const active = selectedCat === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCat(active ? null : cat)}
                className={cn(
                  "rounded-[20px] border p-4 text-left transition-colors cursor-pointer",
                  active
                    ? "border-[#2e4636] bg-[#eef3ee]"
                    : "border-[#dad5cb] bg-white hover:border-[#a1aba0]"
                )}
              >
                <BookOpen strokeWidth={1.6} className="h-4 w-4 text-[#2e4636]" />
                <div className="mt-2.5 text-[14px] font-semibold text-[#1d2a22]">{cat}</div>
                <div className="mt-0.5 text-[12px] text-[#5c6b60]">{count} answers</div>
              </button>
            );
          })}
        </div>

        {/* FAQ Accordion */}
        <section
          aria-label="Frequently Asked Questions"
          className="mt-8 rounded-[24px] border border-[#dad5cb] bg-white px-5 py-2 sm:px-7"
        >
          {visibleItems.length === 0 ? (
            <div className="py-10 text-center text-[13.5px] text-[#5c6b60]">
              No help articles match your search.
            </div>
          ) : (
            <Accordion type="multiple" defaultValue={[HELP_FAQ_ITEMS[0].id]}>
              {visibleItems.map((item) => (
                <AccordionItem key={item.id} value={item.id} className="border-b border-[#ece7de] last:border-b-0">
                  <AccordionTrigger className="py-4 text-left text-[15px] font-medium text-[#1d2a22] hover:no-underline hover:text-[#2e4636]">
                    {item.question}
                  </AccordionTrigger>
                  <AccordionContent className="pb-4 text-[14px] leading-[1.6] text-[#4a5a4f]">
                    {item.answer}
                  </AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          )}
        </section>

        {/* Practical Farnavi Career Guides */}
        <section className="mt-8 rounded-[24px] border border-[#dad5cb] bg-white p-5 sm:p-6">
          <div className="flex items-center gap-2 text-[14px] font-semibold text-[#1d2a22]">
            <LifeBuoy className="h-4 w-4 text-[#2e4636]" />
            <span>Quick Guides &amp; Direct Tools</span>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {HELP_GUIDES.map((g) => (
              <Link
                key={g.title}
                href={g.href}
                className="group rounded-[16px] border border-[#dad5cb] bg-[#f7f4ee]/60 p-4 transition-colors hover:border-[#2e4636]"
              >
                <div className="text-[13.5px] font-semibold text-[#1d2a22]">{g.title}</div>
                <p className="mt-1 text-[12.5px] leading-relaxed text-[#5c6b60]">{g.summary}</p>
                <span className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold text-[#2e4636]">
                  <span>Open</span>
                  <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <MarketingFooter variant="compact" />
    </div>
  );
}
