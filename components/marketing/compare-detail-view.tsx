"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileDown,
  Scale,
  ScanSearch,
  ShieldCheck,
} from "lucide-react";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { MarketingFooter } from "@/components/marketing/footer";
import { FarnaviTag } from "@/components/ds/primitives";
import type { CompareEntry } from "@/lib/compare-seo";

interface CompareDetailViewProps {
  entry: CompareEntry;
  siblings: CompareEntry[];
}

export function CompareDetailView({ entry, siblings }: CompareDetailViewProps) {
  return (
    <div className="min-h-screen bg-[#f1efe9] text-[#202124]">
      <MarketingNavbar variant="page" />

      <main className="mx-auto max-w-[1080px] px-4 pt-24 pb-20 sm:px-6 sm:pt-28">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="mb-6 flex flex-wrap items-center gap-2 text-[12.5px] text-[#5c6b60]"
        >
          <Link
            href="/compare"
            className="inline-flex items-center gap-1 font-medium text-[#2e4636] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>All Comparisons</span>
          </Link>
          <span>/</span>
          <span className="font-medium text-[#1d2a22]">Farnavi vs {entry.competitorName}</span>
        </nav>

        {/* Hero */}
        <section className="rounded-[24px] border border-[#dad5cb] bg-white p-6 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <FarnaviTag>Farnavi vs {entry.competitorName}</FarnaviTag>
            <span className="inline-flex items-center gap-1 rounded-full border border-[#c3cfc4] bg-[#eef3ee] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#2e4636]">
              <ShieldCheck className="h-3 w-3" />
              <span>Verified {entry.verifiedDateLabel}</span>
            </span>
          </div>

          <h1 className="fnv-serif mt-4 text-[30px] leading-[1.15] tracking-[-0.02em] text-[#1d2a22] sm:text-[42px]">
            {entry.headline}
          </h1>
          <p className="mt-3 max-w-[760px] text-[15px] leading-[1.65] text-[#4a5a4f] sm:text-[16px]">
            {entry.subheadline}
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link
              href="/ats-xray"
              data-testid="compare-cta-xray"
              className="inline-flex h-10 items-center gap-2 rounded-full bg-[#2e4636] px-5 text-[13.5px] font-medium text-[#f7f4ee] transition-colors hover:bg-[#23362a]"
            >
              <ScanSearch className="h-4 w-4" />
              <span>Try Free ATS X-Ray (No Login)</span>
            </Link>
            <Link
              href="/templates"
              data-testid="compare-cta-templates"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-[#dad5cb] bg-[#f7f4ee] px-5 text-[13.5px] font-medium text-[#1d2a22] transition-colors hover:bg-[#ece7de]"
            >
              <FileDown className="h-4 w-4 text-[#2e4636]" />
              <span>Download Free .docx Samples</span>
            </Link>
            <Link
              href="/pricing"
              data-testid="compare-cta-pricing"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-[#dad5cb] bg-white px-5 text-[13.5px] font-medium text-[#1d2a22] transition-colors hover:border-[#2e4636]"
            >
              <span>View Transparent Pricing</span>
            </Link>
          </div>
        </section>

        {/* Balanced Two-Column Fair Evaluation */}
        <section className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
          <div className="rounded-[24px] border border-[#dad5cb] bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2 text-[14px] font-semibold text-[#1d2a22]">
              <Scale className="h-4 w-4 text-[#5c6b60]" />
              <h2>Where {entry.competitorName} Shines</h2>
            </div>
            <p className="mt-1.5 text-[12.5px] text-[#5c6b60]">
              {entry.competitorPricingSummary}
            </p>
            <ul className="mt-4 space-y-2.5 text-[13.5px] leading-relaxed text-[#4a5a4f]">
              {entry.whereCompetitorShines.map((point) => (
                <li key={point} className="flex items-start gap-2">
                  <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#a1aba0]" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-[24px] border border-[#c3cfc4] bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2 text-[14px] font-semibold text-[#2e4636]">
              <CheckCircle2 className="h-4 w-4 text-[#2e4636]" />
              <h2>Why Job Seekers Choose Farnavi</h2>
            </div>
            <p className="mt-1.5 text-[12.5px] text-[#5c6b60]">
              Every claim below can be verified directly on Farnavi before creating an account.
            </p>
            <ul className="mt-4 space-y-2.5 text-[13.5px] leading-relaxed text-[#1d2a22]">
              {entry.whereFarnaviWins.map((point) => (
                <li key={point} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2e4636]" />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Side-by-Side Feature & Policy Table (overflow-x-auto prevents 390px overflow) */}
        <section className="mt-8 rounded-[24px] border border-[#dad5cb] bg-white p-5 sm:p-6">
          <h2 className="fnv-serif text-[24px] text-[#1d2a22]">
            Farnavi vs {entry.competitorName}: Side-by-Side Breakdown
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#ece7de] text-[11.5px] uppercase tracking-wide text-[#5c6b60]">
                  <th className="py-3 pr-4 font-semibold w-[26%]">Criterion</th>
                  <th className="py-3 px-4 font-semibold text-[#2e4636] w-[37%]">Farnavi</th>
                  <th className="py-3 pl-4 font-semibold w-[37%]">{entry.competitorName}</th>
                </tr>
              </thead>
              <tbody>
                {entry.comparisonRows.map((row) => (
                  <tr key={row.criterion} className="border-b border-[#f1efe9] last:border-b-0">
                    <td className="py-3.5 pr-4 font-semibold text-[#1d2a22] align-top">
                      {row.criterion}
                    </td>
                    <td className="py-3.5 px-4 text-[#1d2a22] bg-[#f7faf7]/60 align-top leading-relaxed">
                      {row.farnavi}
                    </td>
                    <td className="py-3.5 pl-4 text-[#4a5a4f] align-top leading-relaxed">
                      {row.competitor}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-4 text-[11.5px] text-[#5c6b60]">
            Competitor pricing and features verified as of {entry.verifiedDateLabel} and subject to
            change.
          </p>
        </section>

        {/* FAQs */}
        <section className="mt-8 rounded-[24px] border border-[#dad5cb] bg-white p-5 sm:p-6">
          <h2 className="fnv-serif text-[24px] text-[#1d2a22]">
            Frequently Asked Questions: Farnavi vs {entry.competitorName}
          </h2>
          <div className="mt-4 divide-y divide-[#ece7de]">
            {entry.faqs.map((faq) => (
              <div key={faq.question} className="py-4 first:pt-1 last:pb-1">
                <h3 className="text-[15px] font-semibold text-[#1d2a22]">{faq.question}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#4a5a4f]">{faq.answer}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Other Comparisons */}
        <section className="mt-10">
          <h2 className="fnv-serif text-[22px] text-[#1d2a22]">More Evidence-Based Comparisons</h2>
          <div className="mt-4 flex flex-wrap gap-2.5">
            {siblings.map((sib) => (
              <Link
                key={sib.slug}
                href={`/compare/${sib.slug}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#dad5cb] bg-white px-4 py-2 text-[13px] font-medium text-[#1d2a22] transition-colors hover:border-[#2e4636] hover:text-[#2e4636]"
              >
                <span>Farnavi vs {sib.competitorName}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            ))}
          </div>
        </section>
      </main>

      <MarketingFooter variant="compact" />
    </div>
  );
}
