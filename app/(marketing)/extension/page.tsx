import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  BookmarkPlus,
  Check,
  KeyRound,
  Lock,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { MarketingFooter } from "@/components/marketing/footer";
import { FarnaviTag } from "@/components/ds/primitives";
import { getSiteUrl, serializeJsonLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Free Browser Extension for Workday, Greenhouse & Lever | Farnavi",
  description:
    "100% free, least-privilege Manifest V3 browser extension for human-in-the-loop ATS autofill on Workday, Greenhouse, and Lever plus 1-click job saving.",
  alternates: {
    canonical: "/extension",
  },
  openGraph: {
    title: "Free Browser Extension for Workday, Greenhouse & Lever | Farnavi",
    description:
      "Save job postings in 1 click and autofill Workday, Greenhouse, and Lever forms with zero background tracking, zero auto-apply spam, and zero $29–$40/mo paywalls.",
    url: "/extension",
    type: "website",
  },
};

const COMPARISON_ROWS = [
  {
    feature: "Price",
    farnavi: "$0 — 100% free",
    paywalled: "$29–$40/mo subscriptions",
    bots: "$25–$99/mo + risk",
  },
  {
    feature: "Permissions",
    farnavi: "activeTab, storage, scripting only",
    paywalled: "Broad site-wide host access",
    bots: "Full tabs, cookies & session access",
  },
  {
    feature: "Submission control",
    farnavi: "Human-in-the-loop (never auto-submits)",
    paywalled: "Varies by tier",
    bots: "Mass auto-apply spam (damages reputation)",
  },
  {
    feature: "Sensitive & EEOC fields",
    farnavi: "Strictly skipped (password, SSN, EEOC, salary, DOB)",
    paywalled: "Often stored in cloud profiles",
    bots: "Auto-guesses answers without review",
  },
  {
    feature: "Local-first profile",
    farnavi: "Stored in your browser + optional read-only MCP sync",
    paywalled: "Account-locked cloud sync",
    bots: "Requires credentials / cookies",
  },
];

const SUPPORTED_FIELDS = [
  "First & last name",
  "Full name",
  "Email address",
  "Phone number",
  "City / location",
  "Current role & company",
  "LinkedIn profile URL",
  "Portfolio / website URL",
];

const REFUSED_FIELDS = [
  "Passwords, OTPs & hidden inputs",
  "File uploads & resume pickers",
  "SSN, tax ID & passport numbers",
  "Gender, pronouns & sexual orientation",
  "Race, ethnicity & EEOC disclosures",
  "Veteran & disability status",
  "Salary expectations & compensation",
  "Date of birth, visa & Submit buttons",
];

export default function ExtensionLandingPage() {
  const siteUrl = getSiteUrl();
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Farnavi — Free ATS Autofill & Job Saver",
    applicationCategory: "BrowserApplication",
    operatingSystem: "Chrome, Edge, Brave",
    softwareVersion: "1.0.0",
    url: `${siteUrl}/extension`,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    description:
      "100% free, least-privilege Manifest V3 browser extension for human-in-the-loop autofill on Workday, Greenhouse, and Lever plus 1-click job saving to Farnavi.",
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
          <section className="mx-auto max-w-[780px] text-center">
            <FarnaviTag>100% Free &middot; Manifest V3 &middot; Zero Auto-Apply Spam</FarnaviTag>
            <h1 className="fnv-serif mt-4 text-[34px] leading-[1.12] tracking-[-0.02em] text-[#1d2a22] sm:text-[50px]">
              Autofill Workday, Greenhouse &amp; Lever without paying $29–$40/mo.
            </h1>
            <p className="mx-auto mt-4 max-w-[640px] text-[15px] leading-[1.65] text-[#4a5a4f] sm:text-[16.5px]">
              Save any job posting in one click and fill standard ATS fields with human-in-the-loop
              control. Zero background tracking, zero spam auto-apply bots, and zero paywalls.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <a
                href="#install-steps"
                className="inline-flex h-11 items-center gap-2 rounded-[10px] bg-[#17432F] px-5 text-[14px] font-semibold text-[#FCFBF8] transition-colors hover:bg-[#225C42]"
              >
                Install Free Extension
                <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
              </a>
              <Link
                href="/capture"
                className="inline-flex h-11 items-center gap-2 rounded-[10px] border border-[#D8CFC2] bg-[#FCFBF8] px-5 text-[14px] font-semibold text-[#1d2a22] transition-colors hover:bg-[#EDF4EF]"
              >
                Use Zero-Install Bookmarklet
              </Link>
              <Link
                href="/try"
                className="inline-flex h-11 items-center gap-2 rounded-[10px] px-4 text-[14px] font-medium text-[#17432F] underline-offset-4 hover:underline"
              >
                Try Farnavi Free
              </Link>
            </div>
          </section>

          {/* 3 Core Capabilities */}
          <section className="mt-14 grid gap-4 md:grid-cols-3">
            <article className="min-w-0 rounded-[18px] border border-[#D8CFC2] bg-[#FCFBF8] p-6">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EDF4EF] text-[#17432F]">
                <BookmarkPlus className="h-5 w-5" strokeWidth={1.6} />
              </div>
              <h2 className="mt-4 text-[17px] font-semibold text-[#1d2a22]">
                1-Click Job Saver
              </h2>
              <p className="mt-2 text-[14px] leading-[1.6] text-[#4a5a4f]">
                Capture the active tab&apos;s URL, title, and job description straight into{" "}
                <Link href="/capture" className="font-medium text-[#17432F] underline underline-offset-2">
                  Farnavi Capture
                </Link>{" "}
                — then jump right into your tracker or Studio Job Matcher with zero copy-paste mess.
              </p>
            </article>

            <article className="min-w-0 rounded-[18px] border border-[#D8CFC2] bg-[#FCFBF8] p-6">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EDF4EF] text-[#17432F]">
                <ShieldCheck className="h-5 w-5" strokeWidth={1.6} />
              </div>
              <h2 className="mt-4 text-[17px] font-semibold text-[#1d2a22]">
                Human-in-the-Loop Autofill
              </h2>
              <p className="mt-2 text-[14px] leading-[1.6] text-[#4a5a4f]">
                Populates Workday, Greenhouse, and Lever inputs using React-safe native events so
                forms validate cleanly. You always review every field and click Submit yourself.
              </p>
            </article>

            <article className="min-w-0 rounded-[18px] border border-[#D8CFC2] bg-[#FCFBF8] p-6">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-[10px] bg-[#EDF4EF] text-[#17432F]">
                <KeyRound className="h-5 w-5" strokeWidth={1.6} />
              </div>
              <h2 className="mt-4 text-[17px] font-semibold text-[#1d2a22]">
                Optional MCP Profile Sync
              </h2>
              <p className="mt-2 text-[14px] leading-[1.6] text-[#4a5a4f]">
                Keep your profile strictly local in browser storage, or pull your latest resume
                details once using a read-only token from{" "}
                <Link href="/settings" className="font-medium text-[#17432F] underline underline-offset-2">
                  Settings &rarr; Integrations
                </Link>
                .
              </p>
            </article>
          </section>

          {/* Safe vs Refused Fields */}
          <section className="mt-12 grid gap-4 md:grid-cols-2">
            <div className="min-w-0 rounded-[18px] border border-[#C5D9CB] bg-[#EDF4EF] p-6">
              <div className="flex items-center gap-2 text-[15px] font-semibold text-[#17432F]">
                <Check className="h-4 w-4" strokeWidth={2} />
                What Farnavi fills (only when empty)
              </div>
              <ul className="mt-4 grid gap-2 text-[13.5px] text-[#1d2a22] sm:grid-cols-2">
                {SUPPORTED_FIELDS.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#17432F]" strokeWidth={2} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="min-w-0 rounded-[18px] border border-[#E2CCD1] bg-[#F8EFF1] p-6">
              <div className="flex items-center gap-2 text-[15px] font-semibold text-[#7A3546]">
                <Lock className="h-4 w-4" strokeWidth={2} />
                Strictly refused (never touched)
              </div>
              <ul className="mt-4 grid gap-2 text-[13.5px] text-[#3B2329] sm:grid-cols-2">
                {REFUSED_FIELDS.map((item) => (
                  <li key={item} className="flex items-start gap-2">
                    <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8D4153]" strokeWidth={2} />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </section>

          {/* Comparison Table */}
          <section className="mt-14">
            <h2 className="fnv-serif text-[26px] leading-[1.2] text-[#1d2a22] sm:text-[32px]">
              Built for serious applicants, not spam bots or paywalls.
            </h2>
            <p className="mt-2 max-w-[660px] text-[14.5px] text-[#4a5a4f]">
              Most job-tracker extensions lock basic autofill behind recurring monthly plans or
              push mass auto-apply bots that blast unreviewed applications.
            </p>

            <div className="mt-6 overflow-x-auto rounded-[18px] border border-[#D8CFC2] bg-[#FCFBF8]">
              <table className="w-full min-w-[620px] border-collapse text-left text-[13.5px]">
                <thead>
                  <tr className="border-b border-[#D8CFC2] bg-[#F7F4EE] text-[12px] font-semibold uppercase tracking-[0.04em] text-[#5A5D58]">
                    <th className="px-4 py-3.5">Capability</th>
                    <th className="px-4 py-3.5 text-[#17432F]">Farnavi Extension</th>
                    <th className="px-4 py-3.5">Paywalled Extensions</th>
                    <th className="px-4 py-3.5">Auto-Apply Bots</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAE4DA]">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.feature}>
                      <td className="px-4 py-3.5 font-medium text-[#1d2a22]">{row.feature}</td>
                      <td className="px-4 py-3.5 font-medium text-[#17432F]">{row.farnavi}</td>
                      <td className="px-4 py-3.5 text-[#4a5a4f]">{row.paywalled}</td>
                      <td className="px-4 py-3.5 text-[#4a5a4f]">{row.bots}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Install Steps */}
          <section
            id="install-steps"
            className="mt-14 rounded-[20px] border border-[#D8CFC2] bg-[#FCFBF8] p-6 sm:p-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="fnv-serif text-[24px] text-[#1d2a22] sm:text-[28px]">
                  Load unpacked in 30 seconds
                </h2>
                <p className="mt-1 text-[14px] text-[#4a5a4f]">
                  Works on Chrome, Edge, and Brave while our Chrome Web Store listing is prepared.
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#C5D9CB] bg-[#EDF4EF] px-3 py-1 text-[12px] font-medium text-[#17432F]">
                <Sparkles className="h-3.5 w-3.5" strokeWidth={1.6} />
                No account required
              </span>
            </div>

            <ol className="mt-6 grid gap-4 md:grid-cols-3">
              <li className="rounded-[14px] border border-[#EAE4DA] bg-[#F7F4EE] p-4">
                <div className="text-[12px] font-semibold text-[#17432F]">Step 1</div>
                <div className="mt-1 text-[14.5px] font-semibold text-[#1d2a22]">
                  Open Extensions
                </div>
                <p className="mt-1 text-[13px] text-[#4a5a4f]">
                  Visit <code className="font-mono text-[12px]">chrome://extensions</code> (or{" "}
                  <code className="font-mono text-[12px]">edge://extensions</code>) and switch on{" "}
                  <strong>Developer mode</strong>.
                </p>
              </li>
              <li className="rounded-[14px] border border-[#EAE4DA] bg-[#F7F4EE] p-4">
                <div className="text-[12px] font-semibold text-[#17432F]">Step 2</div>
                <div className="mt-1 text-[14.5px] font-semibold text-[#1d2a22]">
                  Select extension/
                </div>
                <p className="mt-1 text-[13px] text-[#4a5a4f]">
                  Click <strong>Load unpacked</strong> and choose the repository&apos;s{" "}
                  <code className="font-mono text-[12px]">extension/</code> folder. Pin Farnavi to
                  your toolbar.
                </p>
              </li>
              <li className="rounded-[14px] border border-[#EAE4DA] bg-[#F7F4EE] p-4">
                <div className="text-[12px] font-semibold text-[#17432F]">Step 3</div>
                <div className="mt-1 text-[14.5px] font-semibold text-[#1d2a22]">
                  Save or fill on click
                </div>
                <p className="mt-1 text-[13px] text-[#4a5a4f]">
                  Enter your local profile once (or sync via a{" "}
                  <Link href="/settings" className="font-medium text-[#17432F] underline underline-offset-2">
                    read-only MCP token
                  </Link>
                  ), then save jobs or autofill forms on demand.
                </p>
              </li>
            </ol>

            <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-[#EAE4DA] pt-5 text-[13.5px] text-[#4a5a4f]">
              <span>Prefer zero installs?</span>
              <Link href="/capture" className="font-semibold text-[#17432F] underline underline-offset-2">
                Try the 1-Click Bookmarklet &rarr;
              </Link>
              <Link href="/pricing" className="font-medium text-[#1d2a22] underline-offset-2 hover:underline">
                View transparent pricing
              </Link>
            </div>
          </section>
        </main>

        <MarketingFooter variant="compact" />
      </div>
    </>
  );
}
