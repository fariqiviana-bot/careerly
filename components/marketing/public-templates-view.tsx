"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { TEMPLATE_CATALOG, previewOf, fileOf, gdocOf, type Tpl } from "@/lib/template-catalog";
import { getTemplateSeoById } from "@/lib/template-seo";
import { useStore, templateContentForSeries } from "@/lib/store";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { MarketingFooter } from "@/components/marketing/footer";
import { FarnaviTag } from "@/components/ds/primitives";
import { Button } from "@/components/ui/button";
import { ResponsiveModal } from "@/components/shared";
import { Crown, Download, ExternalLink, ScanSearch, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const FILTERS = [
  { id: "All", label: "All" },
  { id: "ATS-friendly", label: "Single-column ATS" },
  { id: "Two-column", label: "Two-column" },
  { id: "Photo", label: "With photo" },
  { id: "Free", label: "Free" },
  { id: "Pro", label: "Pro" },
] as const;

function matchesFilter(t: Tpl, filterId: string): boolean {
  return (
    filterId === "All" ||
    (filterId === "ATS-friendly" && t.columns === 1) ||
    (filterId === "Two-column" && t.columns === 2) ||
    (filterId === "Photo" && Boolean(t.photo)) ||
    (filterId === "Free" && t.tier === "free") ||
    (filterId === "Pro" && t.tier === "premium")
  );
}

export function PublicTemplatesView() {
  const router = useRouter();
  const { createDocOnServer, authenticated } = useStore();
  const [filter, setFilter] = useState<string>("All");
  const [sel, setSel] = useState<Tpl | null>(null);
  const [docKind, setDocKind] = useState<"resume" | "cover" | "references">("resume");
  const [size, setSize] = useState<"a4" | "letter">("a4");
  const [pages, setPages] = useState(1);
  const consumedTemplateRef = useRef(false);

  useEffect(() => {
    if (consumedTemplateRef.current || typeof window === "undefined") return;
    const tplParam = new URLSearchParams(window.location.search).get("template");
    if (!tplParam) return;
    const matched = TEMPLATE_CATALOG.find((t) => t.id === tplParam);
    if (!matched) return;
    consumedTemplateRef.current = true;
    setSel(matched);
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete("template");
    window.history.replaceState({}, "", cleanUrl.pathname + cleanUrl.search);
  }, []);

  const list = useMemo(
    () => TEMPLATE_CATALOG.filter((t) => matchesFilter(t, filter)),
    [filter]
  );

  const openModal = (t: Tpl) => {
    setSel(t);
    setDocKind("resume");
    setSize("a4");
    setPages(1);
  };

  const handleUseInStudio = async (t: Tpl) => {
    if (!authenticated) {
      setSel(null);
      router.push(`/login?mode=register&next=${encodeURIComponent(`/templates?template=${t.id}`)}`);
      return;
    }
    const sample = templateContentForSeries(t.id);
    const res = await createDocOnServer("resume", `${t.name} Resume`, {
      template: t.id,
      series: t.id,
      content: sample,
    });
    if (!res.ok) {
      toast.error(res.error || "Could not create resume right now.");
      return;
    }
    setSel(null);
    router.push(`/editor/${res.doc.id}`);
  };

  return (
    <div className="min-h-screen bg-[#f1efe9] text-[#202124]">
      <MarketingNavbar variant="page" />

      <main className="mx-auto max-w-[1160px] px-4 pt-24 pb-20 sm:px-6 sm:pt-28">
        <section className="mx-auto max-w-[760px] text-center">
          <FarnaviTag>8 Recruiter-Tested Resume Templates</FarnaviTag>
          <h1 className="fnv-serif mt-4 text-[34px] leading-[1.12] tracking-[-0.02em] text-[#1d2a22] sm:text-[48px]">
            ATS-safe resume templates with true Word &amp; PDF parity.
          </h1>
          <p className="mx-auto mt-4 max-w-[620px] text-[15px] leading-[1.6] text-[#4a5a4f] sm:text-[16.5px]">
            Every template ships with a matching cover letter and references layout in both A4 and US
            Letter. Export free templates to PDF with zero watermark.
          </p>
        </section>

        {/* Pill Filter Bar */}
        <div
          className="mt-9 flex flex-wrap items-center justify-center gap-2"
          role="tablist"
          aria-label="Filter resume templates"
        >
          {FILTERS.map((f) => {
            const count = TEMPLATE_CATALOG.filter((t) => matchesFilter(t, f.id)).length;
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={active}
                data-testid={`template-filter-${f.id.toLowerCase()}`}
                onClick={() => setFilter(f.id)}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-4 py-2 text-[13px] font-medium transition-colors cursor-pointer",
                  active
                    ? "border-[#2e4636] bg-[#2e4636] text-[#f7f4ee]"
                    : "border-[#dad5cb] bg-white text-[#4a5a4f] hover:border-[#a1aba0] hover:text-[#1d2a22]"
                )}
              >
                <span>{f.label}</span>
                <span
                  className={cn(
                    "text-[11.5px] tabular-nums",
                    active ? "text-[#d8e3da]" : "text-[#6f7d73]"
                  )}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* 8-Template Card Grid */}
        <section
          aria-label="Resume template gallery"
          className="mt-8 grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
        >
          {list.map((t) => (
            <article
              key={t.id}
              data-testid={`template-card-${t.id}`}
              className="group flex min-w-0 flex-col rounded-[24px] border border-[#dad5cb] bg-white p-3.5 transition-all duration-200 hover:-translate-y-0.5 hover:border-[#a1aba0]"
            >
              <div
                role="button"
                tabIndex={0}
                onClick={() => openModal(t)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openModal(t);
                  }
                }}
                className="relative flex h-[290px] w-full cursor-pointer items-center justify-center overflow-hidden rounded-[16px] border border-[#ece7de] bg-[#f7f4ee] p-3.5"
              >
                <div className="relative aspect-[210/297] h-full max-w-full overflow-hidden rounded-[4px] bg-white shadow-[0_6px_18px_-10px_rgba(29,42,34,0.28)]">
                  <img
                    src={previewOf(t.id, "resume", 1, "a4")}
                    alt={`${t.name} resume template preview`}
                    className="h-full w-full object-cover object-top"
                  />
                </div>

                {t.tier === "premium" ? (
                  <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-full border border-[#dad5cb] bg-white/95 px-2.5 py-0.5 text-[11px] font-semibold text-[#1d2a22]">
                    <Crown strokeWidth={1.6} className="h-3 w-3 text-[#4a5a4f]" />
                    Pro
                  </span>
                ) : (
                  <span className="absolute right-2.5 top-2.5 inline-flex items-center rounded-full border border-[#c3cfc4] bg-[#eef3ee] px-2.5 py-0.5 text-[11px] font-semibold text-[#2e4636]">
                    Free
                  </span>
                )}
              </div>

              <div className="mt-3 px-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="truncate text-[15px] font-semibold text-[#1d2a22]">
                    {getTemplateSeoById(t.id) ? (
                      <Link
                        href={`/templates/${getTemplateSeoById(t.id)!.slug}`}
                        className="hover:text-[#2e4636] hover:underline"
                      >
                        {t.name}
                      </Link>
                    ) : (
                      t.name
                    )}
                  </h2>
                  <span className="shrink-0 text-[11px] font-medium text-[#5c6b60]">
                    ATS {t.atsScore}
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[12px] text-[#5c6b60]">
                  {t.columns === 2 ? "Two-column" : "Single-column ATS"} · {t.fonts.heading || "Editorial"}
                </p>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleUseInStudio(t)}
                  className="inline-flex h-9 flex-1 items-center justify-center rounded-full bg-[#2e4636] px-3 text-[12.5px] font-medium text-[#f7f4ee] transition-colors hover:bg-[#23362a] cursor-pointer"
                >
                  Use in Studio
                </button>
                <button
                  type="button"
                  onClick={() => openModal(t)}
                  className="inline-flex h-9 shrink-0 items-center justify-center rounded-full border border-[#dad5cb] bg-[#f7f4ee] px-3.5 text-[12.5px] font-medium text-[#1d2a22] transition-colors hover:bg-[#ece7de] cursor-pointer"
                >
                  Preview
                </button>
              </div>

              {getTemplateSeoById(t.id) && (
                <Link
                  href={`/templates/${getTemplateSeoById(t.id)!.slug}`}
                  data-testid={`template-details-link-${t.id}`}
                  className="mt-2 inline-flex items-center justify-center rounded-full border border-[#ece7de] bg-[#faf8f4] px-3 py-1.5 text-[11.5px] font-medium text-[#2e4636] transition-colors hover:border-[#c3cfc4] hover:bg-[#eef3ee]"
                >
                  View Details &amp; Free .docx
                </Link>
              )}
            </article>
          ))}
        </section>

        {/* Bottom ATS X-Ray Cross-Link */}
        <section className="mt-12 rounded-[24px] border border-[#c3cfc4] bg-white p-6 text-center sm:p-8">
          <h2 className="fnv-serif text-[24px] text-[#1d2a22] sm:text-[28px]">
            Already have a resume file? Inspect how ATS parsers read it first.
          </h2>
          <p className="mx-auto mt-2 max-w-[560px] text-[14px] text-[#4a5a4f]">
            Run our free zero-login ATS Raw-Text X-Ray on any PDF, DOCX, or TXT before choosing your
            new layout.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/ats-xray"
              className="inline-flex h-10 items-center gap-2 rounded-full bg-[#2e4636] px-5 text-[13.5px] font-medium text-[#f7f4ee] transition-colors hover:bg-[#23362a]"
            >
              <ScanSearch className="h-4 w-4" />
              <span>Run Free ATS X-Ray</span>
            </Link>
            <Link
              href="/pricing"
              className="inline-flex h-10 items-center rounded-full border border-[#dad5cb] bg-[#f7f4ee] px-5 text-[13.5px] font-medium text-[#1d2a22] transition-colors hover:bg-[#ece7de]"
            >
              View Transparent Pricing
            </Link>
          </div>
        </section>
      </main>

      <MarketingFooter variant="compact" />

      {sel && (
        <ResponsiveModal
          open={Boolean(sel)}
          onOpenChange={(v) => !v && setSel(null)}
          title={sel.name}
          description={`${sel.columns === 2 ? "Two-column layout" : "Single-column ATS layout"} · ${sel.fonts.heading || "Editorial"} & ${sel.fonts.body || "Clean Sans"}`}
        >
          <div className="grid gap-5 md:grid-cols-12">
            <div className="flex items-center justify-center overflow-hidden rounded-[16px] border border-[#dad5cb] bg-[#f7f4ee] p-4 md:col-span-7">
              <div className="overflow-hidden rounded-[4px] bg-white shadow-[0_8px_20px_-10px_rgba(29,42,34,0.25)]">
                <img
                  src={previewOf(sel.id, docKind, pages, size)}
                  alt={`${sel.name} ${docKind} preview`}
                  className="block w-full"
                />
              </div>
            </div>

            <div className="flex flex-col justify-between space-y-4 md:col-span-5">
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-[#1d2a22]">
                    Document Type
                  </label>
                  <div className="grid grid-cols-3 gap-1 rounded-full border border-[#dad5cb] bg-[#f7f4ee] p-1">
                    {(["resume", "cover", "references"] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setDocKind(k)}
                        className={cn(
                          "rounded-full py-1.5 text-[12px] font-medium capitalize transition-colors cursor-pointer",
                          docKind === k
                            ? "bg-[#2e4636] text-[#f7f4ee]"
                            : "text-[#4a5a4f] hover:text-[#1d2a22]"
                        )}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-[#1d2a22]">
                    Paper Size
                  </label>
                  <div className="grid grid-cols-2 gap-1 rounded-full border border-[#dad5cb] bg-[#f7f4ee] p-1">
                    {(["a4", "letter"] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setSize(sz)}
                        className={cn(
                          "rounded-full py-1.5 text-[12px] font-medium transition-colors cursor-pointer",
                          size === sz
                            ? "bg-[#2e4636] text-[#f7f4ee]"
                            : "text-[#4a5a4f] hover:text-[#1d2a22]"
                        )}
                      >
                        {sz === "a4" ? "A4" : "US Letter"}
                      </button>
                    ))}
                  </div>
                </div>

                {docKind === "resume" && (
                  <div>
                    <label className="mb-1.5 block text-[12px] font-semibold text-[#1d2a22]">
                      Pages
                    </label>
                    <div className="flex gap-1.5">
                      {sel.pages.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setPages(p)}
                          className={cn(
                            "flex-1 rounded-full border py-1.5 text-[12px] font-medium transition-colors cursor-pointer",
                            pages === p
                              ? "border-[#2e4636] bg-[#eef3ee] text-[#2e4636]"
                              : "border-[#dad5cb] bg-white text-[#4a5a4f] hover:bg-[#f7f4ee]"
                          )}
                        >
                          {p} {p === 1 ? "Page" : "Pages"}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <Button
                  className="h-10 w-full rounded-full bg-[#2e4636] text-[#f7f4ee] hover:bg-[#23362a]"
                  onClick={() => handleUseInStudio(sel)}
                >
                  <Sparkles strokeWidth={1.6} className="h-4 w-4" />
                  Edit {sel.name} Live in Studio
                </Button>

                <div className="space-y-2 border-t border-[#ece7de] pt-3">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5c6b60]">
                    Original Static Files
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {fileOf(sel.id, docKind, size, "docx", pages) && (
                      <a
                        href={fileOf(sel.id, docKind, size, "docx", pages)!.url}
                        download
                        className="flex h-9 items-center justify-center gap-1.5 rounded-full border border-[#dad5cb] bg-white px-2.5 text-[12px] font-semibold text-[#1d2a22] transition-colors hover:bg-[#f7f4ee]"
                      >
                        <Download strokeWidth={1.6} className="h-3.5 w-3.5" /> Word (.docx)
                      </a>
                    )}
                    {fileOf(sel.id, docKind, size, "pdf", pages) && (
                      <a
                        href={fileOf(sel.id, docKind, size, "pdf", pages)!.url}
                        download
                        className="flex h-9 items-center justify-center gap-1.5 rounded-full border border-[#dad5cb] bg-white px-2.5 text-[12px] font-semibold text-[#1d2a22] transition-colors hover:bg-[#f7f4ee]"
                      >
                        <Download strokeWidth={1.6} className="h-3.5 w-3.5" /> PDF (.pdf)
                      </a>
                    )}
                  </div>
                  {gdocOf(sel.id, docKind, size, pages) && (
                    <a
                      href={gdocOf(sel.id, docKind, size, pages)!.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex h-9 w-full items-center justify-center gap-1.5 rounded-full border border-[#c3cfc4] bg-[#eef3ee] px-3 text-[12px] font-semibold text-[#2e4636] transition-colors hover:bg-[#e1ece2]"
                    >
                      <ExternalLink strokeWidth={1.6} className="h-3.5 w-3.5" /> Open in Google Docs
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </ResponsiveModal>
      )}
    </div>
  );
}
