"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, CheckCircle2, FileDown, ScanSearch, ShieldCheck } from "lucide-react";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { MarketingFooter } from "@/components/marketing/footer";
import { FarnaviTag } from "@/components/ds/primitives";
import { COMPARE_ENTRIES, FARNAVI_PRICING_LINE, VERIFIED_DATE_LABEL } from "@/lib/compare-seo";
import {
  FREE_TEMPLATE_COUNT,
  PLAN_PRICING,
  TOTAL_TEMPLATE_COUNT,
} from "@/lib/billing/plan-policy";

export function CompareHubView() {
  return (
    <div className="min-h-screen bg-[#f1efe9] text-[#202124]">
      <MarketingNavbar variant="page" />

      <main className="mx-auto max-w-[1160px] px-4 pt-24 pb-20 sm:px-6 sm:pt-28">
        <section className="mx-auto max-w-[780px] text-center">
          <FarnaviTag>Evidence-Based Comparisons · {VERIFIED_DATE_LABEL}</FarnaviTag>
          <h1 className="fnv-serif mt-4 text-[34px] leading-[1.12] tracking-[-0.02em] text-[#1d2a22] sm:text-[48px]">
            How Farnavi compares to 7 leading resume builders.
          </h1>
          <p className="mx-auto mt-4 max-w-[640px] text-[15px] leading-[1.6] text-[#4a5a4f] sm:text-[16.5px]">
            No biased checkmarks or hidden footnotes. We acknowledge where each competitor shines
            and back every Farnavi claim with live zero-login proof—from raw ATS parsing to native
            Word (.docx) samples.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/ats-xray"
              className="inline-flex h-10 items-center gap-2 rounded-full bg-[#2e4636] px-5 text-[13.5px] font-medium text-[#f7f4ee] transition-colors hover:bg-[#23362a]"
            >
              <ScanSearch className="h-4 w-4" />
              <span>Try Free ATS X-Ray (No Login)</span>
            </Link>
            <Link
              href="/templates"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-[#dad5cb] bg-white px-5 text-[13.5px] font-medium text-[#1d2a22] transition-colors hover:border-[#2e4636]"
            >
              <FileDown className="h-4 w-4 text-[#2e4636]" />
              <span>Download Free .docx Samples</span>
            </Link>
            <Link
              href="/pricing"
              className="inline-flex h-10 items-center gap-2 rounded-full border border-[#dad5cb] bg-[#f7f4ee] px-5 text-[13.5px] font-medium text-[#1d2a22] transition-colors hover:bg-[#ece7de]"
            >
              <span>View Transparent Pricing</span>
            </Link>
          </div>
        </section>

        {/* Farnavi Proof Pillars */}
        <section className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-4">
          {[
            {
              title: "1:1 Word (.docx) + PDF",
              body: `All ${TOTAL_TEMPLATE_COUNT} templates export native MS Word, Vector PDF, and TXT in A4 & US Letter.`,
            },
            {
              title: "Zero Free PDF Watermark",
              body: `${FREE_TEMPLATE_COUNT} single-column ATS templates export clean PDFs for $${PLAN_PRICING.freeUsd} with no credit card.`,
            },
            {
              title: "Zero-Login ATS X-Ray",
              body: "Inspect the exact reading-order text ATS parsers extract—100% unblurred.",
            },
            {
              title: "Non-Renewing Passes",
              body: `$${PLAN_PRICING.pass30dUsd} (${PLAN_PRICING.pass30dDays}d) & $${PLAN_PRICING.pass90dUsd} (${PLAN_PRICING.pass90dDays}d) one-time Passes, plus $${PLAN_PRICING.monthlyProUsd}/mo Pro with ${PLAN_PRICING.refundWindowDays}-day refund.`,
            },
          ].map((pillar) => (
            <div
              key={pillar.title}
              className="rounded-[20px] border border-[#c3cfc4] bg-white p-4 space-y-1.5"
            >
              <div className="flex items-center gap-1.5 text-[13.5px] font-semibold text-[#1d2a22]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2e4636]" />
                <span>{pillar.title}</span>
              </div>
              <p className="text-[12.5px] leading-relaxed text-[#5c6b60]">{pillar.body}</p>
            </div>
          ))}
        </section>

        {/* At-a-Glance Comparison Table (overflow-x-auto for 0px mobile overflow) */}
        <section className="mt-10 rounded-[24px] border border-[#dad5cb] bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-[#ece7de]">
            <div>
              <h2 className="fnv-serif text-[24px] text-[#1d2a22]">At-a-Glance Comparison</h2>
              <p className="mt-0.5 text-[13px] text-[#5c6b60]">
                Farnavi baseline: {FARNAVI_PRICING_LINE}.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#c3cfc4] bg-[#eef3ee] px-3 py-1 text-[11.5px] font-semibold text-[#2e4636]">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Verified {VERIFIED_DATE_LABEL}</span>
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#ece7de] text-[11.5px] uppercase tracking-wide text-[#5c6b60]">
                  <th className="py-3 pr-4 font-semibold">Comparison</th>
                  <th className="py-3 px-4 font-semibold">Competitor Pricing &amp; Catch</th>
                  <th className="py-3 pl-4 font-semibold text-right">Deep Dive</th>
                </tr>
              </thead>
              <tbody>
                {COMPARE_ENTRIES.map((entry) => (
                  <tr key={entry.slug} className="border-b border-[#f1efe9] last:border-b-0">
                    <td className="py-3.5 pr-4 font-semibold text-[#1d2a22] whitespace-nowrap">
                      <Link href={`/compare/${entry.slug}`} className="hover:text-[#2e4636] hover:underline">
                        Farnavi vs {entry.competitorName}
                      </Link>
                    </td>
                    <td className="py-3.5 px-4 text-[#4a5a4f] leading-relaxed">
                      {entry.competitorPricingSummary}
                    </td>
                    <td className="py-3.5 pl-4 text-right whitespace-nowrap">
                      <Link
                        href={`/compare/${entry.slug}`}
                        data-testid={`compare-link-${entry.slug}`}
                        className="inline-flex items-center gap-1 rounded-full border border-[#c3cfc4] bg-[#eef3ee] px-3 py-1 text-[12px] font-semibold text-[#2e4636] transition-colors hover:bg-[#e1ece2]"
                      >
                        <span>Read breakdown</span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* 7 Deep-Dive Competitor Cards */}
        <section className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {COMPARE_ENTRIES.map((entry) => (
            <Link
              key={entry.slug}
              href={`/compare/${entry.slug}`}
              className="group flex flex-col justify-between rounded-[24px] border border-[#dad5cb] bg-white p-5 transition-colors hover:border-[#2e4636]"
            >
              <div>
                <div className="text-[11.5px] font-semibold uppercase tracking-wide text-[#5c6b60]">
                  Head-to-Head · {entry.verifiedDateLabel}
                </div>
                <h2 className="fnv-serif mt-1.5 text-[22px] text-[#1d2a22] group-hover:text-[#2e4636]">
                  Farnavi vs {entry.competitorName}
                </h2>
                <p className="mt-2 text-[13px] leading-relaxed text-[#4a5a4f]">
                  {entry.subheadline}
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#2e4636]">
                <span>Compare Farnavi vs {entry.competitorName}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </section>

        <p className="mt-8 text-center text-[12px] text-[#5c6b60]">
          Competitor pricing and features verified as of {VERIFIED_DATE_LABEL} and subject to change.
        </p>
      </main>

      <MarketingFooter variant="compact" />
    </div>
  );
}
