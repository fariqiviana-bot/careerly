"use client";
import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { TEMPLATE_CATALOG, previewOf, fileOf, gdocOf, type Tpl } from "@/lib/template-catalog";
import { useStore, templateContentForSeries } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PageCanvas, PageHeader, ResponsiveModal } from "@/components/shared";
import { Crown, Download, ExternalLink, Sparkles } from "lucide-react";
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

export default function Templates() {
  const router = useRouter();
  const { addDoc } = useStore();
  const [filter, setFilter] = useState<string>("All");
  const [sel, setSel] = useState<Tpl | null>(null);
  const [docKind, setDocKind] = useState<"resume" | "cover" | "references">("resume");
  const [size, setSize] = useState<"a4" | "letter">("a4");
  const [pages, setPages] = useState(1);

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

  const handleUseInStudio = (t: Tpl) => {
    const sample = templateContentForSeries(t.id);
    const d = addDoc("resume", `${t.name} Resume`, {
      template: t.id,
      series: t.id,
      content: sample,
    });
    setSel(null);
    router.push(`/editor/${d.id}`);
  };

  return (
    <PageCanvas>
      <PageHeader
        title="Templates"
        count={TEMPLATE_CATALOG.length}
        sub="8 template series, each with a matching cover letter. A4 and US Letter."
      />

      {/* Underline Text Filter Tabs */}
      <div className="mb-6 border-b border-[#EFEFEE]">
        <Tabs value={filter} onValueChange={setFilter}>
          <TabsList className="v5-tabs-underline flex w-full justify-start overflow-x-auto scrollbar-thin">
            {FILTERS.map((f) => {
              const count = TEMPLATE_CATALOG.filter((t) => matchesFilter(t, f.id)).length;
              return (
                <TabsTrigger
                  key={f.id}
                  value={f.id}
                  className="v5-tab-trigger shrink-0 gap-1.5"
                >
                  <span>{f.label}</span>
                  <span className="text-[11.5px] font-normal tabular-nums text-[#878C89]">
                    {count}
                  </span>
                </TabsTrigger>
              );
            })}
          </TabsList>
        </Tabs>
      </div>

      {/* Template Tiles Grid (same 300px dotted tile language as Documents) */}
      <div className="grid grid-cols-1 gap-x-5 gap-y-6 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        {list.map((t) => (
          <div key={t.id} className="group flex min-w-0 flex-col text-left">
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
              className="v5-doc-tile-bg relative flex h-[300px] w-full cursor-pointer items-center justify-center overflow-hidden rounded-[16px] p-4 ring-1 ring-[#EFEFEE] transition-all duration-200 group-hover:-translate-y-[3px] group-hover:ring-[#E7E7E6] group-hover:shadow-[0_14px_30px_-18px_rgba(14,16,15,0.22)]"
            >
              {/* Scaled Paper Preview */}
              <div className="v5-resume-paper relative aspect-[210/297] h-full max-w-full overflow-hidden rounded-[3px] bg-white">
                <img
                  src={previewOf(t.id, "resume", 1, "a4")}
                  alt={t.name}
                  className="h-full w-full object-cover object-top"
                />
              </div>

              {/* Top-Right Free / Pro Chip (no orange) */}
              {t.tier === "premium" ? (
                <span className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-[6px] bg-[#F4F4F5] px-2 py-0.5 text-[11px] font-medium text-[#0E100F] ring-1 ring-black/[0.06]">
                  <Crown strokeWidth={1.5} className="h-3 w-3 text-[#4A4F4C]" />
                  Pro
                </span>
              ) : (
                <span className="absolute right-2.5 top-2.5 inline-flex items-center rounded-[6px] bg-[#EEF4EF] px-2 py-0.5 text-[11px] font-medium text-[#22704C] ring-1 ring-[#22704C]/10">
                  Free
                </span>
              )}

              {/* Hover Actions: Use template (primary flat forest) + Preview (secondary white) */}
              <div className="absolute inset-x-3 bottom-3 flex translate-y-1.5 items-center gap-2 opacity-0 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100 group-focus-within:translate-y-0 group-focus-within:opacity-100">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleUseInStudio(t);
                  }}
                  className="inline-flex h-9 flex-1 items-center justify-center rounded-[10px] bg-[#17432F] px-3 text-[13px] font-semibold text-white shadow-[0_10px_20px_-10px_rgba(14,16,15,0.45)] transition-colors hover:bg-[#113525]"
                >
                  Use template
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    openModal(t);
                  }}
                  className="inline-flex h-9 shrink-0 items-center justify-center rounded-[10px] bg-white px-3 text-[13px] font-semibold text-[#0E100F] shadow-[inset_0_0_0_1px_#E7E7E6,0_8px_18px_-10px_rgba(14,16,15,0.28)] transition-colors hover:bg-[#F1F2F0]"
                >
                  Preview
                </button>
              </div>
            </div>

            <div className="mt-2.5 px-0.5">
              <div className="truncate text-[13.5px] font-semibold text-[#0E100F]">
                {t.name}
              </div>
              <div className="mt-0.5 truncate text-[12px] text-[#878C89]">
                {t.columns === 2 ? "Two-column" : "Single-column ATS"} · {t.fonts.heading}
              </div>
            </div>
          </div>
        ))}
      </div>

      {sel && (
        <ResponsiveModal
          open={Boolean(sel)}
          onOpenChange={(v) => !v && setSel(null)}
          title={sel.name}
          description={`${sel.columns === 2 ? "Two-column layout" : "Single-column ATS layout"} · ${sel.fonts.heading} & ${sel.fonts.body}`}
        >
          <div className="grid gap-5 md:grid-cols-12">
            <div className="v5-doc-tile-bg flex items-center justify-center overflow-hidden rounded-[14px] p-4 ring-1 ring-[#EFEFEE] md:col-span-7">
              <div className="v5-resume-paper overflow-hidden rounded-[3px] bg-white">
                <img
                  src={previewOf(sel.id, docKind, pages, size)}
                  alt={sel.name}
                  className="block w-full"
                />
              </div>
            </div>

            <div className="flex flex-col justify-between space-y-4 md:col-span-5">
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-[#0E100F]">
                    Document Type
                  </label>
                  <div className="grid grid-cols-3 gap-0.5 rounded-[10px] bg-[#F4F4F5] p-0.5">
                    {(["resume", "cover", "references"] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        onClick={() => setDocKind(k)}
                        className={cn(
                          "rounded-[8px] py-1.5 text-[12px] font-medium capitalize transition-colors",
                          docKind === k
                            ? "bg-white text-[#0E100F] shadow-[0_1px_2px_rgba(14,16,15,0.08)]"
                            : "text-[#4A4F4C] hover:text-[#0E100F]"
                        )}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-[12px] font-semibold text-[#0E100F]">
                    Paper Size
                  </label>
                  <div className="grid grid-cols-2 gap-0.5 rounded-[10px] bg-[#F4F4F5] p-0.5">
                    {(["a4", "letter"] as const).map((sz) => (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => setSize(sz)}
                        className={cn(
                          "rounded-[8px] py-1.5 text-[12px] font-medium transition-colors",
                          size === sz
                            ? "bg-white text-[#0E100F] shadow-[0_1px_2px_rgba(14,16,15,0.08)]"
                            : "text-[#4A4F4C] hover:text-[#0E100F]"
                        )}
                      >
                        {sz === "a4" ? "A4" : "US Letter"}
                      </button>
                    ))}
                  </div>
                </div>

                {docKind === "resume" && (
                  <div>
                    <label className="mb-1.5 block text-[12px] font-semibold text-[#0E100F]">
                      Pages
                    </label>
                    <div className="flex gap-1.5">
                      {sel.pages.map((p) => (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setPages(p)}
                          className={cn(
                            "flex-1 rounded-[10px] py-1.5 text-[12px] font-medium transition-colors",
                            pages === p
                              ? "bg-[#EEF4EF] text-[#22704C] shadow-[inset_0_0_0_1px_#C3D8CA]"
                              : "bg-white text-[#4A4F4C] shadow-[inset_0_0_0_1px_#E7E7E6] hover:bg-[#F1F2F0] hover:text-[#0E100F]"
                          )}
                        >
                          {p} {p === 1 ? "Page" : "Pages"}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <Button className="h-9 w-full" onClick={() => handleUseInStudio(sel)}>
                  <Sparkles strokeWidth={1.5} className="h-4 w-4" />
                  Edit {sel.name} Live in Studio
                </Button>

                <div className="space-y-2 border-t border-[#EFEFEE] pt-3">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#878C89]">
                    Original Static Files
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {fileOf(sel.id, docKind, size, "docx", pages) && (
                      <a
                        href={fileOf(sel.id, docKind, size, "docx", pages)!.url}
                        download
                        className="flex h-9 items-center justify-center gap-1.5 rounded-[10px] bg-white px-2.5 text-[12px] font-semibold text-[#0E100F] shadow-[inset_0_0_0_1px_#E7E7E6] transition-colors hover:bg-[#F1F2F0]"
                      >
                        <Download strokeWidth={1.5} className="h-3.5 w-3.5" /> Word (.docx)
                      </a>
                    )}
                    {fileOf(sel.id, docKind, size, "pdf", pages) && (
                      <a
                        href={fileOf(sel.id, docKind, size, "pdf", pages)!.url}
                        download
                        className="flex h-9 items-center justify-center gap-1.5 rounded-[10px] bg-white px-2.5 text-[12px] font-semibold text-[#0E100F] shadow-[inset_0_0_0_1px_#E7E7E6] transition-colors hover:bg-[#F1F2F0]"
                      >
                        <Download strokeWidth={1.5} className="h-3.5 w-3.5" /> PDF (.pdf)
                      </a>
                    )}
                  </div>
                  {gdocOf(sel.id, docKind, size, pages) && (
                    <a
                      href={gdocOf(sel.id, docKind, size, pages)!.url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex h-9 w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#EEF4EF] px-3 text-[12px] font-semibold text-[#22704C] shadow-[inset_0_0_0_1px_#C3D8CA] transition-colors hover:bg-[#E2EFE5]"
                    >
                      <ExternalLink strokeWidth={1.5} className="h-3.5 w-3.5" /> Open in Google Docs
                    </a>
                  )}
                </div>
              </div>
            </div>
          </div>
        </ResponsiveModal>
      )}
    </PageCanvas>
  );
}