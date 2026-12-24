"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Crown,
  Download,
  ExternalLink,
  FileText,
  Info,
  ScanSearch,
  Sparkles,
} from "lucide-react";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { MarketingFooter } from "@/components/marketing/footer";
import { FarnaviTag } from "@/components/ds/primitives";
import { fileOf, gdocOf, previewOf } from "@/lib/template-catalog";
import type { TemplateSeoWithCatalog } from "@/lib/template-seo";
import {
  FREE_TEMPLATE_COUNT,
  PLAN_PRICING,
  TOTAL_TEMPLATE_COUNT,
} from "@/lib/billing/plan-policy";
import { useStore, templateContentForSeries } from "@/lib/store";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

interface TemplateDetailViewProps {
  item: TemplateSeoWithCatalog;
  related: TemplateSeoWithCatalog[];
}

export function TemplateDetailView({ item, related }: TemplateDetailViewProps) {
  const { seo, tpl } = item;
  const router = useRouter();
  const { authenticated, createDocOnServer } = useStore();

  const [docKind, setDocKind] = useState<"resume" | "cover" | "references">("resume");
  const [size, setSize] = useState<"a4" | "letter">("a4");
  const [pages, setPages] = useState<number>(tpl.pages[0] || 1);
  const consumedOpenRef = useRef(false);

  useEffect(() => {
    if (!authenticated || consumedOpenRef.current || typeof window === "undefined") return;
    const openParam = new URLSearchParams(window.location.search).get("open");
    if (openParam !== "1") return;
    consumedOpenRef.current = true;
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete("open");
    window.history.replaceState({}, "", cleanUrl.pathname + cleanUrl.search);
    void handleOpenInStudio();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticated]);

  const activePreview = previewOf(tpl.id, docKind, pages, size);
  const activeDocx = fileOf(tpl.id, docKind, size, "docx", pages);
  const altSize = size === "a4" ? "letter" : "a4";
  const altDocx = fileOf(tpl.id, docKind, altSize, "docx", pages);
  const activePdf = fileOf(tpl.id, docKind, size, "pdf", pages);
  const activeGdoc = gdocOf(tpl.id, docKind, size, pages);

  const handleOpenInStudio = async () => {
    if (!authenticated) {
      router.push(`/login?mode=register&next=${encodeURIComponent(`/templates/${seo.slug}?open=1`)}`);
      return;
    }
    const sample = templateContentForSeries(tpl.id);
    const res = await createDocOnServer("resume", `${tpl.name} Resume`, {
      template: tpl.id,
      series: tpl.id,
      content: sample,
    });
    if (!res.ok) {
      toast.error(res.error || "Could not create resume right now.");
      return;
    }
    router.push(`/editor/${res.doc.id}`);
  };

  return (
    <div className="min-h-screen bg-[#f1efe9] text-[#202124]">
      <MarketingNavbar variant="page" />

      <main className="mx-auto max-w-[1160px] px-4 pt-24 pb-20 sm:px-6 sm:pt-28">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-[12.5px] text-[#5c6b60]">
          <Link href="/templates" className="inline-flex items-center gap-1 font-medium text-[#2e4636] hover:underline">
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>All Templates</span>
          </Link>
          <span>/</span>
          <span className="font-medium text-[#1d2a22]">{tpl.name}</span>
        </nav>

        {/* Main 2-Column Showcase */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          {/* Left: High-Res Preview & Switcher */}
          <section className="rounded-[24px] border border-[#dad5cb] bg-white p-4 sm:p-6 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#ece7de]">
              <div className="inline-flex flex-wrap rounded-full border border-[#dad5cb] bg-[#f7f4ee] p-1">
                {(["resume", "cover", "references"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setDocKind(k)}
                    className={cn(
                      "rounded-full px-3 py-1.5 text-[12px] font-medium capitalize transition-colors cursor-pointer",
                      docKind === k
                        ? "bg-[#2e4636] text-[#f7f4ee]"
                        : "text-[#4a5a4f] hover:text-[#1d2a22]"
                    )}
                  >
                    {k === "cover" ? "Cover Letter" : k}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-full border border-[#dad5cb] bg-[#f7f4ee] p-1">
                  {(["a4", "letter"] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setSize(sz)}
                      className={cn(
                        "rounded-full px-3 py-1 text-[11.5px] font-medium transition-colors cursor-pointer",
                        size === sz
                          ? "bg-[#2e4636] text-[#f7f4ee]"
                          : "text-[#4a5a4f] hover:text-[#1d2a22]"
                      )}
                    >
                      {sz === "a4" ? "A4" : "US Letter"}
                    </button>
                  ))}
                </div>

                {docKind === "resume" && tpl.pages.length > 1 && (
                  <div className="inline-flex rounded-full border border-[#dad5cb] bg-[#f7f4ee] p-1">
                    {tpl.pages.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPages(p)}
                        className={cn(
                          "rounded-full px-2.5 py-1 text-[11.5px] font-medium transition-colors cursor-pointer",
                          pages === p
                            ? "bg-[#2e4636] text-[#f7f4ee]"
                            : "text-[#4a5a4f] hover:text-[#1d2a22]"
                        )}
                      >
                        {p}p
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-center rounded-[18px] border border-[#ece7de] bg-[#f7f4ee] p-4 sm:p-6">
              <div className="w-full max-w-[480px] overflow-hidden rounded-[4px] bg-white shadow-[0_14px_30px_-14px_rgba(29,42,34,0.28)]">
                <img
                  src={activePreview}
                  alt={`${tpl.name} ${docKind} ${size.toUpperCase()} preview`}
                  className="block h-auto w-full"
                />
              </div>
            </div>
          </section>

          {/* Right: Specs, No-Login .docx Downloads & Studio CTA */}
          <aside className="space-y-5 lg:col-span-5">
            <div className="rounded-[24px] border border-[#dad5cb] bg-white p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <FarnaviTag>
                  {tpl.columns === 1 ? "Single-Column ATS" : "Two-Column Editorial"}
                </FarnaviTag>
                {tpl.tier === "free" ? (
                  <span className="inline-flex items-center rounded-full border border-[#c3cfc4] bg-[#eef3ee] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#2e4636]">
                    Free in Studio
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#dad5cb] bg-[#f7f4ee] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#1d2a22]">
                    <Crown className="h-3 w-3 text-[#4a5a4f]" />
                    <span>Pro / Pass Template</span>
                  </span>
                )}
              </div>

              <h1 className="fnv-serif mt-3 text-[32px] leading-[1.12] tracking-[-0.02em] text-[#1d2a22] sm:text-[38px]">
                {seo.headline}
              </h1>
              <p className="mt-3 text-[14.5px] leading-[1.6] text-[#4a5a4f]">
                {seo.subtitle}
              </p>

              {/* Primary CTA: Open in Studio */}
              <div className="mt-5 space-y-2.5">
                <button
                  type="button"
                  data-testid="template-open-studio-btn"
                  onClick={handleOpenInStudio}
                  className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#2e4636] px-5 text-[14px] font-medium text-[#f7f4ee] transition-colors hover:bg-[#23362a] cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" />
                  <span>Open {tpl.name} in Studio</span>
                </button>

                {/* Free No-Login .docx & .pdf Sample Downloads */}
                <div className="rounded-[18px] border border-[#c3cfc4] bg-[#f7f4ee]/70 p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[#1d2a22]">
                      Free Sample Download (No Login Required)
                    </span>
                    <span className="rounded-full bg-[#eef3ee] px-2 py-0.5 text-[10.5px] font-semibold text-[#2e4636]">
                      Validated .docx
                    </span>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {activeDocx && (
                      <a
                        href={activeDocx.url}
                        download
                        data-testid="template-docx-download-link"
                        className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[#2e4636] bg-white px-3.5 text-[12.5px] font-semibold text-[#2e4636] transition-colors hover:bg-[#eef3ee]"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" />
                        <span>Word .docx ({size === "a4" ? "A4" : "Letter"})</span>
                      </a>
                    )}
                    {altDocx && (
                      <a
                        href={altDocx.url}
                        download
                        className="inline-flex h-10 items-center justify-center gap-1.5 rounded-full border border-[#dad5cb] bg-white px-3.5 text-[12.5px] font-medium text-[#1d2a22] transition-colors hover:bg-[#ece7de]"
                      >
                        <Download className="h-3.5 w-3.5 shrink-0" />
                        <span>Word .docx ({altSize === "a4" ? "A4" : "Letter"})</span>
                      </a>
                    )}
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {activePdf && (
                      <a
                        href={activePdf.url}
                        download
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-[#dad5cb] bg-white px-3 text-[12px] font-medium text-[#1d2a22] transition-colors hover:bg-[#ece7de]"
                      >
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span>Sample PDF ({size === "a4" ? "A4" : "Letter"})</span>
                      </a>
                    )}
                    {activeGdoc && (
                      <a
                        href={activeGdoc.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full border border-[#c3cfc4] bg-[#eef3ee] px-3 text-[12px] font-medium text-[#2e4636] transition-colors hover:bg-[#e1ece2]"
                      >
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        <span>Google Docs</span>
                      </a>
                    )}
                  </div>

                  <p className="text-[11.5px] leading-relaxed text-[#5c6b60]">
                    {tpl.tier === "free"
                      ? `Free in Studio ($${PLAN_PRICING.freeUsd}): customize and download watermark-free PDFs on all ${FREE_TEMPLATE_COUNT} free templates with no credit card.`
                      : `The static sample file is free to inspect. Live Studio export across all ${TOTAL_TEMPLATE_COUNT} templates is unlocked with Monthly Pro ($${PLAN_PRICING.monthlyProUsd}/mo) or a one-time ${PLAN_PRICING.pass30dDays}-Day Pass ($${PLAN_PRICING.pass30dUsd}, never auto-renews).`}
                  </p>
                </div>
              </div>
            </div>

            {/* Honest ATS & Typography Spec Card */}
            <div className="rounded-[24px] border border-[#dad5cb] bg-white p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-[14px] font-semibold text-[#1d2a22]">
                  Honest ATS &amp; Typography Specs
                </h2>
                <span
                  className={cn(
                    "rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold",
                    tpl.ats
                      ? "border-[#c3cfc4] bg-[#eef3ee] text-[#2e4636]"
                      : "border-[#d8c49b] bg-[#fbf5e6] text-[#7a5414]"
                  )}
                >
                  ATS Score: {tpl.atsScore}/100
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-[12.5px]">
                <div className="rounded-[14px] border border-[#ece7de] bg-[#f7f4ee]/70 p-3">
                  <div className="text-[11px] text-[#5c6b60]">Layout</div>
                  <div className="mt-0.5 font-semibold text-[#1d2a22]">
                    {tpl.columns === 1 ? "Single Column" : "Two Columns"}
                  </div>
                </div>
                <div className="rounded-[14px] border border-[#ece7de] bg-[#f7f4ee]/70 p-3">
                  <div className="text-[11px] text-[#5c6b60]">Photo Slot</div>
                  <div className="mt-0.5 font-semibold text-[#1d2a22]">
                    {tpl.photo ? "Included (International)" : "None (ATS-preferred)"}
                  </div>
                </div>
                <div className="rounded-[14px] border border-[#ece7de] bg-[#f7f4ee]/70 p-3">
                  <div className="text-[11px] text-[#5c6b60]">Heading Font</div>
                  <div className="mt-0.5 font-semibold text-[#1d2a22]">
                    {tpl.fonts.heading || "Editorial Serif"}
                  </div>
                </div>
                <div className="rounded-[14px] border border-[#ece7de] bg-[#f7f4ee]/70 p-3">
                  <div className="text-[11px] text-[#5c6b60]">Body Font</div>
                  <div className="mt-0.5 font-semibold text-[#1d2a22]">
                    {tpl.fonts.body || "Clean Sans"}
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-2 rounded-[14px] border border-[#dad5cb] bg-[#f7f4ee]/70 p-3 text-[12.5px] leading-relaxed text-[#4a5a4f]">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#2e4636]" />
                <span>{seo.atsNote}</span>
              </div>

              <div>
                <h3 className="text-[12px] font-semibold uppercase tracking-wide text-[#5c6b60]">
                  Best Suited For
                </h3>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {seo.bestFor.map((role) => (
                    <span
                      key={role}
                      className="rounded-full border border-[#dad5cb] bg-[#f7f4ee] px-3 py-1 text-[12px] font-medium text-[#1d2a22]"
                    >
                      {role}
                    </span>
                  ))}
                </div>
              </div>

              <ul className="space-y-2 border-t border-[#ece7de] pt-3 text-[12.5px] text-[#4a5a4f]">
                {seo.whyFarnavi.map((point) => (
                  <li key={point} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2e4636]" />
                    <span>{point}</span>
                  </li>
                ))}
              </ul>
            </div>
          </aside>
        </div>

        {/* ATS X-Ray Cross-Link Banner */}
        <section className="mt-10 rounded-[24px] border border-[#c3cfc4] bg-white p-6 sm:flex sm:items-center sm:justify-between sm:gap-6">
          <div>
            <h2 className="fnv-serif text-[22px] text-[#1d2a22] sm:text-[26px]">
              Want to verify how ATS parsers read your existing resume?
            </h2>
            <p className="mt-1 text-[13.5px] text-[#4a5a4f]">
              Run our zero-login ATS Raw-Text X-Ray on any PDF or Word file before applying.
            </p>
          </div>
          <Link
            href="/ats-xray"
            className="mt-4 inline-flex h-10 shrink-0 items-center gap-2 rounded-full bg-[#2e4636] px-5 text-[13px] font-medium text-[#f7f4ee] transition-colors hover:bg-[#23362a] sm:mt-0"
          >
            <ScanSearch className="h-4 w-4" />
            <span>Run Free ATS X-Ray</span>
          </Link>
        </section>

        {/* Related Templates */}
        <section className="mt-12">
          <div className="flex items-center justify-between gap-2">
            <h2 className="fnv-serif text-[26px] text-[#1d2a22]">Explore More Resume Templates</h2>
            <Link
              href="/templates"
              className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2e4636] hover:underline"
            >
              <span>View all {TOTAL_TEMPLATE_COUNT}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((rel) => (
              <Link
                key={rel.seo.slug}
                href={`/templates/${rel.seo.slug}`}
                className="group rounded-[20px] border border-[#dad5cb] bg-white p-3.5 transition-colors hover:border-[#2e4636]"
              >
                <div className="flex h-[210px] items-center justify-center overflow-hidden rounded-[14px] border border-[#ece7de] bg-[#f7f4ee] p-3">
                  <div className="aspect-[210/297] h-full overflow-hidden rounded-[3px] bg-white shadow-sm">
                    <img
                      src={rel.primaryPreviewUrl}
                      alt={`${rel.tpl.name} resume template`}
                      className="h-full w-full object-cover object-top"
                    />
                  </div>
                </div>
                <div className="mt-3 px-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate text-[14px] font-semibold text-[#1d2a22] group-hover:text-[#2e4636]">
                      {rel.tpl.name}
                    </span>
                    <span className="shrink-0 text-[11px] font-medium text-[#5c6b60]">
                      ATS {rel.tpl.atsScore}/100
                    </span>
                  </div>
                  <div className="mt-0.5 text-[12px] text-[#5c6b60]">
                    {rel.tpl.columns === 1 ? "Single-column ATS" : "Two-column"} ·{" "}
                    {rel.tpl.tier === "free" ? "Free" : "Pro"}
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <MarketingFooter variant="compact" />
    </div>
  );
}
