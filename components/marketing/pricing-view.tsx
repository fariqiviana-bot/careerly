"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowRight,
  Check,
  CreditCard,
  Loader2,
  Minus,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useStore } from "@/lib/store";
import { useEntitlements } from "@/lib/api/entitlements-client";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { MarketingFooter } from "@/components/marketing/footer";
import {
  FarnaviPaywallModal,
  FarnaviPillButton,
  FarnaviTag,
} from "@/components/ds/primitives";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { MagicCard, BorderBeam } from "@/components/magicui";
import {
  FREE_AI_REWRITES_LIMIT,
  FREE_BASIC_VERSION_RESTORE_LIMIT,
  FREE_MAX_COVER_LETTERS,
  FREE_MAX_RESUMES,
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

const COMPARE_ROWS: Array<{
  feature: string;
  free: string | boolean;
  pro: string | boolean;
}> = [
  { feature: "Active resumes & cover letters", free: `${FREE_MAX_RESUMES} resume + ${FREE_MAX_COVER_LETTERS} cover letter`, pro: "Unlimited" },
  { feature: "Free templates (Ivy League, Single Column & Minimal) — clean PDF", free: true, pro: true },
  { feature: "Pro design templates in Editor", free: "Open preview", pro: "Full export & share" },
  { feature: "Watermark-free Vector PDF export", free: PDF_WATERMARK_ON_FREE_TEMPLATES ? "Branded on Free" : `On all ${FREE_TEMPLATE_COUNT} Free templates`, pro: `All ${TOTAL_TEMPLATE_COUNT} templates` },
  { feature: "True 1:1 MS Word (.docx) — Visual & ATS modes", free: false, pro: true },
  { feature: "Complete ZIP bundle export (Resume + Cover + Refs)", free: false, pro: true },
  { feature: "Rule-based ATS analyzer & skill synonyms", free: "Unlimited & instant", pro: "Unlimited & instant" },
  { feature: "Smart Import (PDF / DOCX / TXT)", free: `Unlimited text + ${FREE_VISION_IMPORTS_LIMIT} Vision`, pro: `Unlimited text + ${PRO_VISION_IMPORTS_MONTHLY_LIMIT} Vision/mo` },
  { feature: "AI Bullet & Summary rewrites (Before/After diff)", free: `${FREE_AI_REWRITES_LIMIT} free credits`, pro: `${PRO_AI_WORDS_FORMATTED} AI words/cycle` },
  { feature: "Semantic JD Match scan", free: `${FREE_SEMANTIC_AUDITS_LIMIT} free scans`, pro: "Full access" },
  { feature: "Streaming AI Tailor, Cover Letter & Copilot", free: false, pro: true },
  { feature: "Version history restore", free: `Latest ${FREE_BASIC_VERSION_RESTORE_LIMIT} versions`, pro: "Full history" },
  { feature: "Public share links", free: false, pro: true },
];

const PRICING_FAQS = [
  {
    q: `What happens when a ${PLAN_PRICING.pass30dDays}-Day or ${PLAN_PRICING.pass90dDays}-Day Job Hunt Pass expires?`,
    a: `Your Pass expires cleanly with zero auto-renewal and zero extra charges. Every document you created remains editable (grandfathered), and you can continue exporting clean PDFs on all ${FREE_TEMPLATE_COUNT} Free templates anytime.`,
  },
  {
    q: "How is Monthly Pro different from a Job Hunt Pass?",
    a: `Both unlock the exact same Pro features, all ${TOTAL_TEMPLATE_COUNT} templates, 1:1 MS Word (.docx) export, ZIP bundles, and full AI quotas (${PRO_AI_WORDS_FORMATTED} AI words/cycle). Choose Monthly Pro (${PLAN_PRICING.monthlyProUsd}/mo, 1-click cancel) if you want ongoing flexibility, or a ${PLAN_PRICING.pass30dDays}-Day (${PLAN_PRICING.pass30dUsd}) / ${PLAN_PRICING.pass90dDays}-Day (${PLAN_PRICING.pass90dUsd}) Pass if you want a single one-time payment with zero recurring billing.`,
  },
  {
    q: "Does Farnavi put a watermark on Free PDF downloads?",
    a: PDF_WATERMARK_ON_FREE_TEMPLATES
      ? "Free PDFs carry footer attribution."
      : `No. All ${FREE_TEMPLATE_COUNT} Free templates (Ivy League, Single Column, and Minimal) export clean, print-ready Vector PDFs with zero watermark.`,
  },
  {
    q: "Can I request a refund if Farnavi is not the right fit?",
    a: `Yes. We offer a transparent ${PLAN_PRICING.refundWindowDays}-day refund policy. See our full Refund Policy page for exact eligibility and how to request a refund.`,
  },
];

export function PricingView() {
  const router = useRouter();
  const { authenticated } = useStore();
  const { entitlements } = useEntitlements(authenticated);

  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedPlanLabel, setSelectedPlanLabel] = useState<string | null>(null);
  const consumedPlanRef = useRef(false);

  useEffect(() => {
    if (!authenticated || consumedPlanRef.current || typeof window === "undefined") return;
    const planParam = new URLSearchParams(window.location.search).get("plan");
    if (!planParam) return;
    consumedPlanRef.current = true;
    const cleanUrl = new URL(window.location.href);
    cleanUrl.searchParams.delete("plan");
    window.history.replaceState({}, "", cleanUrl.pathname + cleanUrl.search);
    if (planParam === "monthly") {
      void handleMonthlyCheckout();
    } else if (planParam === "pass_30d") {
      void handlePassSelect("pass_30d", `${PLAN_PRICING.pass30dDays}-Day Job Hunt Pass (${PLAN_PRICING.pass30dUsd})`);
    } else if (planParam === "pass_90d") {
      void handlePassSelect("pass_90d", `${PLAN_PRICING.pass90dDays}-Day Job Hunt Pass (${PLAN_PRICING.pass90dUsd})`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authenticated]);

  const isPro = entitlements?.tier === "pro";
  const currentSku = entitlements?.sku || (isPro ? "pro" : "free");

  const openPendingModal = (label: string) => {
    setSelectedPlanLabel(label);
    setModalOpen(true);
  };

  const handleMonthlyCheckout = async () => {
    if (!authenticated) {
      router.push(`/login?mode=register&next=${encodeURIComponent("/pricing?plan=monthly")}`);
      return;
    }
    setBusyPlan("monthly");
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ interval: "monthly" }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.url) {
        window.location.assign(data.url);
        return;
      }
      if (res.status === 503 || data?.code === "BILLING_NOT_CONFIGURED") {
        openPendingModal(`Monthly Pro (${PLAN_PRICING.monthlyProUsd}/mo)`);
        return;
      }
      toast.error(data?.error || "Could not start checkout right now.");
    } catch {
      openPendingModal(`Monthly Pro (${PLAN_PRICING.monthlyProUsd}/mo)`);
    } finally {
      setBusyPlan(null);
    }
  };

  const handlePassSelect = async (sku: "pass_30d" | "pass_90d", label: string) => {
    if (!authenticated) {
      router.push(`/login?mode=register&next=${encodeURIComponent(`/pricing?plan=${sku}`)}`);
      return;
    }
    setBusyPlan(sku);
    try {
      const res = await fetch("/api/billing/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sku }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.url) {
        window.location.assign(data.url);
        return;
      }
      if (res.status === 503 || data?.code === "BILLING_NOT_CONFIGURED") {
        openPendingModal(label);
        return;
      }
      toast.error(data?.error || "Could not start checkout right now.");
    } catch {
      toast.error("Could not start checkout right now.");
    } finally {
      setBusyPlan(null);
    }
  };

  const handleOpenPortal = async () => {
    setBusyPlan("portal");
    try {
      const res = await fetch("/api/billing/portal", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.url) {
        window.location.assign(data.url);
        return;
      }
      toast.info(data?.error || "Billing portal will appear here once your MoR payment is active.");
    } catch {
      toast.error("Could not reach billing portal.");
    } finally {
      setBusyPlan(null);
    }
  };

  return (
    <div className="min-h-screen">
      <MarketingNavbar variant="page" />

      <main className="mx-auto max-w-[1220px] px-5 pt-12 pb-10 sm:pt-16">
        {/* Editorial Header */}
        <div className="mx-auto max-w-3xl text-center">
          <FarnaviTag tone="sage">Transparent pricing · No dark patterns</FarnaviTag>
          <h1 className="mt-5 fnv-serif text-4xl sm:text-6xl font-light leading-[1.03] tracking-[-0.025em]">
            Pay once for your search. <em className="text-[var(--fnv-forest)]">Never</em> get
            trapped in renewals.
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-[16px] sm:text-[18px] leading-[1.55] text-[var(--fnv-ink2)]">
            One-time payment. Zero auto-renewal. No surprise charges. Start free with clean
            watermark-free PDFs and upgrade only when you want MS Word parity, all {TOTAL_TEMPLATE_COUNT} templates, or
            full AI tailoring.
          </p>

          {/* Live Entitlements Strip when signed in */}
          {authenticated && entitlements && (
            <div className="fnv-glass2 mx-auto mt-6 inline-flex flex-wrap items-center justify-center gap-3 rounded-full px-5 py-2.5 text-xs sm:text-sm text-[var(--fnv-ink2)]">
              <span className="font-semibold text-[var(--fnv-forest)]">
                Current plan: {isPro ? `Pro (${currentSku})` : "Free"}
              </span>
              {!isPro && (
                <>
                  <span className="text-[var(--fnv-hairline)]">|</span>
                  <span>
                    AI rewrites left:{" "}
                    <b className="text-[var(--fnv-ink)]">
                      {entitlements.freeCredits.aiRewrites.remaining}/
                      {entitlements.freeCredits.aiRewrites.limit}
                    </b>
                  </span>
                  <span className="text-[var(--fnv-hairline)]">|</span>
                  <span>
                    JD scans left:{" "}
                    <b className="text-[var(--fnv-ink)]">
                      {entitlements.freeCredits.semanticAudits.remaining}/
                      {entitlements.freeCredits.semanticAudits.limit}
                    </b>
                  </span>
                  <span className="text-[var(--fnv-hairline)]">|</span>
                  <span>
                    Vision imports left:{" "}
                    <b className="text-[var(--fnv-ink)]">
                      {entitlements.freeCredits.visionImports.remaining}/
                      {entitlements.freeCredits.visionImports.limit}
                    </b>
                  </span>
                </>
              )}
              {isPro && (
                <button
                  type="button"
                  disabled={busyPlan === "portal"}
                  onClick={handleOpenPortal}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--fnv-sage100)] px-3 py-1 text-xs font-semibold text-[var(--fnv-forest)] hover:bg-[var(--fnv-sage200)] cursor-pointer"
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  Manage billing
                </button>
              )}
            </div>
          )}
        </div>

        {/* 4-Tier Pricing Grid */}
        <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
          {/* 1. Free */}
          <MagicCard className="fnv-glass2 flex flex-col justify-between rounded-[26px] border-white/80 p-6">
            <div>
              <div className="flex items-center justify-between">
                <h2 className="fnv-mono text-[11.5px] text-[var(--fnv-sage600)]">Free</h2>
                {authenticated && !isPro && <FarnaviTag tone="paper">Current</FarnaviTag>}
              </div>
              <div className="mt-3 fnv-serif text-[52px] font-light leading-none">${PLAN_PRICING.freeUsd}</div>
              <p className="mt-2 text-xs text-[var(--fnv-ink3)]">
                Forever free · Clean PDF without watermark
              </p>
              <ul className="mt-6 space-y-2.5 text-[14px] text-[var(--fnv-ink2)]">
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                  <span>{FREE_MAX_RESUMES} active resume + {FREE_MAX_COVER_LETTERS} active cover letter</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                  <span>Clean PDF on Ivy League, Single Column &amp; Minimal</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                  <span>Preview all {TOTAL_TEMPLATE_COUNT} templates live in Studio</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                  <span>Unlimited rule-based ATS check &amp; synonyms</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                  <span>Unlimited text import + {FREE_VISION_IMPORTS_LIMIT} Vision credits</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                  <span>{FREE_AI_REWRITES_LIMIT} AI rewrites + {FREE_SEMANTIC_AUDITS_LIMIT} semantic JD scans</span>
                </li>
              </ul>
            </div>
            <FarnaviPillButton
              href={authenticated ? "/documents" : "/login?mode=register"}
              variant="ghost"
              size="sm"
              className="mt-7 w-full"
            >
              {authenticated ? "Open workspace" : "Start free"}
            </FarnaviPillButton>
          </MagicCard>

          {/* 2. Monthly Pro */}
          <MagicCard className="fnv-glass2 flex flex-col justify-between rounded-[26px] border-white/80 p-6">
            <div>
              <h2 className="fnv-mono text-[11.5px] text-[var(--fnv-sage600)]">Monthly Pro</h2>
              <div className="mt-3 fnv-serif text-[52px] font-light leading-none">
                ${PLAN_PRICING.monthlyProUsd}<span className="fnv-sans text-sm text-[var(--fnv-ink3)]">/month</span>
              </div>
              <p className="mt-2 text-xs text-[var(--fnv-ink3)]">
                Billed monthly · 1-click cancel anytime
              </p>
              <ul className="mt-6 space-y-2.5 text-[14px] text-[var(--fnv-ink2)]">
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                  <span>Unlimited resumes &amp; cover letters</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                  <span>All {TOTAL_TEMPLATE_COUNT} templates unlocked for export &amp; share</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                  <span>True 1:1 MS Word (.docx) + ZIP bundle export</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                  <span>Streaming AI Tailor, Copilot &amp; Cover Letters</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                  <span>{PRO_VISION_IMPORTS_MONTHLY_LIMIT} Vision PDF imports / month + Version restore</span>
                </li>
              </ul>
            </div>
            <FarnaviPillButton
              variant="outline"
              size="sm"
              disabled={busyPlan !== null || isPro}
              onClick={handleMonthlyCheckout}
              className="mt-7 w-full"
            >
              {busyPlan === "monthly" ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Opening...
                </>
              ) : isPro ? (
                "Active on your account"
              ) : (
                "Choose Monthly Pro"
              )}
            </FarnaviPillButton>
          </MagicCard>

          {/* 3. 30-Day Job Hunt Pass */}
          <MagicCard className="fnv-glass2 flex flex-col justify-between rounded-[26px] border-white/80 p-6">
            <div>
              <h2 className="fnv-mono text-[11.5px] text-[var(--fnv-sage600)]">
                30-Day Job Hunt Pass
              </h2>
              <div className="mt-3 fnv-serif text-[52px] font-light leading-none">
                ${PLAN_PRICING.pass30dUsd}<span className="fnv-sans text-sm text-[var(--fnv-ink3)]"> one-time</span>
              </div>
              <p className="mt-2 text-xs text-[var(--fnv-ink3)]">
                {PLAN_PRICING.pass30dDays} days full Pro · Zero auto-renewal
              </p>
              <ul className="mt-6 space-y-2.5 text-[14px] text-[var(--fnv-ink2)]">
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                  <span>Every Pro feature for a focused {PLAN_PRICING.pass30dDays}-day sprint</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                  <span>True 1:1 MS Word (.docx) + Vector PDF + ZIP</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                  <span>All {TOTAL_TEMPLATE_COUNT} templates &amp; honest AI tailoring</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                  <span>Single payment — never renews automatically</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                  <span>Keep editing existing docs after expiry</span>
                </li>
              </ul>
            </div>
            <FarnaviPillButton
              variant="outline"
              size="sm"
              disabled={busyPlan !== null || isPro}
              onClick={() => handlePassSelect("pass_30d", `${PLAN_PRICING.pass30dDays}-Day Job Hunt Pass (${PLAN_PRICING.pass30dUsd} one-time)`)}
              className="mt-7 w-full"
            >
              {isPro ? "Active on your account" : "Get 30-Day Pass"}
            </FarnaviPillButton>
          </MagicCard>

          {/* 4. 90-Day Job Hunt Pass (Recommended) */}
          <div className="fnv-pro-card relative flex flex-col justify-between overflow-hidden rounded-[26px] p-6">
            <BorderBeam />
            <div className="relative z-10">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--fnv-forest)] px-3 py-1 text-[10.5px] font-semibold text-[#F8F4EC]">
                <Sparkles className="h-3 w-3" /> Best Value · Zero Auto-Renew
              </span>
              <h2 className="mt-3 fnv-mono text-[11.5px] text-[var(--fnv-sage600)]">
                90-Day Job Hunt Pass
              </h2>
              <div className="mt-3 fnv-serif text-[52px] font-light leading-none">
                ${PLAN_PRICING.pass90dUsd}<span className="fnv-sans text-sm text-[var(--fnv-ink3)]"> one-time</span>
              </div>
              <p className="mt-2 text-xs text-[var(--fnv-ink2)]">
                Full 3-month search · Zero auto-renewal
              </p>
              <ul className="mt-6 space-y-2.5 text-[14px] text-[var(--fnv-ink)]">
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-forest)]" />
                  <span>{PLAN_PRICING.pass90dDays} full days of Pro — ${PASS_90D_MONTHLY_EQUIVALENT_USD}/mo equivalent</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-forest)]" />
                  <span>All {TOTAL_TEMPLATE_COUNT} templates + 1:1 MS Word (.docx) &amp; ZIP</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-forest)]" />
                  <span>Full AI Tailor, Cover Letters, Semantic JD &amp; Copilot</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-forest)]" />
                  <span>One-time payment — zero surprise renewals</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-forest)]" />
                  <span>Protected by our {PLAN_PRICING.refundWindowDays}-day refund policy</span>
                </li>
              </ul>
            </div>
            <FarnaviPillButton
              size="sm"
              disabled={busyPlan !== null || isPro}
              onClick={() => handlePassSelect("pass_90d", `${PLAN_PRICING.pass90dDays}-Day Job Hunt Pass (${PLAN_PRICING.pass90dUsd} one-time)`)}
              className="relative z-10 mt-7 w-full"
            >
              {isPro ? (
                "Active on your account"
              ) : (
                <>
                  Get 90-Day Pass <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </FarnaviPillButton>
          </div>
        </div>

        {/* Trust strip */}
        <div className="mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs sm:text-sm text-[var(--fnv-ink2)]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-4 w-4 text-[var(--fnv-sage600)]" />
            One-time payment on Passes · Zero auto-renewal
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Check className="h-4 w-4 text-[var(--fnv-sage600)]" />
            1-click cancel on Monthly Pro
          </span>
          <Link
            href="/refund"
            className="underline underline-offset-4 hover:text-[var(--fnv-forest)]"
          >
            Read our 14-day Refund Policy
          </Link>
        </div>

        {/* Comparison Table */}
        <section className="mt-20">
          <div className="text-center">
            <div className="fnv-mono text-[var(--fnv-sage600)]">Full comparison</div>
            <h2 className="mt-3 fnv-serif text-3xl sm:text-5xl font-light">
              Everything included, <em className="text-[var(--fnv-forest)]">nothing hidden</em>.
            </h2>
          </div>

          <div className="fnv-glass2 mt-8 overflow-x-auto rounded-[24px]">
            <table className="w-full min-w-[600px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--fnv-hairline)]">
                  <th className="px-6 py-4 font-semibold text-[var(--fnv-ink)]">Feature</th>
                  <th className="px-6 py-4 text-center font-semibold text-[var(--fnv-ink2)]">
                    Free ($0)
                  </th>
                  <th className="px-6 py-4 text-center font-semibold text-[var(--fnv-forest)]">
                    Pro &amp; Job Hunt Passes
                  </th>
                </tr>
              </thead>
              <tbody>
                {COMPARE_ROWS.map((row) => (
                  <tr
                    key={row.feature}
                    className="border-b border-[var(--fnv-hairline)]/70 last:border-0"
                  >
                    <td className="px-6 py-3.5 text-[var(--fnv-ink)]">{row.feature}</td>
                    <td className="px-6 py-3.5 text-center text-[var(--fnv-ink2)]">
                      {row.free === true ? (
                        <Check className="mx-auto h-4 w-4 text-[var(--fnv-sage600)]" />
                      ) : row.free === false ? (
                        <Minus className="mx-auto h-4 w-4 text-[var(--fnv-ink3)]/60" />
                      ) : (
                        <span className="text-xs font-medium">{row.free}</span>
                      )}
                    </td>
                    <td className="px-6 py-3.5 text-center font-medium text-[var(--fnv-forest)]">
                      {row.pro === true ? (
                        <Check className="mx-auto h-4 w-4 text-[var(--fnv-forest)]" />
                      ) : (
                        <span className="text-xs font-semibold">{row.pro}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Pricing FAQ */}
        <section className="mx-auto mt-20 max-w-[820px]">
          <h2 className="text-center fnv-serif text-3xl sm:text-5xl font-light">
            Billing questions, <em className="text-[var(--fnv-forest)]">answered</em>.
          </h2>
          <Accordion type="single" collapsible defaultValue="pfaq-0" className="mt-8">
            {PRICING_FAQS.map((item, i) => (
              <AccordionItem
                key={item.q}
                value={`pfaq-${i}`}
                className="border-b border-[var(--fnv-hairline)]"
              >
                <AccordionTrigger className="py-5 text-left text-[16px] sm:text-[17px] font-medium text-[var(--fnv-ink)] hover:no-underline hover:text-[var(--fnv-forest)]">
                  {item.q}
                </AccordionTrigger>
                <AccordionContent className="pb-5 text-[15px] leading-[1.6] text-[var(--fnv-ink2)]">
                  {item.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </section>
      </main>

      <MarketingFooter variant="compact" />

      <FarnaviPaywallModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        mode="checkout_pending"
        selectedPlanLabel={selectedPlanLabel}
      />
    </div>
  );
}