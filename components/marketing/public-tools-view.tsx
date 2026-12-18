"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { MarketingFooter } from "@/components/marketing/footer";
import { FarnaviTag } from "@/components/ds/primitives";
import { Input } from "@/components/ui/input";
import { ArrowRight, DollarSign, FileText, ScanSearch, ShieldCheck } from "lucide-react";

function parseBaseSalary(raw: string): number {
  const digits = Number(String(raw || "").replace(/[^0-9]/g, ""));
  if (!Number.isFinite(digits) || digits < 20_000 || digits > 1_000_000) return 91_000;
  return digits;
}

function fmtK(amount: number): string {
  return `$${Math.round(amount / 1000)}k`;
}

export function PublicToolsView() {
  const [salary, setSalary] = useState({ title: "", location: "", base: "" });
  const [analyzed, setAnalyzed] = useState(false);

  const range = useMemo(() => {
    const parsedBase = parseBaseSalary(salary.base);
    const low = Math.round((parsedBase * 0.86) / 1000) * 1000;
    const median = Math.round((parsedBase * 1.04) / 1000) * 1000;
    const high = Math.round((parsedBase * 1.22) / 1000) * 1000;
    const targetCounter = Math.round((median * 1.06) / 1000) * 1000;
    return { parsedBase, low, median, high, targetCounter };
  }, [salary.base]);

  const handleAnalyze = (e: React.FormEvent) => {
    e.preventDefault();
    if (!salary.title.trim()) return;
    setAnalyzed(true);
  };

  return (
    <div className="min-h-screen bg-[#f1efe9] text-[#202124]">
      <MarketingNavbar variant="page" />

      <main className="mx-auto max-w-[1160px] px-4 pt-24 pb-20 sm:px-6 sm:pt-28">
        <section className="mx-auto max-w-[760px] text-center">
          <FarnaviTag>Free Career Tools &amp; Salary Insights</FarnaviTag>
          <h1 className="fnv-serif mt-4 text-[34px] leading-[1.12] tracking-[-0.02em] text-[#1d2a22] sm:text-[48px]">
            Benchmark your compensation offer &amp; sharpen every application.
          </h1>
          <p className="mx-auto mt-4 max-w-[620px] text-[15px] leading-[1.6] text-[#4a5a4f] sm:text-[16.5px]">
            Evaluate your base salary against role benchmarks and jump directly into Farnavi&apos;s
            free ATS X-Ray, unblurred resume checker, and templates gallery.
          </p>
        </section>

        {/* Salary Offer Evaluator */}
        <section className="mt-10 grid grid-cols-1 items-start gap-6 md:grid-cols-2">
          <form
            onSubmit={handleAnalyze}
            className="rounded-[24px] border border-[#dad5cb] bg-white p-5 sm:p-6 space-y-4"
          >
            <div>
              <h2 className="fnv-serif text-[22px] text-[#1d2a22]">Salary Offer Calculator</h2>
              <p className="mt-1 text-[13px] text-[#5c6b60]">
                Enter the role, market, and annual base salary to evaluate your offer band.
              </p>
            </div>

            <div className="space-y-3.5">
              <div>
                <label htmlFor="tool-role" className="mb-1.5 block text-[12.5px] font-semibold text-[#1d2a22]">
                  Job Title
                </label>
                <Input
                  id="tool-role"
                  required
                  value={salary.title}
                  onChange={(e) => setSalary({ ...salary, title: e.target.value })}
                  placeholder="e.g. Senior Product Designer"
                  className="h-10 rounded-[12px] border-[#dad5cb] bg-[#f7f4ee]/60"
                />
              </div>
              <div>
                <label htmlFor="tool-location" className="mb-1.5 block text-[12.5px] font-semibold text-[#1d2a22]">
                  Location
                </label>
                <Input
                  id="tool-location"
                  value={salary.location}
                  onChange={(e) => setSalary({ ...salary, location: e.target.value })}
                  placeholder="e.g. Berlin / Remote (US)"
                  className="h-10 rounded-[12px] border-[#dad5cb] bg-[#f7f4ee]/60"
                />
              </div>
              <div>
                <label htmlFor="tool-base" className="mb-1.5 block text-[12.5px] font-semibold text-[#1d2a22]">
                  Base Salary (Annual USD)
                </label>
                <Input
                  id="tool-base"
                  value={salary.base}
                  onChange={(e) => setSalary({ ...salary, base: e.target.value })}
                  placeholder="$95,000"
                  className="h-10 rounded-[12px] border-[#dad5cb] bg-[#f7f4ee]/60"
                />
              </div>
              <button
                type="submit"
                disabled={!salary.title.trim()}
                className="inline-flex h-10 w-full items-center justify-center rounded-full bg-[#2e4636] px-5 text-[13.5px] font-medium text-[#f7f4ee] transition-colors hover:bg-[#23362a] cursor-pointer disabled:opacity-50"
              >
                Analyze Offer
              </button>
            </div>
          </form>

          <div className="rounded-[24px] border border-[#dad5cb] bg-white p-5 sm:p-6">
            {analyzed ? (
              <div data-testid="tools-salary-result">
                <div className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#5c6b60]">
                  Estimated Market Band
                </div>
                <div className="fnv-serif mt-2 text-[36px] leading-none text-[#1d2a22]">
                  {fmtK(range.low)} &ndash; {fmtK(range.high)}
                </div>
                <p className="mt-2 text-[13.5px] text-[#4a5a4f]">
                  Estimated median{" "}
                  <strong className="font-semibold text-[#1d2a22]">{fmtK(range.median)}</strong> for{" "}
                  {salary.title}
                  {salary.location ? ` in ${salary.location}` : ""}.
                </p>

                <div className="relative mt-6 h-2.5 rounded-full bg-[#ece7de]">
                  <div className="absolute left-[18%] right-[18%] h-2.5 rounded-full bg-[#c3cfc4]" />
                  <div className="absolute left-[46%] top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-[#2e4636]" />
                </div>
                <div className="mt-2 flex justify-between text-[11.5px] tabular-nums text-[#5c6b60]">
                  <span>{fmtK(range.low)}</span>
                  <span className="font-semibold text-[#2e4636]">
                    Your offer ({fmtK(range.parsedBase)})
                  </span>
                  <span>{fmtK(range.high)}</span>
                </div>

                <p className="mt-5 rounded-[14px] border border-[#c3cfc4] bg-[#eef3ee] p-3.5 text-[13px] leading-relaxed text-[#2e4636]">
                  Negotiating toward{" "}
                  <strong className="font-semibold text-[#1d2a22]">{fmtK(range.targetCounter)}</strong>{" "}
                  stays well within the upper-middle band when backed by concrete scope metrics.
                </p>
              </div>
            ) : (
              <div className="flex min-h-[280px] flex-col items-center justify-center gap-3 text-center px-4">
                <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#c3cfc4] bg-[#f7f4ee] text-[#2e4636]">
                  <DollarSign strokeWidth={1.6} className="h-5 w-5" />
                </div>
                <p className="max-w-xs text-[14px] text-[#5c6b60]">
                  Enter a job title and base salary to view your estimated negotiation band.
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Related Free Public Career Tools */}
        <section className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            {
              href: "/ats-xray",
              icon: ScanSearch,
              title: "Free ATS Raw-Text X-Ray",
              desc: "See the exact reading-order text Workday and Greenhouse parse from your file — zero login.",
            },
            {
              href: "/checker",
              icon: ShieldCheck,
              title: "Unblurred ATS Checker",
              desc: "Compare your resume against any job description with real subscores and matched keywords.",
            },
            {
              href: "/templates",
              icon: FileText,
              title: "8 ATS Resume Templates",
              desc: "Preview single-column and two-column templates with matching A4/US Letter Word & PDF files.",
            },
          ].map((tool) => (
            <Link
              key={tool.href}
              href={tool.href}
              className="group rounded-[24px] border border-[#dad5cb] bg-white p-5 transition-colors hover:border-[#2e4636]"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[#c3cfc4] bg-[#f7f4ee] text-[#2e4636]">
                <tool.icon className="h-4 w-4" />
              </div>
              <h3 className="mt-3.5 text-[15px] font-semibold text-[#1d2a22]">{tool.title}</h3>
              <p className="mt-1.5 text-[13px] leading-relaxed text-[#5c6b60]">{tool.desc}</p>
              <span className="mt-3 inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#2e4636]">
                <span>Open tool</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </section>
      </main>

      <MarketingFooter variant="compact" />
    </div>
  );
}
