import type { Metadata } from "next";
import { LegalPageShell } from "@/components/marketing/legal-shell";

export const metadata: Metadata = {
  title: "Privacy Policy — Farnavi",
  description: "How Farnavi collects, protects, exports, and deletes your personal and resume data.",
  alternates: { canonical: "/privacy" },
  openGraph: {
    title: "Privacy Policy — Farnavi",
    description: "How Farnavi collects, protects, exports, and deletes your personal and resume data.",
    url: "/privacy",
    type: "website",
  },
};

export default function PrivacyPage() {
  return (
    <LegalPageShell
      eyebrow="Legal · Privacy"
      title="Privacy Policy"
      updatedAt="December 7, 2026"
      activeSlug="privacy"
    >
      <p>
        At <strong>Farnavi</strong>, your career story belongs to you. We never sell your personal
        information, never share your resume with recruiters or data brokers, and give you direct
        control to export or permanently erase your account.
      </p>

      <h2>1. Data We Collect</h2>
      <ul>
        <li>
          <strong>Account Data:</strong> Name, email address, authentication credentials (hashed
          passwords or Google OAuth identifier), and session cookies (HttpOnly, SameSite=Lax).
        </li>
        <li>
          <strong>Workspace Content:</strong> Resumes, cover letters, references, uploaded import
          files, job tracker entries, and version snapshots that you choose to store.
        </li>
        <li>
          <strong>Billing Metadata:</strong> Plan tier, Pass expiry timestamps, and billing
          provider reference IDs. Full payment card details are handled exclusively by our Merchant
          of Record and never stored on Farnavi servers.
        </li>
      </ul>

      <h2>2. How We Use Your Data</h2>
      <ul>
        <li>To authenticate your account and isolate your workspace from other users.</li>
        <li>To render 1:1 MS Word (.docx) files, Vector PDFs, and live studio previews.</li>
        <li>
          To run AI rewriting, semantic JD matching, or Vision PDF parsing strictly when you
          trigger those actions.
        </li>
        <li>To enforce fair-use rate limits, prevent abuse, and send transactional auth emails.</li>
      </ul>

            <h2>3. Subprocessors &amp; AI Processing</h2>
      <p>
        When you explicitly trigger an AI feature (such as Bullet Rewrite, Semantic Match, Honest
        Tailoring, AI Copilot, or Vision PDF Import), Farnavi routes the request over encrypted
        HTTPS to our configured AI inference provider —{" "}
        <strong>DeepSeek (<code>deepseek-chat</code>)</strong> by default, or role-specific
        writing, analysis, and vision models routed via our configured OpenAI-compatible inference
        endpoint when multi-model routing is enabled.
      </p>
      <ul>
        <li>
          <strong>What the AI sees:</strong> Only the specific resume text, job description text,
          or uploaded PDF pages needed to complete the single action you requested. Account
          passwords, session tokens, billing records, and unrelated documents are never sent.
        </li>
        <li>
          <strong>Payment processing:</strong> Checkout, invoicing, tax handling, and subscription
          management are processed by our Merchant of Record / payment providers ({" "}
          <strong>Dodo Payments</strong> and/or <strong>Stripe</strong>). Farnavi never stores raw
          credit card numbers.
        </li>
        <li>
          <strong>First-party product analytics:</strong> We record minimal first-party funnel
          events (such as feature usage counts) to maintain reliability and prevent abuse; all
          user-linked analytics records are included in your data export and permanently erased when
          you delete your account.
        </li>
        <li>
          <strong>No selling or marketing use:</strong> We do not sell your content, share it with
          recruiters, or permit unauthorized third-party marketing access.
        </li>
      </ul>

      <h2>4. Retention, Trash &amp; Permanent Erasure (GDPR)</h2>
      <ul>
        <li>
          <strong>30-Day Soft Delete:</strong> Documents moved to Trash can be restored within 30
          days or permanently deleted immediately by you.
        </li>
        <li>
          <strong>Data Portability:</strong> You can export your account data at any time from
          Settings.
        </li>
        <li>
          <strong>Right to Erasure:</strong> You can permanently delete your account and all
          associated documents, sessions, and uploads directly from Settings.
        </li>
      </ul>

      <h2>5. Security Measures</h2>
      <p>
        We enforce HttpOnly session cookies, CSRF origin validation, strict Content Security Policy
        headers, per-user authorization checks across all API routes, and encrypted transport
        (HTTPS) in production.
      </p>

      <h2>6. Contact</h2>
      <p>
        For privacy inquiries or data protection requests, contact{" "}
        <strong>privacy@farnavi.com</strong>.
      </p>
    </LegalPageShell>
  );
}