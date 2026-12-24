import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageShell } from "@/components/marketing/legal-shell";

export const metadata: Metadata = {
  title: "Terms of Service — Farnavi",
  description: "Terms of Service governing use of the Farnavi resume and career SaaS platform.",
  alternates: { canonical: "/terms" },
  openGraph: {
    title: "Terms of Service — Farnavi",
    description: "Terms of Service governing use of the Farnavi resume and career SaaS platform.",
    url: "/terms",
    type: "website",
  },
};

export default function TermsPage() {
  return (
    <LegalPageShell
      eyebrow="Legal · Terms"
      title="Terms of Service"
      updatedAt="December 7, 2026"
      activeSlug="terms"
    >
      <p>
        Welcome to <strong>Farnavi</strong>. By accessing or using our website, resume studio,
        document export engines, or AI career tools (collectively, the &ldquo;Service&rdquo;), you
        agree to these Terms of Service. If you do not agree, please do not use the Service.
      </p>

      <h2>1. Accounts &amp; Eligibility</h2>
      <p>
        You must provide accurate account information and keep your login credentials confidential.
        Each workspace is isolated per account. You are responsible for all activity under your
        account and must notify us promptly of any unauthorized access.
      </p>

      <h2>2. Your Content &amp; Honest AI Assistance</h2>
      <p>
        You retain 100% ownership of the resumes, cover letters, references, and career data you
        create or upload to Farnavi. You grant Farnavi a limited license solely to store, process,
        render, and export your documents at your request.
      </p>
      <ul>
        <li>
          Farnavi&apos;s AI features rewrite, analyze, and tailor content based on information you
          provide. You are solely responsible for reviewing and verifying the factual accuracy of
          your final resume before submitting it to employers.
        </li>
        <li>
          You may not use the Service to upload unlawful, infringing, or malicious content, attempt
          to bypass security or quota controls, or scrape protected third-party job boards.
        </li>
      </ul>

      <h2>3. Plans, One-Time Passes &amp; Billing</h2>
      <p>
        Farnavi offers a Free tier ($0) and paid tiers: <strong>Monthly Pro ($12/month)</strong>,{" "}
        <strong>30-Day Job Hunt Pass ($15 one-time)</strong>, and{" "}
        <strong>90-Day Job Hunt Pass ($39 one-time)</strong>.
      </p>
      <ul>
        <li>
          <strong>One-Time Job Hunt Passes:</strong> 30-Day and 90-Day Passes are single one-time
          purchases with <strong>zero auto-renewal</strong>. Access reverts automatically to the
          Free tier at expiry, and existing documents remain editable.
        </li>
        <li>
          <strong>Monthly Pro:</strong> Renews monthly until canceled. You may cancel with one
          click before the next billing date and retain access through the end of the paid period.
        </li>
        <li>
          Paid orders are processed by our designated Merchant of Record (MoR), which handles
          payment processing, applicable VAT/sales tax calculation, invoicing, and compliance.
        </li>
      </ul>

      <h2>4. Refunds &amp; Cancellations</h2>
      <p>
        Refund requests are governed by our transparent{" "}
        <Link href="/refund" className="text-[var(--fnv-forest)] underline underline-offset-4">
          Refund Policy
        </Link>
        .
      </p>

      <h2>5. Intellectual Property</h2>
      <p>
        Farnavi&apos;s software, brand identity, and locked template engines remain the intellectual
        property of Farnavi. Paid plans grant you a personal, non-exclusive license to export and
        submit your own resumes and cover letters for your personal job search. Reselling or
        redistributing raw template files is prohibited.
      </p>

      <h2>6. Availability &amp; Limitation of Liability</h2>
      <p>
        We strive for high reliability and accurate document rendering, but the Service is provided
        &ldquo;as is&rdquo; without guarantees of employment outcomes. To the maximum extent
        permitted by law, Farnavi&apos;s aggregate liability is limited to the fees you paid to
        Farnavi in the 12 months preceding a claim.
      </p>

      <h2>7. Contact</h2>
      <p>
        Questions about these Terms may be directed to{" "}
        <strong>support@farnavi.com</strong>.
      </p>
    </LegalPageShell>
  );
}