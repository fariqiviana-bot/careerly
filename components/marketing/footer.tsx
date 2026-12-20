"use client";

import React from "react";
import Link from "next/link";
import { FarnaviLogo } from "@/components/farnavi-logo";
import Image from "next/image";
import { ArrowRight } from "lucide-react";
import { useStore } from "@/lib/store";
import { FarnaviPillButton } from "@/components/ds/primitives";
import { TornLayer } from "@/components/marketing/torn-edge";

function FooterDock() {
  return (
    <div
      className="relative z-10 mx-3 sm:mx-6 rounded-[24px] border border-white/20 px-6 py-8 sm:px-10 sm:py-9 text-[#F3EFE6]"
      style={{
        background: "linear-gradient(180deg, rgba(34,53,42,0.54), rgba(34,53,42,0.72))",
        backdropFilter: "blur(16px) saturate(1.3)",
        WebkitBackdropFilter: "blur(16px) saturate(1.3)",
      }}
    >
      <div className="grid grid-cols-2 gap-8 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
        <div className="col-span-2 md:col-span-1">
          <Link href="/" aria-label="Farnavi Home" className="inline-flex items-center">
            <FarnaviLogo variant="full" tone="light" className="h-[78px]" />
          </Link>
          <p className="mt-3.5 max-w-[280px] text-sm leading-[1.6] text-[#F3EFE6]/78">
            Honest AI resumes for people building careers across borders.
          </p>
          <p className="mt-4 text-xs text-[#F3EFE6]/55">
            © {new Date().getFullYear()} FARNAVI · All rights reserved.
          </p>
        </div>

        <div>
          <h6 className="fnv-mono mb-3.5 text-[10.5px] tracking-[0.14em] text-[#F3EFE6]/65">Product</h6>
          <ul className="space-y-2.5 text-sm">
            <li><Link href="/documents" className="text-[#F3EFE6] hover:text-white transition-colors">Resume builder</Link></li>
            <li><Link href="/checker" className="text-[#F3EFE6] hover:text-white transition-colors">ATS check</Link></li>
            <li><Link href="/checker" className="text-[#F3EFE6] hover:text-white transition-colors">Tailor to job</Link></li>
            <li><Link href="/tracker" className="text-[#F3EFE6] hover:text-white transition-colors">Job tracker</Link></li>
          </ul>
        </div>

        <div>
          <h6 className="fnv-mono mb-3.5 text-[10.5px] tracking-[0.14em] text-[#F3EFE6]/65">Resources</h6>
          <ul className="space-y-2.5 text-sm">
            <li><Link href="/templates" className="text-[#F3EFE6] hover:text-white transition-colors">Templates</Link></li>
            <li><Link href="/compare" className="text-[#F3EFE6] hover:text-white transition-colors">Compare</Link></li>
            <li><Link href="/proof" className="text-[#F3EFE6] hover:text-white transition-colors">Technical proof</Link></li>
            <li><Link href="/help" className="text-[#F3EFE6] hover:text-white transition-colors">Help center</Link></li>
          </ul>
        </div>

        <div>
          <h6 className="fnv-mono mb-3.5 text-[10.5px] tracking-[0.14em] text-[#F3EFE6]/65">Company</h6>
          <ul className="space-y-2.5 text-sm">
            <li><Link href="/pricing" className="text-[#F3EFE6] hover:text-white transition-colors">Pricing</Link></li>
            <li><Link href="/privacy" className="text-[#F3EFE6] hover:text-white transition-colors">Privacy</Link></li>
            <li><Link href="/terms" className="text-[#F3EFE6] hover:text-white transition-colors">Terms</Link></li>
            <li><Link href="/refund" className="text-[#F3EFE6] hover:text-white transition-colors">Refund policy</Link></li>
          </ul>
        </div>
      </div>
    </div>
  );
}

export function MarketingFooter({ variant = "torn" }: { variant?: "torn" | "compact" }) {
  const { authenticated } = useStore();
  const primaryHref = authenticated ? "/documents" : "/login?mode=register";

  if (variant === "compact") {
    return (
      <footer className="mt-16 pb-6 pt-4">
        <div className="mx-auto max-w-[1260px]">
          <FooterDock />
        </div>
      </footer>
    );
  }

  return (
    <footer className="px-2.5 pb-3 sm:px-4 sm:pb-4">
      <section className="relative w-full overflow-hidden rounded-[26px] sm:rounded-[30px] bg-[#F4EEE2] pt-16 pb-5 sm:pt-20 sm:pb-6">
        {/* Botanical meadow revealed below torn paper */}
        <div className="pointer-events-none absolute inset-0">
          <Image
            src="/marketing/growth.webp"
            alt=""
            fill
            sizes="(max-width: 1440px) 100vw, 1412px"
            className="object-cover object-bottom"
          />
        </div>

        {/* Torn warm ivory top sheet */}
        <TornLayer
          variant="footer"
          topClassName="pointer-events-none absolute inset-0 fnv-grain"
          topStyle={{ background: "linear-gradient(180deg, #F8F4EC 0%, #F1E7DA 100%)" }}
        />

        {/* Exact v9 Final CTA */}
        <div className="relative z-10 mx-auto max-w-4xl px-5 text-center pb-28 sm:pb-44 md:pb-52">
          <div className="fnv-mono text-[var(--fnv-sage600)]">Ready when you are</div>
          <h2 className="mt-4 fnv-serif text-4xl sm:text-6xl md:text-[74px] font-light leading-[1.03] tracking-[-0.025em] text-[var(--fnv-ink)]">
            Your next step can be <em className="text-[var(--fnv-forest)]">a small one</em>.
          </h2>
          <p className="mx-auto mt-4 max-w-lg text-[16px] sm:text-[19px] leading-[1.55] text-[var(--fnv-ink2)]">
            Start your resume today. Sage will be there for the next one too.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <FarnaviPillButton href={primaryHref} size="lg">
              <span>{authenticated ? "Open my workspace" : "Build my resume, free"}</span>
              <ArrowRight className="h-4 w-4" />
            </FarnaviPillButton>
            <FarnaviPillButton href="/checker" variant="ghost" size="lg">
              Check my resume
            </FarnaviPillButton>
          </div>
        </div>

        {/* Lighter translucent sage footer dock */}
        <FooterDock />
      </section>
    </footer>
  );
}