"use client";
import React, { useMemo, useState } from "react";
import { toast } from "sonner";
import { FAQ } from "@/lib/catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { PageCanvas, PageHeader } from "@/components/shared";
import { Search, LifeBuoy, MessageCircle, BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";

const POSTS = [
  "Kickresume vs LinkedIn: The Full Comparison",
  "How to Get a Job With No Experience in 2026",
  "How Long Does It Take to Hear Back From a Job?",
  "How to Prepare for a Phone Interview",
];

export default function Help() {
  const [q, setQ] = useState("");
  const [selectedCat, setSelectedCat] = useState<string | null>(null);

  const visibleItems = useMemo(() => {
    const source = selectedCat ? FAQ.filter((c) => c.cat === selectedCat) : FAQ;
    return source
      .flatMap((c) => c.items)
      .filter((item) => item.toLowerCase().includes(q.toLowerCase()));
  }, [q, selectedCat]);

  return (
    <PageCanvas>
      <PageHeader
        title="Help Center"
        sub="Guides for resumes, cover letters, jobs, tracker, interviews, and billing."
      />

      {/* Search on Top */}
      <div className="relative mb-6">
        <Search
          strokeWidth={1.5}
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#878C89]"
        />
        <Input
          className="v5-input-muted h-10 pl-10 text-[13.5px]"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search help articles..."
        />
      </div>

      {/* 3 Category Tiles (#F7F8F6) */}
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        {FAQ.slice(0, 3).map((c) => {
          const active = selectedCat === c.cat;
          return (
            <button
              key={c.cat}
              type="button"
              onClick={() => setSelectedCat(active ? null : c.cat)}
              className={cn(
                "cursor-pointer rounded-[14px] bg-[#F7F8F6] p-5 text-left transition-all",
                active
                  ? "ring-[1.5px] ring-[#22704C] bg-[#EDF4EF]/60"
                  : "ring-1 ring-[#EFEFEE] hover:ring-[#D3D6D2]"
              )}
            >
              <BookOpen strokeWidth={1.5} className="h-5 w-5 text-[#22704C]" />
              <div className="mt-3 text-[14px] font-semibold text-[#0E100F]">{c.cat}</div>
              <div className="mt-1 text-[12px] tabular-nums text-[#878C89]">
                {c.count} articles
              </div>
            </button>
          );
        })}
      </div>

      {/* FAQ as Accordion Rows with Lines */}
      <div className="border-t border-[#EFEFEE]">
        {visibleItems.length === 0 ? (
          <div className="py-10 text-center text-[13px] text-[#878C89]">
            No help articles match your search.
          </div>
        ) : (
          <Accordion type="multiple">
            {visibleItems.map((item) => (
              <AccordionItem key={item} value={item} className="border-b border-[#EFEFEE]">
                <AccordionTrigger className="py-4 text-left text-[14px] font-medium text-[#0E100F] hover:no-underline">
                  {item}
                </AccordionTrigger>
                <AccordionContent className="pb-4 text-[13.5px] leading-relaxed text-[#4A4F4C]">
                  Step-by-step guide. Open the related page from the sidebar — every tool includes
                  inline guidance right next to your workspace controls.
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        )}
      </div>

      {/* Bottom Support & Reading Sub-Panels */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-[14px] bg-[#F7F8F6] p-5 ring-1 ring-[#EFEFEE]">
          <MessageCircle strokeWidth={1.5} className="h-5 w-5 text-[#22704C]" />
          <div className="mt-2.5 text-[14px] font-semibold text-[#0E100F]">Still stuck?</div>
          <p className="mt-1 text-[12.5px] text-[#878C89]">
            Chat with us — average reply under 5 minutes.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3.5 h-8"
            onClick={() => toast.success("Support chat opened (demo)")}
          >
            Contact us
          </Button>
        </div>

        <div className="rounded-[14px] bg-[#F7F8F6] p-5 ring-1 ring-[#EFEFEE]">
          <LifeBuoy strokeWidth={1.5} className="h-5 w-5 text-[#22704C]" />
          <div className="mt-2.5 text-[14px] font-semibold text-[#0E100F]">From the blog</div>
          <ul className="mt-2 space-y-1.5">
            {POSTS.map((p) => (
              <li key={p}>
                <button
                  type="button"
                  className="cursor-pointer text-left text-[12.5px] font-medium text-[#22704C] hover:underline"
                  onClick={() => toast.info("Article (demo)")}
                >
                  {p}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </PageCanvas>
  );
}