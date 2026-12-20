import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  Check,
  FileCheck2,
  Receipt,
  ScanSearch,
  ShieldAlert,
  ShieldCheck,
  Terminal,
  X,
} from "lucide-react";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { MarketingFooter } from "@/components/marketing/footer";
import { FarnaviTag } from "@/components/ds/primitives";
import { getSiteUrl, serializeJsonLd } from "@/lib/seo";
import {
  FREE_AI_REWRITES_LIMIT,
  FREE_BASIC_VERSION_RESTORE_LIMIT,
  FREE_MAX_COVER_LETTERS,
  FREE_MAX_RESUMES,
  FREE_PDF_WATERMARK_COPY,
  FREE_SEMANTIC_AUDITS_LIMIT,
  FREE_TEMPLATE_COUNT,
  FREE_VISION_IMPORTS_LIMIT,
  PASS_90D_MONTHLY_EQUIVALENT_USD,
  PDF_WATERMARK_ON_FREE_TEMPLATES,
  PLAN_PRICING,
  PRO_AI_WORDS_FORMATTED,
  PRO_VISION_IMPORTS_MONTHLY_LIMIT,
  TOTAL_TEMPLATE_COUNT,
} from "@/lib/billing/plan-policy";

export const metadata: Metadata = {
  title: "Technical Proof Hub — Verify Every Farnavi Claim | Farnavi",
  description: `Verify Farnavi's four core technical guarantees yourself: uncensored ATS reading-order X-Ray, 1:1 .docx and watermark-free PDF parity, deterministic AI fact-guarding, and non-renewing $${PLAN_PRICING.pass30dUsd}/$${PLAN_PRICING.pass90dUsd} passes.`,
  alternates: {
    canonical: "/proof",
  },
  openGraph: {
    title: "Technical Proof Hub — Verify Every Farnavi Claim | Farnavi",
    description:
      "Don't take a resume builder's landing page on faith. Inspect the raw ATS X-Ray, download a real .docx template, test fact-guard blocking, and check single-source pricing.",
    url: "/proof",
    type: "website",
  },
};

const PRICING_ROWS = [
  {
    plan: "Free",
    price: `$${PLAN_PRICING.freeUsd}`,
    billing: "No card required",
    includes: `${FREE_MAX_RESUMES} resume, ${FREE_MAX_COVER_LETTERS} cover letter, ${FREE_TEMPLATE_COUNT} watermark-free ATS templates, ${FREE_AI_REWRITES_LIMIT} AI rewrites, ${FREE_SEMANTIC_AUDITS_LIMIT} semantic JD scans, ${FREE_VISION_IMPORTS_LIMIT} Vision PDF imports, latest ${FREE_BASIC_VERSION_RESTORE_LIMIT} version restores`,
    renewal: "Never bills",
  },
  {
    plan: `${PLAN_PRICING.pass30dDays}-Day Pass`,
    price: `$${PLAN_PRICING.pass30dUsd}`,
    billing: "One-time payment",
    includes: `All ${TOTAL_TEMPLATE_COUNT} templates, full AI Tailor & Cover Letter, ${PRO_AI_WORDS_FORMATTED} AI words, ${PRO_VISION_IMPORTS_MONTHLY_LIMIT} Vision PDF imports, full version history`,
    renewal: "Never auto-renews",
  },
  {
    plan: `${PLAN_PRICING.pass90dDays}-Day Pass`,
    price: `$${PLAN_PRICING.pass90dUsd}`,
    billing: `One-time (~$${PASS_90D_MONTHLY_EQUIVALENT_USD}/mo)`,
    includes: `Same full Pro access across ${PLAN_PRICING.pass90dDays} days for an entire active job search`,
    renewal: "Never auto-renews",
  },
  {
    plan: "Monthly Pro",
    price: `$${PLAN_PRICING.monthlyProUsd}/mo`,
    billing: "Monthly subscription",
    includes: `Same full Pro access, ${PRO_AI_WORDS_FORMATTED} AI words/cycle, ongoing tracking`,
    renewal: "1-click cancel anytime",
  },
];

const FACT_GUARD_RESPONSE_SAMPLE = `{
  "blocked": true,
  "code": "FACT_GUARD_BLOCKED",
  "factCheck": {
    "passed": false,
    "hadHallucinatedMetrics": true,
    "unverifiedMetricsFound": ["+310%", "$9.8M"]
  }
}`;

export default function ProofHubPage() {
  const siteUrl = getSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebPage",
    name: "Farnavi Technical Proof Hub",
    url: `${siteUrl}/proof`,
    description:
      "Four verifiable technical proofs covering ATS reading-order X-Ray, 1:1 .docx and watermark-free PDF parity, deterministic AI fact-guarding, and transparent non-renewing pricing.",
    isPartOf: {
      "@type": "WebSite",
      name: "Farnavi",
      url: siteUrl,
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
      />
      <div className="min-h-screen bg-[#f1efe9] text-[#202124]">
        <MarketingNavbar variant="page" />

        <main className="mx-auto max-w-[1120px] px-4 pt-24 pb-20 sm:px-6 sm:pt-28">
          {/* Hero */}
          <section className="mx-auto max-w-[800px] text-center">
            <FarnaviTag>Technical Proof Hub &middot; Zero Unverified Claims</FarnaviTag>
            <h1 className="fnv-serif mt-4 text-[34px] leading-[1.12] tracking-[-0.02em] text-[#1d2a22] sm:text-[50px]">
              Don&apos;t trust our copy. Verify every claim yourself.
            </h1>
            <p className="mx-auto mt-4 max-w-[650px] text-[15px] leading-[1.65] text-[#4a5a4f] sm:text-[16.5px]">
              Resume builders are full of blurred scores, fake urgency, and surprise subscriptions.
              Every guarantee below points straight to a live tool, a deterministic check, or our
              single-source billing policy.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/ats-xray"
                className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-[#17432F] px-5 text-[14px] font-semibold text-[#FCFBF8] transition-colors hover:bg-[#225C42]"
              >
                Run Free ATS X-Ray
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </Link>
              <Link
                href="/try"
                className="inline-flex h-11 items-center gap-2 rounded-[10px] border border-[#D8CFC2] bg-[#FCFBF8] px-5 text-[14px] font-semibold text-[#1d2a22] transition-colors hover:bg-[#EDF4EF]"
              >
                Try Studio Without Login
              </Link>
            </div>
          </section>

          {/* 4 Verifiable Technical Proofs */}
          <div className="mt-14 space-y-6">
            {/* Proof 1 */}
            <section
              data-testid="proof-card-xray"
              className="min-w-0 rounded-[20px] border border-[#D8CFC2] bg-[#FCFBF8] p-6 sm:p-8"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 max-w-[700px]">
                  <div className="inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-[#17432F]">
                    <ScanSearch className="h-4 w-4" strokeWidth={1.75} />
                    Proof 1 of 4
                  </div>
                  <h2 className="fnv-serif mt-2 text-[25px] leading-[1.2] text-[#1d2a22] sm:text-[30px]">
                    Uncensored Raw ATS Reading-Order X-Ray
                  </h2>
                  <p className="mt-2.5 text-[14.5px] leading-[1.65] text-[#4a5a4f]">
                    Most parser failures come from two preventable issues: scanned image-only PDFs
                    with no embedded text layer, and multi-column layouts whose text boxes stream
                    side-by-side into garbled sentences. Farnavi shows you the exact raw reading-order
                    plain text alongside all 26 deterministic checklist items with zero login and
                    zero blurred sections.
                  </p>
                </div>
                <Link
                  href="/ats-xray"
                  className="inline-flex h-10 shrink-0 items-center gap-2 rounded-[10px] bg-[#17432F] px-4 text-[13.5px] font-semibold text-[#FCFBF8] transition-colors hover:bg-[#225C42]"
                >
                  Verify It Yourself
                  <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                </Link>
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <div className="rounded-[12px] border border-[#EAE4DA] bg-[#F7F4EE] p-3.5 text-[13px] text-[#1d2a22]">
                  <strong className="block font-semibold">1-click sample loaded</strong>
                  <span className="mt-0.5 block text-[#4a5a4f]">
                    Test immediately on the public page without uploading a personal file.
                  </span>
                </div>
                <div className="rounded-[12px] border border-[#EAE4DA] bg-[#F7F4EE] p-3.5 text-[13px] text-[#1d2a22]">
                  <strong className="block font-semibold">Raw text extraction</strong>
                  <span className="mt-0.5 block text-[#4a5a4f]">
                    Inspect the linear text layer an ATS reads rather than a mystery percentage.
                  </span>
                </div>
                <div className="rounded-[12px] border border-[#EAE4DA] bg-[#F7F4EE] p-3.5 text-[13px] text-[#1d2a22]">
                  <strong className="block font-semibold">Zero cookie wall</strong>
                  <span className="mt-0.5 block text-[#4a5a4f]">
                    Every section and fix renders openly with no account gate.
                  </span>
                </div>
              </div>
            </section>

            {/* Proof 2 */}
            <section
              data-testid="proof-card-parity"
              className="min-w-0 rounded-[20px] border border-[#D8CFC2] bg-[#FCFBF8] p-6 sm:p-8"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 max-w-[700px]">
                  <div className="inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-[#17432F]">
                    <FileCheck2 className="h-4 w-4" strokeWidth={1.75} />
                    Proof 2 of 4
                  </div>
                  <h2 className="fnv-serif mt-2 text-[25px] leading-[1.2] text-[#1d2a22] sm:text-[30px]">
                    Real 1:1 .docx + PDF + TXT Parity (Zero Free Watermark)
                  </h2>
                  <p className="mt-2.5 text-[14.5px] leading-[1.65] text-[#4a5a4f]">
                    {FREE_PDF_WATERMARK_COPY} Our policy flag{" "}
                    <code className="rounded bg-[#F7F4EE] px-1.5 py-0.5 font-mono text-[12.5px] text-[#1d2a22]">
                      PDF_WATERMARK_ON_FREE_TEMPLATES = {String(PDF_WATERMARK_ON_FREE_TEMPLATES)}
                    </code>{" "}
                    is enforced directly in code and shared across both server PDF rendering and
                    marketing pages. All {TOTAL_TEMPLATE_COUNT} templates support real editable Word{" "}
                    <code className="font-mono text-[12.5px]">.docx</code>, vector PDF, and clean
                    TXT exports in A4 and US Letter.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/templates/ivy-league-resume-template"
                    className="inline-flex h-10 shrink-0 items-center gap-2 rounded-[10px] bg-[#17432F] px-4 text-[13.5px] font-semibold text-[#FCFBF8] transition-colors hover:bg-[#225C42]"
                  >
                    Download Ivy League .docx
                    <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                  </Link>
                  <Link
                    href="/templates"
                    className="inline-flex h-10 shrink-0 items-center gap-2 rounded-[10px] border border-[#D8CFC2] bg-[#F7F4EE] px-4 text-[13.5px] font-semibold text-[#1d2a22] transition-colors hover:bg-[#EDF4EF]"
                  >
                    Browse All {TOTAL_TEMPLATE_COUNT} Templates
                  </Link>
                </div>
              </div>
              <ul className="mt-5 grid gap-2.5 text-[13.5px] text-[#1d2a22] sm:grid-cols-2 lg:grid-cols-4">
                <li className="flex items-start gap-2 rounded-[10px] border border-[#C5D9CB] bg-[#EDF4EF] p-3">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#17432F]" strokeWidth={2} />
                  <span>{FREE_TEMPLATE_COUNT} free ATS-first templates included</span>
                </li>
                <li className="flex items-start gap-2 rounded-[10px] border border-[#C5D9CB] bg-[#EDF4EF] p-3">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#17432F]" strokeWidth={2} />
                  <span>Vector PDF with selectable text, zero watermarks</span>
                </li>
                <li className="flex items-start gap-2 rounded-[10px] border border-[#C5D9CB] bg-[#EDF4EF] p-3">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#17432F]" strokeWidth={2} />
                  <span>Native editable .docx (not a rasterized screenshot)</span>
                </li>
                <li className="flex items-start gap-2 rounded-[10px] border border-[#C5D9CB] bg-[#EDF4EF] p-3">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#17432F]" strokeWidth={2} />
                  <span>A4 and US Letter layout parity</span>
                </li>
              </ul>
            </section>

            {/* Proof 3 */}
            <section
              data-testid="proof-card-fact-guard"
              className="min-w-0 rounded-[20px] border border-[#D8CFC2] bg-[#FCFBF8] p-6 sm:p-8"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 max-w-[700px]">
                  <div className="inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-[#17432F]">
                    <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
                    Proof 3 of 4
                  </div>
                  <h2 className="fnv-serif mt-2 text-[25px] leading-[1.2] text-[#1d2a22] sm:text-[30px]">
                    Deterministic ai-fact-guard.ts Blocking AI Fabrication (+ OAuth MCP Server)
                  </h2>
                  <p className="mt-2.5 text-[14.5px] leading-[1.65] text-[#4a5a4f]">
                    LLMs routinely invent impressive percentages and dollar figures that candidates
                    cannot defend in an interview. Both Studio AI rewrites and our OAuth 2.1 PKCE
                    MCP server run{" "}
                    <code className="rounded bg-[#F7F4EE] px-1.5 py-0.5 font-mono text-[12.5px] text-[#1d2a22]">
                      verifyAndSanitizeAiText()
                    </code>{" "}
                    against your grounded resume text before saving. MCP writes also preserve{" "}
                    <strong>bold</strong> spans and safe links losslessly via a structured AST and
                    save an automatic <code className="font-mono text-[12.5px]">Pre-MCP backup</code>{" "}
                    snapshot first.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/try"
                    className="inline-flex h-10 shrink-0 items-center gap-2 rounded-[10px] bg-[#17432F] px-4 text-[13.5px] font-semibold text-[#FCFBF8] transition-colors hover:bg-[#225C42]"
                  >
                    Try in Studio
                    <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                  </Link>
                  <Link
                    href="/settings"
                    className="inline-flex h-10 shrink-0 items-center gap-2 rounded-[10px] border border-[#D8CFC2] bg-[#F7F4EE] px-4 text-[13.5px] font-semibold text-[#1d2a22] transition-colors hover:bg-[#EDF4EF]"
                  >
                    <Terminal className="h-4 w-4" strokeWidth={1.6} />
                    MCP Server Settings
                  </Link>
                </div>
              </div>

              <div className="mt-5 grid gap-4 md:grid-cols-2">
                <div className="min-w-0 rounded-[14px] border border-[#EAE4DA] bg-[#F7F4EE] p-4">
                  <div className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#5A5D58]">
                    Grounded Source Bullet (Your Resume)
                  </div>
                  <p className="mt-2 rounded-[8px] bg-white p-3 font-mono text-[12.5px] leading-relaxed text-[#1d2a22] ring-1 ring-[#EAE4DA]">
                    Reduced API latency by 40% across 12 services.
                  </p>
                  <div className="mt-4 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#7A3546]">
                    Ungrounded LLM / MCP Edit Attempt
                  </div>
                  <p className="mt-2 rounded-[8px] border border-[#E2CCD1] bg-[#F8EFF1] p-3 font-mono text-[12.5px] leading-relaxed text-[#3B2329]">
                    Grew revenue by <strong>+310%</strong> and saved <strong>$9.8M</strong> in Q4.
                  </p>
                </div>

                <div className="min-w-0 rounded-[14px] border border-[#E2CCD1] bg-[#F8EFF1] p-4">
                  <div className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#7A3546]">
                    <ShieldAlert className="h-4 w-4" strokeWidth={1.75} />
                    Deterministic Guard Response (Write Blocked)
                  </div>
                  <pre className="mt-2 max-w-full overflow-x-auto rounded-[8px] bg-[#FCFBF8] p-3 font-mono text-[12px] leading-relaxed text-[#1d2a22] ring-1 ring-[#E2CCD1]">
                    {FACT_GUARD_RESPONSE_SAMPLE}
                  </pre>
                  <p className="mt-2.5 flex items-center gap-1.5 text-[12.5px] text-[#3B2329]">
                    <X className="h-3.5 w-3.5 shrink-0 text-[#8D4153]" strokeWidth={2} />
                    Database write is aborted before mutation; original resume remains intact.
                  </p>
                </div>
              </div>
            </section>

            {/* Proof 4 */}
            <section
              data-testid="proof-card-pricing"
              className="min-w-0 rounded-[20px] border border-[#D8CFC2] bg-[#FCFBF8] p-6 sm:p-8"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0 max-w-[700px]">
                  <div className="inline-flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.06em] text-[#17432F]">
                    <Receipt className="h-4 w-4" strokeWidth={1.75} />
                    Proof 4 of 4
                  </div>
                  <h2 className="fnv-serif mt-2 text-[25px] leading-[1.2] text-[#1d2a22] sm:text-[30px]">
                    Non-Renewing Passes &amp; Zero Dark Patterns
                  </h2>
                  <p className="mt-2.5 text-[14.5px] leading-[1.65] text-[#4a5a4f]">
                    Every price and allowance below is imported directly from{" "}
                    <code className="rounded bg-[#F7F4EE] px-1.5 py-0.5 font-mono text-[12.5px] text-[#1d2a22]">
                      lib/billing/plan-policy.ts
                    </code>
                    . Job-search passes expire cleanly instead of silently renewing, Monthly Pro
                    cancels in 1 click, and paid plans carry a{" "}
                    <strong>{PLAN_PRICING.refundWindowDays}-day refund window</strong>.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link
                    href="/pricing"
                    className="inline-flex h-10 shrink-0 items-center gap-2 rounded-[10px] bg-[#17432F] px-4 text-[13.5px] font-semibold text-[#FCFBF8] transition-colors hover:bg-[#225C42]"
                  >
                    View Pricing
                    <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
                  </Link>
                  <Link
                    href="/compare"
                    className="inline-flex h-10 shrink-0 items-center gap-2 rounded-[10px] border border-[#D8CFC2] bg-[#F7F4EE] px-4 text-[13.5px] font-semibold text-[#1d2a22] transition-colors hover:bg-[#EDF4EF]"
                  >
                    Compare Builders
                  </Link>
                </div>
              </div>

              <div className="mt-5 overflow-x-auto rounded-[14px] border border-[#D8CFC2] bg-white">
                <table className="w-full min-w-[620px] border-collapse text-left text-[13.5px]">
                  <thead>
                    <tr className="border-b border-[#D8CFC2] bg-[#F7F4EE] text-[12px] font-semibold uppercase tracking-[0.04em] text-[#5A5D58]">
                      <th className="px-4 py-3">Plan</th>
                      <th className="px-4 py-3">Price</th>
                      <th className="px-4 py-3">Billing</th>
                      <th className="px-4 py-3">Includes</th>
                      <th className="px-4 py-3">Renewal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAE4DA]">
                    {PRICING_ROWS.map((row) => (
                      <tr key={row.plan}>
                        <td className="px-4 py-3 font-semibold text-[#1d2a22]">{row.plan}</td>
                        <td className="px-4 py-3 font-semibold text-[#17432F]">{row.price}</td>
                        <td className="px-4 py-3 text-[#4a5a4f]">{row.billing}</td>
                        <td className="px-4 py-3 text-[#4a5a4f]">{row.includes}</td>
                        <td className="px-4 py-3 font-medium text-[#1d2a22]">{row.renewal}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#EAE4DA] bg-[#F7F4EE] px-4 py-3 text-[13px] text-[#4a5a4f]">
                <span>
                  Refund policy:{" "}
                  <strong className="text-[#1d2a22]">
                    {PLAN_PRICING.refundWindowDays}-day refund window
                  </strong>
                  . Plus a free, least-privilege MV3 browser extension for Workday, Greenhouse, and
                  Lever with zero auto-apply spam bots.
                </span>
                <Link
                  href="/extension"
                  className="shrink-0 font-semibold text-[#17432F] underline underline-offset-2"
                >
                  Inspect Free Extension &rarr;
                </Link>
              </div>
            </section>
          </div>
        </main>

        <MarketingFooter variant="compact" />
      </div>
    </>
  );
}
