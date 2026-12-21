"use client";

import React from "react";
import Link from "next/link";
import { ArrowRight, Check, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MagicCard, BorderBeam } from "@/components/magicui";
import type { PaywallErrorInfo } from "@/lib/api/entitlements-client";
import {
  FREE_TEMPLATE_COUNT,
  PDF_WATERMARK_ON_FREE_TEMPLATES,
  PLAN_PRICING,
  TOTAL_TEMPLATE_COUNT,
} from "@/lib/billing/plan-policy";

export interface FarnaviPillButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "ghost" | "outline";
  size?: "sm" | "md" | "lg";
  href?: string;
}

export function FarnaviPillButton({
  variant = "primary",
  size = "md",
  href,
  className,
  children,
  ...props
}: FarnaviPillButtonProps) {
  const sizeClass =
    size === "sm"
      ? "h-10 px-5 text-sm"
      : size === "lg"
        ? "h-[54px] px-7 text-[15px] md:text-base"
        : "h-11 px-6 text-sm md:text-[15px]";

  const variantClass =
    variant === "primary"
      ? "fnv-btn-primary font-semibold tracking-[-0.01em]"
      : variant === "ghost"
        ? "fnv-btn-ghost font-semibold tracking-[-0.01em]"
        : "border border-[var(--fnv-hairline)] bg-[var(--fnv-paper)] text-[var(--fnv-ink)] hover:border-[var(--fnv-sage400)] hover:bg-[var(--fnv-sage50)] font-medium transition-colors";

  const classes = cn(
    "inline-flex items-center justify-center gap-2 rounded-full whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--fnv-sage600)] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-55 cursor-pointer",
    sizeClass,
    variantClass,
    className
  );

  if (href) {
    return (
      <Link href={href} className={classes}>
        {children}
      </Link>
    );
  }

  return (
    <button type={props.type || "button"} className={classes} {...props}>
      {children}
    </button>
  );
}

export function FarnaviTag({
  tone = "sage",
  className,
  children,
}: {
  tone?: "sage" | "forest" | "peach" | "paper";
  className?: string;
  children: React.ReactNode;
}) {
  const tones: Record<string, string> = {
    sage: "bg-[var(--fnv-sage100)] text-[var(--fnv-forest)] border-transparent",
    forest: "bg-[var(--fnv-forest)] text-[#F8F4EC] border-transparent",
    peach: "bg-[var(--fnv-peach50)] text-[var(--fnv-clay)] border border-[var(--fnv-peach400)]/60",
    paper: "bg-[var(--fnv-paper)] text-[var(--fnv-ink2)] border border-[var(--fnv-hairline)]",
  };
  return (
    <Badge
      className={cn(
        "rounded-full px-3 py-1 text-[11px] font-semibold tracking-wide shadow-none hover:bg-inherit",
        tones[tone],
        className
      )}
    >
      {children}
    </Badge>
  );
}

export function FarnaviSurfaceCard({
  elevated = false,
  spotlight = false,
  highlight = false,
  className,
  children,
}: {
  elevated?: boolean;
  spotlight?: boolean;
  highlight?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const baseClass = cn(
    "relative rounded-[24px] p-6",
    highlight
      ? "fnv-pro-card"
      : elevated
        ? "fnv-glass2"
        : "border border-[var(--fnv-hairline)] bg-[var(--fnv-paper)]",
    className
  );

  if (spotlight) {
    return (
      <MagicCard className={cn("border-0 bg-transparent", baseClass)}>
        {highlight && <BorderBeam />}
        <div className="relative z-10">{children}</div>
      </MagicCard>
    );
  }

  return (
    <div className={baseClass}>
      {highlight && <BorderBeam />}
      {children}
    </div>
  );
}

export function FarnaviCardSkeleton({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cn("rounded-[22px] border border-[var(--fnv-hairline)] bg-[var(--fnv-paper)] p-6 space-y-3", className)}>
      <Skeleton className="h-4 w-24 rounded-full bg-[var(--fnv-linen)]" />
      <Skeleton className="h-7 w-40 rounded-lg bg-[var(--fnv-linen)]" />
      <div className="space-y-2 pt-2">
        {Array.from({ length: lines }).map((_, idx) => (
          <Skeleton key={idx} className="h-3.5 w-full rounded bg-[var(--fnv-sage50)]" />
        ))}
      </div>
    </div>
  );
}

export const ICON_STROKE_WIDTH = 1.5;

export interface UiIconProps extends React.SVGProps<SVGSVGElement> {
  icon: React.ComponentType<{ className?: string; strokeWidth?: number; "aria-hidden"?: React.AriaAttributes["aria-hidden"] }>;
  strokeWidth?: number;
}

export function UiIcon({ icon: Icon, strokeWidth = ICON_STROKE_WIDTH, className, "aria-hidden": ariaHidden = true }: UiIconProps) {
  return <Icon className={className} strokeWidth={strokeWidth} aria-hidden={ariaHidden} />;
}

export function UiMicroToken({ className, children, ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return (
    <span className={cn("ui-micro-token", className)} {...props}>
      {children}
    </span>
  );
}
export interface FarnaviPaywallModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  paywall?: PaywallErrorInfo | null;
  selectedPlanLabel?: string | null;
  mode?: "paywall" | "checkout_pending";
}

/**
 * Unified calm Upgrade / Paywall modal (handles 403 PAYWALL_FEATURE_LOCKED,
 * 403 PAYWALL_LIMIT_REACHED, and MoR checkout-pending states without raw errors).
 * All prices, pass durations, and free template limits are sourced from
 * lib/billing/plan-policy.ts so modal copy never drifts from backend policy.
 */
export function FarnaviPaywallModal({
  open,
  onOpenChange,
  paywall,
  selectedPlanLabel,
  mode = "paywall",
}: FarnaviPaywallModalProps) {
  const isCheckoutPending = mode === "checkout_pending";

  const title = isCheckoutPending
    ? `${selectedPlanLabel || "Pro & Job Hunt Pass"} checkout is opening soon`
    : paywall?.code === "PAYWALL_LIMIT_REACHED"
      ? "You reached your Free plan limit"
      : "Unlock Pro tools & 1:1 MS Word export";

  const defaultDescription = PDF_WATERMARK_ON_FREE_TEMPLATES
    ? `Real PDF with no credit card on ${FREE_TEMPLATE_COUNT} ATS templates anytime, or upgrade for 1:1 Word DOCX, all ${TOTAL_TEMPLATE_COUNT} templates, and full AI tailoring.`
    : `Real PDF with no credit card on ${FREE_TEMPLATE_COUNT} ATS templates (watermark-free), or upgrade for 1:1 Word DOCX, all ${TOTAL_TEMPLATE_COUNT} templates, and full AI tailoring.`;

  const description = isCheckoutPending
    ? "We are finalizing our Merchant of Record checkout for transparent global payments — one-time Passes that never auto-renew and zero surprise charges."
    : paywall?.reason || defaultDescription;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="farnavi-paywall-modal" className="fnv-ds max-w-lg rounded-[26px] border border-[var(--fnv-hairline)] bg-[var(--fnv-paper)] p-6 sm:p-7 text-[var(--fnv-ink)]">
        <DialogHeader className="space-y-2 text-left">
          <div className="inline-flex w-fit items-center gap-2 rounded-full bg-[var(--fnv-sage100)] px-3 py-1 text-[11px] font-semibold text-[var(--fnv-forest)]">
            {isCheckoutPending ? <Sparkles className="h-3.5 w-3.5" strokeWidth={ICON_STROKE_WIDTH} /> : <Lock className="h-3.5 w-3.5" strokeWidth={ICON_STROKE_WIDTH} />}
            <span>{isCheckoutPending ? "Transparent Global Billing" : "Farnavi Pro & Job Hunt Passes"}</span>
          </div>
          <DialogTitle className="fnv-serif text-2xl sm:text-[28px] font-normal leading-tight text-[var(--fnv-ink)]">
            {title}
          </DialogTitle>
          <DialogDescription className="text-sm leading-relaxed text-[var(--fnv-ink2)]">
            {description}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2 rounded-2xl border border-[var(--fnv-sage200)] bg-[var(--fnv-sage50)]/70 p-4">
          <div className="fnv-mono text-[10px] text-[var(--fnv-sage600)]">
            One-time Passes · Never auto-renews
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="rounded-xl bg-[var(--fnv-paper)] p-3 border border-[var(--fnv-hairline)]">
              <div className="text-xs font-medium text-[var(--fnv-ink2)]">Monthly Pro</div>
              <div className="fnv-serif ui-tnum text-xl mt-0.5 tabular-nums">${PLAN_PRICING.monthlyProUsd}<span className="fnv-sans text-xs text-[var(--fnv-ink3)]">/mo</span></div>
              <div className="text-[11px] text-[var(--fnv-ink3)] mt-0.5">1-click cancel</div>
            </div>
            <div className="rounded-xl bg-[var(--fnv-paper)] p-3 border border-[var(--fnv-hairline)]">
              <div className="ui-tnum text-xs font-medium tabular-nums text-[var(--fnv-ink2)]">{PLAN_PRICING.pass30dDays}-Day Pass</div>
              <div className="fnv-serif ui-tnum text-xl mt-0.5 tabular-nums">${PLAN_PRICING.pass30dUsd}</div>
              <div className="text-[11px] text-[var(--fnv-ink3)] mt-0.5">One-time · Never auto-renews</div>
            </div>
            <div className="rounded-xl bg-[var(--fnv-paper)] p-3 border-2 border-[var(--fnv-sage400)]">
              <div className="text-[10px] font-semibold text-[var(--fnv-forest)]">Best Value</div>
              <div className="ui-tnum text-xs font-medium tabular-nums text-[var(--fnv-ink)]">{PLAN_PRICING.pass90dDays}-Day Pass</div>
              <div className="fnv-serif ui-tnum text-xl mt-0.5 tabular-nums">${PLAN_PRICING.pass90dUsd}</div>
              <div className="text-[11px] text-[var(--fnv-ink3)] mt-0.5">One-time · Never auto-renews</div>
            </div>
          </div>
          <ul className="mt-3 space-y-1.5 text-xs text-[var(--fnv-ink2)]">
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 text-[var(--fnv-sage600)]" />
              <span>True 1:1 MS Word (.docx) + Vector PDF + ZIP bundle export</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 text-[var(--fnv-sage600)]" />
              <span className="ui-tnum tabular-nums">All {TOTAL_TEMPLATE_COUNT} recruiter-tested templates + unlimited resumes &amp; cover letters</span>
            </li>
            <li className="flex items-center gap-2">
              <Check className="h-3.5 w-3.5 shrink-0 text-[var(--fnv-sage600)]" />
              <span>Honest AI Tailor, Copilot, Semantic JD match &amp; Version History restore</span>
            </li>
          </ul>
        </div>

        <DialogFooter className="mt-3 flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-1.5 text-xs text-[var(--fnv-ink3)]">
            <ShieldCheck className="h-4 w-4 text-[var(--fnv-sage600)]" />
            <span className="ui-tnum tabular-nums">Real PDF with no credit card on {FREE_TEMPLATE_COUNT} ATS templates</span>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              className="rounded-full border-[var(--fnv-hairline)] text-[var(--fnv-ink)]"
              onClick={() => onOpenChange(false)}
            >
              Continue on Free
            </Button>
            {!isCheckoutPending && (
              <FarnaviPillButton
                href={paywall?.upgradeUrl || "/pricing"}
                size="sm"
                onClick={() => onOpenChange(false)}
              >
                See plans <ArrowRight className="h-3.5 w-3.5" />
              </FarnaviPillButton>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}