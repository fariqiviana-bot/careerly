import type { Metadata } from "next";
import Link from "next/link";
import { LegalPageShell } from "@/components/marketing/legal-shell";

export const metadata: Metadata = {
  title: "Refund Policy — Farnavi",
  description: "Farnavi's transparent 14-day refund policy for Monthly Pro and Job Hunt Passes.",
  alternates: { canonical: "/refund" },
  openGraph: {
    title: "Refund Policy — Farnavi",
    description: "Farnavi's transparent 14-day refund policy for Monthly Pro and Job Hunt Passes.",
    url: "/refund",
    type: "website",
  },
};

export default function RefundPage() {
  return (
    <LegalPageShell
      eyebrow="Legal · Billing & Refunds"
      title="Refund Policy"
      updatedAt="December 7, 2026"
      activeSlug="refund"
    >
      <p>
        Farnavi is built on transparent pricing with zero dark patterns. Our Free tier lets you
        evaluate the studio, preview all 8 templates, run ATS checks, and export clean PDFs before
        spending anything. If you purchase a paid plan and are not satisfied, our refund policy is
        straightforward.
      </p>

      <h2>1. 14-Day Refund Window</h2>
      <p>
        You may request a full refund within <strong>14 calendar days</strong> of your initial
        purchase of:
      </p>
      <ul>
        <li>
          <strong>Monthly Pro ($12/month)</strong>
        </li>
        <li>
          <strong>30-Day Job Hunt Pass ($15 one-time)</strong>
        </li>
        <li>
          <strong>90-Day Job Hunt Pass ($39 one-time)</strong>
        </li>
      </ul>

      <h2>2. Zero Auto-Renewal on Passes &amp; 1-Click Cancel on Monthly</h2>
      <ul>
        <li>
          <strong>Job Hunt Passes (30-Day &amp; 90-Day):</strong> These are one-time payments and
          never auto-renew, so you will never need to chase an unexpected renewal refund.
        </li>
        <li>
          <strong>Monthly Pro:</strong> You can cancel in one click from your billing portal before
          the next renewal date. If you forgot to cancel and did not use Pro features after an
          automatic renewal, contact us within 14 days for a prompt refund.
        </li>
      </ul>

      <h2>3. Fair-Use Abuse Protection</h2>
      <p>
        We honor legitimate refund requests promptly. We reserve the right to decline repeated or
        abusive refund claims (for example, repeatedly purchasing, bulk-exporting across accounts,
        and requesting refunds) in accordance with our{" "}
        <Link href="/terms" className="text-[var(--fnv-forest)] underline underline-offset-4">
          Terms of Service
        </Link>
        .
      </p>

      <h2>4. How to Request a Refund</h2>
      <p>
        Email <strong>support@farnavi.com</strong> from the email address linked to your Farnavi
        account with your order or receipt reference. Approved refunds are issued back to your
        original payment method via our Merchant of Record within 5–10 business days depending on
        your bank or card issuer.
      </p>
    </LegalPageShell>
  );
}