"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Lock,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { MarketingFooter } from "@/components/marketing/footer";
import { TornLayer } from "@/components/marketing/torn-edge";
import { FarnaviPillButton, FarnaviTag } from "@/components/ds/primitives";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

interface ShowcaseTemplate {
  seriesId: string;
  name: string;
  subtitle: string;
  tier: "free" | "pro";
  previewSrc: string;
}

const LOCKED_TEMPLATES: ShowcaseTemplate[] = [
  {
    seriesId: "11",
    name: "Series 11 · Ivy League",
    subtitle: "Classic single-column · Free clean PDF",
    tier: "free",
    previewSrc: "/templates/11/preview-resume-1p-a4.png",
  },
  {
    seriesId: "12",
    name: "Series 12 · Single Column",
    subtitle: "Crisp ATS layout · Free clean PDF",
    tier: "free",
    previewSrc: "/templates/12/preview-resume-1p-a4.png",
  },
  {
    seriesId: "14",
    name: "Series 14 · Minimal",
    subtitle: "Editorial calm · Free clean PDF",
    tier: "free",
    previewSrc: "/templates/14/preview-resume-1p-a4.png",
  },
  {
    seriesId: "2",
    name: "Series 2 · Executive",
    subtitle: "Leadership framing · Pro Export",
    tier: "pro",
    previewSrc: "/templates/2/preview-resume-1p-a4.png",
  },
  {
    seriesId: "3",
    name: "Series 3 · Elegant",
    subtitle: "Refined serif contrast · Pro Export",
    tier: "pro",
    previewSrc: "/templates/3/preview-resume-1p-a4.png",
  },
  {
    seriesId: "4",
    name: "Series 4 · Double Column",
    subtitle: "Structured two-column · Pro Export",
    tier: "pro",
    previewSrc: "/templates/4/preview-resume-1p-a4.png",
  },
  {
    seriesId: "22",
    name: "Series 22 · Photo Column",
    subtitle: "Portrait sidebar · Pro Export",
    tier: "pro",
    previewSrc: "/templates/22/preview-resume-1p-a4.png",
  },
  {
    seriesId: "24",
    name: "Series 24 · Healthcare / Modern",
    subtitle: "Clinical & modern roles · Pro Export",
    tier: "pro",
    previewSrc: "/templates/24/preview-resume-1p-a4.png",
  },
];

const FAQS = [
  {
    q: "Will the AI make things up on my resume?",
    a: "Never. Every bullet rewrite and tailoring suggestion is grounded in your real source entries and shown in a clear side-by-side diff. Nothing changes until you explicitly accept it.",
  },
  {
    q: "Is the Free plan genuinely free without a watermark trap?",
    a: "Yes. Free includes 1 active resume, 1 active cover letter, unlimited rule-based ATS checks, text Smart Import plus 2 free Vision imports, 5 free AI rewrites, 1 free semantic JD scan, and clean watermark-free Vector PDF downloads on all 3 Free series (Series 11, 12, and 14).",
  },
  {
    q: "What makes Farnavi's MS Word (.docx) export different?",
    a: "Most resume builders export broken Word files that shift margins and columns. Farnavi's 8 locked template series are engineered for true 1:1 visual parity between MS Word (.docx) and Vector PDF in both A4 and US Letter.",
  },
  {
    q: "Do the 30-Day and 90-Day Job Hunt Passes auto-renew?",
    a: "No. Both Job Hunt Passes are single one-time payments with zero auto-renewal and no surprise charges. If you prefer a subscription, Monthly Pro ($12/mo) includes 1-click cancellation.",
  },
  {
    q: "Can I preview all 8 templates before upgrading?",
    a: "Yes. All 8 templates are completely open in the live Studio editor and preview. The 5 Pro series only lock at Export and Share time, and you can switch to any of the 3 Free series anytime.",
  },
  {
    q: "How do you protect my resume data?",
    a: "Your workspace is isolated per account with HttpOnly encrypted sessions. We never sell or share your resume with recruiters, and you can export or permanently erase your account data anytime from Settings.",
  },
];

export function LandingPage() {
  const { authenticated } = useStore();
  const [activeTpl, setActiveTpl] = useState(1); // Series 12 centered by default

  const startHref = authenticated ? "/documents" : "/login?mode=register";
  const count = LOCKED_TEMPLATES.length;

  const shiftTemplate = (delta: number) => {
    setActiveTpl((prev) => (prev + delta + count) % count);
  };

  const getOffsetIndex = (offset: number) => (activeTpl + offset + count) % count;
  const visibleSlots = [-2, -1, 0, 1, 2];

  return (
    <div className="w-full overflow-x-clip">
      {/* =====================================================================
          SECTION 1: HERO (Torn watercolor sky over botanical desk + Studio UI)
         ===================================================================== */}
      <div className="px-2.5 pt-2.5 sm:px-3.5 sm:pt-3.5">
        <section className="relative mx-auto max-w-[1412px] overflow-hidden rounded-[26px] sm:rounded-[30px] bg-[#cfdccb] pb-12 sm:pb-16 lg:min-h-[1160px]">
          {/* Underlying desk garden image revealed below the torn edge */}
          <div className="pointer-events-none absolute inset-0 bg-[#F4EEE2]">
            <Image
              src="/marketing/desk.webp"
              alt=""
              fill
              sizes="(max-width: 1440px) 100vw, 1412px"
              className="object-cover object-bottom"
            />
          </div>

          {/* Torn paper sky layer */}
          <TornLayer
            variant="hero"
            topClassName="pointer-events-none absolute inset-0 fnv-grain"
          >
            <Image
              src="/marketing/sky.webp"
              alt=""
              fill
              priority
              sizes="(max-width: 1440px) 100vw, 1412px"
              className="object-cover object-top"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  "linear-gradient(180deg, rgba(248,244,236,0) 0%, rgba(248,244,236,0.16) 42%, rgba(248,244,236,0) 74%)",
              }}
            />
          </TornLayer>

          {/* Floating Glass Navbar */}
          <MarketingNavbar variant="hero" />

          {/* Hero Copy */}
          <div className="relative z-10 mx-auto max-w-4xl px-5 pt-28 sm:pt-36 text-center">
            <div className="fnv-glass mx-auto inline-flex flex-wrap items-center justify-center gap-2.5 rounded-full py-1.5 pl-1.5 pr-4 text-[12.5px] sm:text-[13.5px] font-medium text-[var(--fnv-ink2)]">
              <span className="rounded-full bg-[var(--fnv-forest)] px-2.5 py-1 text-[10.5px] font-semibold tracking-[0.06em] text-white">
                NEW
              </span>
              <span>Honest AI tailoring — it never invents your experience</span>
            </div>

            <h1 className="mt-6 fnv-serif text-[44px] sm:text-[68px] lg:text-[84px] font-light leading-[1.01] tracking-[-0.025em] text-[var(--fnv-ink)]">
              Your story, tailored
              <br />
              to <em className="font-light text-[var(--fnv-forest)]">every</em>{" "}
              <span className="fnv-sans font-semibold tracking-[-0.05em] text-[39px] sm:text-[60px] lg:text-[74px]">
                job.
              </span>
            </h1>

            <p className="mx-auto mt-5 max-w-[640px] text-[16px] sm:text-[19px] leading-[1.55] text-[var(--fnv-ink2)]">
              Build an ATS-ready resume with true 1:1 MS Word &amp; Vector PDF parity, tailor it to
              any job description in one click, and pay transparently with zero auto-renewal traps.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
              <FarnaviPillButton href={startHref} size="lg">
                <span>{authenticated ? "Open my workspace" : "Build my resume — free"}</span>
                <ArrowRight className="h-4 w-4" />
              </FarnaviPillButton>
              <FarnaviPillButton href="/checker" variant="ghost" size="lg">
                Check my ATS score
              </FarnaviPillButton>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13px] sm:text-[13.5px] text-[var(--fnv-ink2)]">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[var(--fnv-sage600)]" />
                No credit card required
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[var(--fnv-sage600)]" />
                Clean PDF free · 1:1 Word DOCX on Pro
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[var(--fnv-sage600)]" />
                8 locked recruiter-tested series
              </span>
            </div>
          </div>

          {/* Interactive Product Preview Window + Floating Editorial Cards */}
          <div className="relative z-10 mx-auto mt-10 sm:mt-14 max-w-[1320px] px-3 sm:px-6">
            {/* Left Floating Cards (Desktop) */}
            <div className="hidden xl:block">
              <div className="fnv-glass2 absolute left-4 top-24 z-20 w-[206px] rounded-[16px] p-3.5">
                <div className="fnv-mono text-[10px] text-[var(--fnv-ink3)]">ATS readability</div>
                <div className="mt-1.5 flex items-baseline gap-1.5">
                  <span className="fnv-serif text-[40px] leading-none text-[var(--fnv-ink)]">96</span>
                  <span className="text-xs text-[var(--fnv-ink3)]">/ 100</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#e7e1d4]">
                  <div
                    className="h-full w-[96%] rounded-full"
                    style={{ background: "linear-gradient(90deg, var(--fnv-sage400), var(--fnv-forest))" }}
                  />
                </div>
                <div className="mt-2 text-[11.5px] font-semibold text-[var(--fnv-sage600)]">
                  Parsed cleanly by Workday &amp; Greenhouse
                </div>
              </div>

              <div className="fnv-glass2 absolute left-7 top-[292px] z-20 flex w-[232px] items-start gap-2.5 rounded-[16px] p-3 text-[12.5px] leading-[1.4]">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[9px] bg-[var(--fnv-peach200)] text-sm text-[var(--fnv-ink)]">
                  ✦
                </span>
                <div>
                  <b className="font-semibold text-[var(--fnv-ink)]">Quantified 3 bullets</b>
                  <p className="text-[var(--fnv-ink3)]">Using only numbers you gave us.</p>
                </div>
              </div>
            </div>

            {/* Right Floating Promise Note & Sprig (Desktop) */}
            <div className="hidden xl:block">
              <div className="fnv-glass2 absolute right-5 top-12 z-20 w-[196px] rotate-[3deg] rounded-[16px] px-4 py-4">
                <div className="fnv-mono text-[10px] text-[var(--fnv-clay)]">Our promise</div>
                <div className="mt-2 fnv-serif text-[20px] italic leading-[1.2] text-[var(--fnv-ink)]">
                  No invented experience.{" "}
                  <span className="text-[var(--fnv-forest)]">Ever.</span>
                </div>
              </div>

              <Image
                src="/marketing/sprig.webp"
                alt=""
                width={260}
                height={129}
                className="pointer-events-none absolute -right-4 bottom-[-34px] z-20 w-[240px] -rotate-[14deg] drop-shadow-[0_8px_10px_rgba(30,45,35,0.18)]"
              />
            </div>

            {/* Main Frosted Studio Window */}
            <div className="fnv-glass relative mx-auto w-full max-w-[968px] rounded-[22px] p-2.5">
              {/* Top Window Bar */}
              <div className="flex h-10 items-center gap-2 px-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#E9A58A]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#E8CE8E]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#A9C2A3]" />
                <div className="mx-auto hidden sm:flex items-center gap-1 rounded-full bg-white/60 p-1 text-xs font-medium text-[var(--fnv-ink2)]">
                  <span className="px-3 py-1 rounded-full">Write</span>
                  <span className="px-3 py-1 rounded-full">Design</span>
                  <span className="px-3 py-1 rounded-full">Check</span>
                  <span className="px-3 py-1 rounded-full bg-white text-[var(--fnv-ink)] shadow-xs">
                    Tailor
                  </span>
                </div>
                <span className="ml-auto sm:ml-0 fnv-mono text-[10px] text-[var(--fnv-ink3)]">
                  Saved · v12
                </span>
              </div>

              {/* 3-Column Studio Body */}
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-[164px_1fr_276px]">
                {/* Left Sidebar */}
                <div className="hidden md:block rounded-[14px] bg-[var(--fnv-paper)]/85 p-3.5">
                  <div className="fnv-mono mb-2.5 pl-2 text-[10px] text-[var(--fnv-ink3)]">
                    Sections
                  </div>
                  {[
                    { label: "Profile", active: false },
                    { label: "Experience", active: true },
                    { label: "Education", active: false },
                    { label: "Skills", active: false },
                    { label: "Projects", active: false },
                    { label: "Languages", active: false },
                  ].map((item) => (
                    <div
                      key={item.label}
                      className={cn(
                        "flex items-center gap-2.5 rounded-[9px] px-2.5 py-2 text-[13px]",
                        item.active
                          ? "bg-[var(--fnv-sage100)] font-semibold text-[var(--fnv-ink)]"
                          : "text-[var(--fnv-ink2)]"
                      )}
                    >
                      <span
                        className={cn(
                          "h-4 w-4 rounded-[5px]",
                          item.active ? "bg-[var(--fnv-sage400)]" : "bg-[var(--fnv-sage200)]"
                        )}
                      />
                      {item.label}
                    </div>
                  ))}
                  <div className="mt-1 px-2.5 py-2 text-[12.5px] font-medium text-[var(--fnv-sage600)]">
                    + Add section
                  </div>
                </div>

                {/* Center A4 Document Stage */}
                <div className="relative flex justify-center overflow-hidden rounded-[14px] bg-gradient-to-b from-[#EDE6D8] to-[#E6DECE] px-4 pt-5 pb-6 md:pb-0">
                  <div className="w-full max-w-[380px] rounded-[4px] bg-[var(--fnv-paper)] p-6 text-[9px] sm:text-[9.5px] leading-[1.5] text-[#333] shadow-[0_18px_40px_-16px_rgba(50,40,30,0.35)]">
                    <div className="fnv-serif text-[22px] leading-tight text-[var(--fnv-ink)]">
                      Lena Moradi
                    </div>
                    <div className="mt-0.5 text-[9.5px] font-semibold tracking-[0.04em] text-[var(--fnv-sage600)]">
                      PRODUCT DESIGNER
                    </div>
                    <div className="mt-1 text-[8px] text-[#888]">
                      Berlin · lena.moradi@mail.com · linkedin.com/in/lenamoradi
                    </div>

                    <div className="fnv-mono mt-3.5 mb-1.5 border-b border-[#e6e0d4] pb-0.5 text-[7.5px] tracking-[0.14em] text-[var(--fnv-sage600)]">
                      EXPERIENCE
                    </div>
                    <div className="flex justify-between text-[9px] font-semibold text-[#222]">
                      <span>Senior Product Designer, Tapsi</span>
                      <span className="font-normal text-[#999]">2022 — now</span>
                    </div>
                    <ul className="mt-1 list-disc space-y-1 pl-3.5">
                      <li>
                        Led the redesign of rider onboarding,{" "}
                        <span className="fnv-ok">increasing activation by 18%</span> in two quarters.
                      </li>
                      <li>
                        Built a <span className="fnv-hl">design system</span> used by 6 squads across
                        web and mobile.
                      </li>
                      <li>
                        Ran 40+ usability sessions; turned findings into a shared research library.
                      </li>
                    </ul>

                    <div className="mt-2.5 flex justify-between text-[9px] font-semibold text-[#222]">
                      <span>Product Designer, Digikala</span>
                      <span className="font-normal text-[#999]">2019 — 2022</span>
                    </div>
                    <ul className="mt-1 list-disc space-y-1 pl-3.5">
                      <li>Shipped checkout improvements that cut drop-off by 11%.</li>
                      <li>
                        Partnered with data science on <span className="fnv-hl">A/B testing</span>{" "}
                        for search.
                      </li>
                    </ul>

                    <div className="fnv-mono mt-3 mb-1 border-b border-[#e6e0d4] pb-0.5 text-[7.5px] tracking-[0.14em] text-[var(--fnv-sage600)]">
                      SKILLS
                    </div>
                    <div>Figma · Prototyping · User research · Design systems · HTML/CSS</div>
                  </div>

                  {/* Magnifying Lens Overlay (lg+) */}
                  <div
                    aria-hidden
                    className="pointer-events-none hidden lg:grid absolute left-10 bottom-6 z-20 h-[184px] w-[184px] place-items-center overflow-hidden rounded-full border-[6px] border-white/85 bg-[#FFFDF8]/94 shadow-[0_0_0_1.5px_rgba(46,70,54,0.25),0_26px_44px_-16px_rgba(30,45,35,0.48)]"
                  >
                    <div className="px-5 text-[15px] leading-[1.42] text-[#2a2a2a]">
                      Led the redesign of rider onboarding,{" "}
                      <span className="fnv-ok">increasing activation by 18%</span>
                    </div>
                  </div>
                </div>

                {/* Right AI Tailor Panel */}
                <div className="rounded-[14px] bg-[var(--fnv-paper)]/88 p-4 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-[13px] font-semibold text-[var(--fnv-ink)]">
                      <span>Tailor to job</span>
                      <span className="fnv-mono text-[9.5px] text-[var(--fnv-sage600)]">
                        AI · Honest mode
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-center gap-2.5 rounded-[12px] border border-[#eee7da] bg-white p-2.5">
                      <div className="grid h-8 w-8 shrink-0 place-items-center rounded-[9px] bg-[#1DB954] text-sm font-bold text-white">
                        S
                      </div>
                      <div className="min-w-0 text-[12px] leading-tight">
                        <div className="truncate font-semibold text-[var(--fnv-ink)]">
                          Senior Product Designer
                        </div>
                        <div className="truncate text-[var(--fnv-ink3)]">
                          Spotify · Stockholm · Hybrid
                        </div>
                      </div>
                    </div>

                    {/* Conic Match Score Ring */}
                    <div
                      className="relative mx-auto mt-4 mb-2 grid h-[108px] w-[108px] place-items-center rounded-full"
                      style={{
                        background:
                          "conic-gradient(var(--fnv-sage600) 0 87%, #E8E1D3 87% 100%)",
                      }}
                    >
                      <div className="absolute inset-[10px] rounded-full bg-[var(--fnv-paper)]" />
                      <div className="relative text-center">
                        <span className="fnv-serif block text-[34px] leading-none text-[var(--fnv-ink)]">
                          87%
                        </span>
                        <span className="text-[10.5px] text-[var(--fnv-ink3)]">match</span>
                      </div>
                    </div>

                    <div className="fnv-mono mt-2 text-[10px] text-[var(--fnv-ink3)]">Keywords</div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <span className="rounded-full bg-[var(--fnv-sage100)] px-2.5 py-1 text-[11px] font-medium text-[var(--fnv-forest)]">
                        design system
                      </span>
                      <span className="rounded-full bg-[var(--fnv-sage100)] px-2.5 py-1 text-[11px] font-medium text-[var(--fnv-forest)]">
                        A/B testing
                      </span>
                      <span className="rounded-full bg-[var(--fnv-sage100)] px-2.5 py-1 text-[11px] font-medium text-[var(--fnv-forest)]">
                        onboarding
                      </span>
                      <span className="rounded-full border border-dashed border-[var(--fnv-peach400)] bg-[var(--fnv-peach50)] px-2.5 py-1 text-[11px] font-medium text-[var(--fnv-clay)]">
                        accessibility
                      </span>
                      <span className="rounded-full border border-dashed border-[var(--fnv-peach400)] bg-[var(--fnv-peach50)] px-2.5 py-1 text-[11px] font-medium text-[var(--fnv-clay)]">
                        mentoring
                      </span>
                    </div>
                  </div>

                  <FarnaviPillButton
                    href={startHref}
                    size="sm"
                    className="mt-4 h-10 w-full text-[13px]"
                  >
                    Apply 4 honest suggestions
                  </FarnaviPillButton>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* =====================================================================
          SECTION 2: 8 LOCKED TEMPLATES SHOWCASE (Real preview thumbnails)
         ===================================================================== */}
      <section id="templates" className="fnv-tpls-bg relative py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-5 text-center">
          <div className="fnv-mono text-[var(--fnv-sage600)]">
            8 locked series · 3 Free clean PDF + 5 Pro
          </div>
          <h2 className="mt-4 fnv-serif text-4xl sm:text-5xl md:text-[58px] font-light leading-[1.04] tracking-[-0.025em]">
            Pick a template. <em className="text-[var(--fnv-forest)]">Grow</em>{" "}
            <span className="fnv-sans font-semibold tracking-[-0.05em] text-[34px] sm:text-[46px] md:text-[52px]">
              from there.
            </span>
          </h2>
          <p className="mx-auto mt-3.5 max-w-xl text-[15.5px] sm:text-[17px] text-[var(--fnv-ink2)]">
            Every series is open in the live editor and engineered for true 1:1 parity between MS
            Word (.docx) and Vector PDF in both A4 and US Letter.
          </p>
        </div>

        {/* Interactive Fanned Carousel */}
        <div className="relative mx-auto mt-12 max-w-[1360px] px-4">
          <button
            type="button"
            aria-label="Previous template"
            onClick={() => shiftTemplate(-1)}
            className="fnv-glass absolute left-3 sm:left-6 top-1/2 z-20 grid h-11 w-11 sm:h-13 sm:w-13 -translate-y-1/2 place-items-center rounded-full text-[var(--fnv-ink)] transition hover:scale-105 cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Next template"
            onClick={() => shiftTemplate(1)}
            className="fnv-glass absolute right-3 sm:right-6 top-1/2 z-20 grid h-11 w-11 sm:h-13 sm:w-13 -translate-y-1/2 place-items-center rounded-full text-[var(--fnv-ink)] transition hover:scale-105 cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          <div className="flex items-center justify-center gap-4 sm:gap-6 py-4">
            {visibleSlots.map((offset) => {
              const idx = getOffsetIndex(offset);
              const tpl = LOCKED_TEMPLATES[idx];
              const isCenter = offset === 0;
              const isOuter = Math.abs(offset) === 2;
              const rotateDeg = offset * 2.2;

              return (
                <div
                  key={`${tpl.seriesId}-${offset}`}
                  onClick={() => !isCenter && setActiveTpl(idx)}
                  className={cn(
                    "relative shrink-0 transition-all duration-300",
                    isOuter && "hidden lg:block",
                    !isCenter && !isOuter && "hidden md:block",
                    isCenter ? "z-10 w-[284px] sm:w-[324px]" : "w-[228px] xl:w-[252px] opacity-85 hover:opacity-100 cursor-pointer"
                  )}
                  style={{
                    transform: isCenter ? undefined : `rotate(${rotateDeg}deg) translateY(${Math.abs(offset) * 14}px)`,
                  }}
                >
                  {isCenter && (
                    <Image
                      src="/marketing/sprig.webp"
                      alt=""
                      width={180}
                      height={89}
                      className="pointer-events-none hidden sm:block absolute -right-12 -top-8 z-20 w-[160px] rotate-[16deg] drop-shadow-[0_8px_10px_rgba(30,45,35,0.16)]"
                    />
                  )}

                  <div
                    className={cn(
                      "relative rounded-[22px] p-2.5 transition-shadow",
                      isCenter
                        ? "bg-white/85 shadow-[0_38px_60px_-26px_rgba(34,53,42,0.48)] ring-[1.5px] ring-[var(--fnv-sage400)]"
                        : "bg-white/55 border border-white/80 shadow-[0_20px_40px_-22px_rgba(40,55,45,0.32)]"
                    )}
                  >
                    {/* Tier pill */}
                    <div className="absolute left-5 top-5 z-10">
                      <FarnaviTag tone={tpl.tier === "free" ? "sage" : "paper"} className="shadow-xs">
                        {tpl.tier === "free" ? (
                          "Free · Clean PDF"
                        ) : (
                          <span className="inline-flex items-center gap-1">
                            <Lock className="h-2.5 w-2.5" /> Pro Export
                          </span>
                        )}
                      </FarnaviTag>
                    </div>

                    <div className="relative aspect-[210/297] w-full overflow-hidden rounded-[12px] bg-[var(--fnv-paper)] border border-[var(--fnv-hairline)]/60">
                      <Image
                        src={tpl.previewSrc}
                        alt={tpl.name}
                        fill
                        sizes={isCenter ? "324px" : "252px"}
                        className="object-cover object-top"
                      />
                    </div>

                    {isCenter && (
                      <div className="absolute inset-x-5 bottom-5 z-10 flex justify-center">
                        <FarnaviPillButton href="/templates" size="sm" className="h-10 px-5 text-[13.5px]">
                          Use this template <ArrowRight className="h-3.5 w-3.5" />
                        </FarnaviPillButton>
                      </div>
                    )}
                  </div>

                  <div className="mt-3.5 text-center">
                    <div className="text-[14px] font-semibold text-[var(--fnv-ink)]">
                      {tpl.name}
                    </div>
                    <div className="text-[12px] text-[var(--fnv-ink3)]">{tpl.subtitle}</div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Pagination Dots */}
          <div className="mt-5 flex items-center justify-center gap-2">
            {LOCKED_TEMPLATES.map((t, i) => (
              <button
                key={t.seriesId}
                type="button"
                aria-label={`Show ${t.name}`}
                onClick={() => setActiveTpl(i)}
                className={cn(
                  "h-2 rounded-full transition-all cursor-pointer",
                  i === activeTpl
                    ? "w-7 bg-[var(--fnv-forest)]"
                    : "w-2 bg-[#CFCABD] hover:bg-[var(--fnv-sage400)]"
                )}
              />
            ))}
          </div>

          {/* 3 Editorial Craft Pillars */}
          <div className="mx-auto mt-14 grid max-w-4xl grid-cols-1 gap-6 sm:grid-cols-3">
            {[
              {
                img: "/marketing/check2.webp",
                text: "Every series parsed cleanly by real ATS software",
              },
              {
                img: "/marketing/swatch2.webp",
                text: "True 1:1 visual parity between MS Word and Vector PDF",
              },
              {
                img: "/marketing/layouts2.webp",
                text: "Single-column, two-column, A4 and US Letter ready",
              },
            ].map((item) => (
              <div
                key={item.text}
                className="flex items-center gap-4 rounded-2xl bg-white/45 p-4 border border-white/75"
              >
                <Image
                  src={item.img}
                  alt=""
                  width={84}
                  height={68}
                  className="h-16 w-20 shrink-0 object-contain"
                />
                <p className="text-[14.5px] leading-[1.42] text-[var(--fnv-ink2)]">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ATS Compatibility Trust Row */}
      <div className="py-10 px-5 text-center">
        <div className="fnv-mono text-[var(--fnv-ink3)]">
          Every template tested against the systems recruiters use
        </div>
        <div className="mx-auto mt-5 flex max-w-4xl flex-wrap items-center justify-center gap-x-10 gap-y-3 text-xl sm:text-2xl text-[#8D948A]">
          <span className="fnv-serif">Workday</span>
          <span className="fnv-sans font-bold tracking-[-0.04em]">Greenhouse</span>
          <span className="fnv-serif">Lever</span>
          <span className="fnv-sans font-bold tracking-[-0.04em]">Ashby</span>
          <span className="fnv-serif">SmartRecruiters</span>
          <span className="fnv-sans font-bold tracking-[-0.04em]">iCIMS</span>
        </div>
      </div>

      {/* =====================================================================
          SECTION 3: HOW IT WORKS (3-Step Editorial Zigzag + Silk Ribbon)
         ===================================================================== */}
      <section id="how-it-works" className="fnv-s2-bg relative overflow-hidden py-20 sm:py-28">
        {/* Continuous silk ribbon backdrop (desktop) */}
        <div
          aria-hidden
          className="pointer-events-none hidden lg:block absolute right-[-8%] top-[160px] z-0 w-[980px] opacity-90"
        >
          <Image
            src="/marketing/ribbon.webp"
            alt=""
            width={827}
            height={768}
            className="w-full h-auto saturate-110 brightness-105 contrast-95 drop-shadow-[0_30px_40px_rgba(60,70,60,0.12)]"
          />
        </div>
        <div
          aria-hidden
          className="pointer-events-none hidden lg:block absolute right-[-6%] top-[1040px] z-0 w-[980px] opacity-85"
          style={{
            WebkitMaskImage: "linear-gradient(180deg, #000 62%, transparent 86%)",
            maskImage: "linear-gradient(180deg, #000 62%, transparent 86%)",
          }}
        >
          <Image
            src="/marketing/ribbon.webp"
            alt=""
            width={827}
            height={768}
            className="w-full h-auto -scale-y-100 saturate-110 brightness-105 contrast-95"
          />
        </div>

        <div className="relative z-10 mx-auto max-w-6xl px-5">
          <div className="mx-auto max-w-2xl text-center">
            <div className="fnv-mono text-[var(--fnv-sage600)]">
              01 — 03 &nbsp;·&nbsp; How Farnavi works
            </div>
            <h2 className="mt-4 fnv-serif text-4xl sm:text-6xl font-light leading-[1.03] tracking-[-0.025em]">
              From blank page
              <br />
              to <em className="text-[var(--fnv-forest)]">shortlisted</em>
              <span className="fnv-sans font-semibold">.</span>
            </h2>
            <p className="mt-4 text-[16px] sm:text-[18px] leading-[1.55] text-[var(--fnv-ink2)]">
              Three calm steps. No broken layouts to wrestle, no robotic AI voice, no paywall
              surprise at download.
            </p>
          </div>

          {/* STEP 1: WRITE & SMART IMPORT */}
          <div className="mt-16 lg:mt-24 grid grid-cols-1 items-center gap-10 lg:grid-cols-2 lg:gap-16">
            <div className="rounded-[26px] bg-[var(--fnv-ivory)]/80 backdrop-blur-xs p-2 sm:p-4 lg:bg-transparent">
              <div className="flex items-center gap-3">
                <span className="grid h-8 w-8 place-items-center rounded-full border border-[var(--fnv-sage400)] fnv-serif text-base text-[var(--fnv-forest)]">
                  1
                </span>
                <span className="fnv-mono text-[var(--fnv-ink3)]">Write &amp; Smart Import</span>
              </div>
              <h3 className="mt-4 fnv-serif text-3xl sm:text-[44px] font-light leading-[1.06] tracking-[-0.02em]">
                Start with what you&apos;ve <em className="text-[var(--fnv-forest)]">already</em>{" "}
                done.
              </h3>
              <p className="mt-4 max-w-[470px] text-[16px] sm:text-[17px] leading-[1.6] text-[var(--fnv-ink2)]">
                Upload an old PDF, a DOCX file, or even a Canva visual resume. Smart Import reads
                text unlimited for free and uses Vision fallback when PDFs have low text quality.
              </p>
              <ul className="mt-5 space-y-2.5 text-[15px] text-[var(--fnv-ink)]">
                <li className="flex items-center gap-2.5">
                  <span className="fnv-tick-dot" />
                  Unlimited text Smart Import + 2 free Vision credits
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="fnv-tick-dot" />
                  Keeps your real words — rewrites only when you ask
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="fnv-tick-dot" />
                  Instant switch across all 8 locked series
                </li>
              </ul>
              <Link
                href={startHref}
                className="mt-6 inline-flex items-center gap-2 border-b-[1.5px] border-[var(--fnv-sage400)] pb-0.5 text-[15px] font-semibold text-[var(--fnv-forest)] hover:text-[var(--fnv-forest2)]"
              >
                Try Smart Import <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="relative min-h-[380px] sm:min-h-[450px] rounded-[28px] p-5 sm:p-7 flex flex-col justify-between gap-4 sm:block">
              <Image
                src="/marketing/pen2.webp"
                alt=""
                width={220}
                height={96}
                className="pointer-events-none hidden sm:block absolute -left-8 -top-14 z-10 w-[210px] -rotate-[6deg]"
              />
              <div className="space-y-3 sm:space-y-4 sm:w-[210px] sm:pt-10 relative z-10">
                <div className="fnv-glass flex items-center gap-3 rounded-[16px] px-4 py-3 text-sm font-semibold">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[var(--fnv-clay)] text-xs font-bold text-white">
                    PDF
                  </span>
                  <div>
                    Canva_CV.pdf
                    <span className="block text-xs font-normal text-[var(--fnv-ink3)]">
                      Vision fallback · parsed
                    </span>
                  </div>
                </div>
                <div className="fnv-glass flex items-center gap-3 rounded-[16px] px-4 py-3 text-sm font-semibold">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[#2B579A] text-xs font-bold text-white">
                    DOCX
                  </span>
                  <div>
                    Resume_2025.docx
                    <span className="block text-xs font-normal text-[var(--fnv-ink3)]">
                      Structured sections
                    </span>
                  </div>
                </div>
                <div className="fnv-glass flex items-center gap-3 rounded-[16px] px-4 py-3 text-sm font-semibold">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[var(--fnv-sage600)] text-sm font-bold text-white">
                    ¶
                  </span>
                  <div>
                    Pasted draft
                    <span className="block text-xs font-normal text-[var(--fnv-ink3)]">
                      Cleanly mapped
                    </span>
                  </div>
                </div>
              </div>

              <div className="sm:absolute sm:right-4 sm:top-10 w-full sm:w-[256px] rounded-[8px] bg-[var(--fnv-paper)] p-5 shadow-[0_26px_50px_-20px_rgba(50,40,30,0.36)] sm:rotate-[2deg] border border-[var(--fnv-hairline)]">
                <div className="flex items-center justify-between">
                  <span className="fnv-serif text-lg">Lena Moradi</span>
                  <span className="rounded-full bg-[var(--fnv-sage100)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--fnv-forest)]">
                    ● 42s
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-3/5 rounded bg-[#ECE6DA]" />
                <div className="fnv-mono mt-4 text-[8px] text-[var(--fnv-sage600)]">EXPERIENCE</div>
                <div className="mt-2 space-y-1.5">
                  <div className="h-1.5 w-full rounded bg-[#ECE6DA]" />
                  <div className="h-1.5 w-5/6 rounded bg-[#ECE6DA]" />
                  <div className="h-1.5 w-11/12 rounded bg-[#ECE6DA]" />
                </div>
                <div className="fnv-mono mt-4 text-[8px] text-[var(--fnv-sage600)]">EDUCATION</div>
                <div className="mt-2 space-y-1.5">
                  <div className="h-1.5 w-4/5 rounded bg-[#ECE6DA]" />
                  <div className="h-1.5 w-3/5 rounded bg-[#ECE6DA]" />
                </div>
                <div className="fnv-mono mt-4 text-[8px] text-[var(--fnv-sage600)]">SKILLS</div>
                <div className="mt-2 space-y-1.5">
                  <div className="h-1.5 w-full rounded bg-[#ECE6DA]" />
                  <div className="h-1.5 w-4/5 rounded bg-[#ECE6DA]" />
                </div>
              </div>

              <Image
                src="/marketing/stack2.webp"
                alt=""
                width={150}
                height={138}
                className="pointer-events-none hidden sm:block absolute left-[42%] -bottom-6 z-10 w-[140px] rotate-[6deg]"
              />
            </div>
          </div>

          {/* STEP 2: CHECK */}
          <div className="mt-20 lg:mt-28 grid grid-cols-1 items-center gap-10 lg:grid-cols-2 lg:gap-16">
            <div className="order-2 lg:order-1 relative min-h-[380px] sm:min-h-[450px] rounded-[28px] p-4 sm:p-6">
              <div className="w-full sm:w-[260px] rounded-[8px] bg-[var(--fnv-paper)] p-5 text-[10.5px] leading-[1.55] text-[#444] shadow-[0_26px_50px_-20px_rgba(50,40,30,0.36)] border border-[var(--fnv-hairline)]">
                <div className="fnv-serif text-xl text-[var(--fnv-ink)]">Lena Moradi</div>
                <div className="text-[10px] font-semibold tracking-[0.06em] text-[var(--fnv-sage600)]">
                  PRODUCT DESIGNER
                </div>
                <p className="mt-3 font-medium text-[var(--fnv-ink)]">
                  Senior Product Designer, Tapsi — 2022–now
                </p>
                <p className="mt-1">
                  • Responsible for{" "}
                  <span className="fnv-hl">onboarding design and many other tasks</span> across the
                  team.
                </p>
                <p className="mt-1">• Built a design system used by 6 squads.</p>
                <p className="mt-3 font-medium text-[var(--fnv-ink)]">
                  Product Designer, Digikala — 2019/22
                </p>
                <p className="mt-1">• Checkout improvements that cut drop-off by 11%.</p>
              </div>

              <div className="mt-4 sm:mt-0 sm:absolute sm:right-3 sm:top-6 space-y-3 sm:w-[244px]">
                <div className="fnv-glass2 rounded-[14px] p-3.5 text-[13px] leading-[1.38]">
                  <div className="fnv-mono text-[10px] text-[var(--fnv-clay)]">WEAK BULLET</div>
                  <p className="mt-1 text-[var(--fnv-ink)]">
                    &ldquo;Responsible for…&rdquo; hides your impact. Lead with the outcome.
                  </p>
                  <span className="mt-2 inline-block rounded-full bg-[var(--fnv-sage100)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--fnv-forest)]">
                    Rewrite with my numbers
                  </span>
                </div>

                <div className="fnv-glass2 rounded-[14px] p-3.5 text-[13px] leading-[1.38]">
                  <div className="fnv-mono text-[10px] text-[#A88A3E]">SYNONYMS &amp; FORMAT</div>
                  <p className="mt-1 text-[var(--fnv-ink)]">
                    Date styles are inconsistent (2019/22 vs 2022–now).
                  </p>
                  <span className="mt-2 inline-block rounded-full bg-[var(--fnv-sage100)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--fnv-forest)]">
                    Fix all dates
                  </span>
                </div>

                <div className="fnv-glass2 flex items-center gap-3.5 rounded-[16px] p-3.5">
                  <span className="fnv-serif text-[40px] leading-none text-[var(--fnv-ink)]">
                    72
                  </span>
                  <div className="text-[12.5px] leading-[1.35]">
                    <b className="font-semibold text-[var(--fnv-ink)]">Good start</b>
                    <span className="block text-[var(--fnv-ink3)]">2 fixes → est. 91</span>
                  </div>
                </div>
              </div>

              <Image
                src="/marketing/glasses2.webp"
                alt=""
                width={200}
                height={117}
                className="pointer-events-none hidden sm:block absolute -left-8 -bottom-6 z-10 w-[190px] -rotate-[7deg]"
              />
            </div>

            <div className="order-1 lg:order-2 rounded-[26px] bg-[var(--fnv-ivory)]/80 backdrop-blur-xs p-2 sm:p-4 lg:bg-transparent">
              <div className="flex items-center gap-3">
                <span className="grid h-8 w-8 place-items-center rounded-full border border-[var(--fnv-sage400)] fnv-serif text-base text-[var(--fnv-forest)]">
                  2
                </span>
                <span className="fnv-mono text-[var(--fnv-ink3)]">Check &amp; Analyze</span>
              </div>
              <h3 className="mt-4 fnv-serif text-3xl sm:text-[44px] font-light leading-[1.06] tracking-[-0.02em]">
                See what recruiters&apos; software <em className="text-[var(--fnv-forest)]">really</em>{" "}
                sees.
              </h3>
              <p className="mt-4 max-w-[470px] text-[16px] sm:text-[17px] leading-[1.6] text-[var(--fnv-ink2)]">
                Our instant rule-based analyzer and synonym engine inspect your resume like an
                applicant tracking system and hiring manager at once — completely free.
              </p>
              <ul className="mt-5 space-y-2.5 text-[15px] text-[var(--fnv-ink)]">
                <li className="flex items-center gap-2.5">
                  <span className="fnv-tick-dot" />
                  Instant rule-based ATS analyzer &amp; skill synonyms (free)
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="fnv-tick-dot" />
                  1 free deep semantic JD scan showing direct matches &amp; gaps
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="fnv-tick-dot" />
                  Plain-text ATS view alongside pixel-accurate preview
                </li>
              </ul>
              <Link
                href="/checker"
                className="mt-6 inline-flex items-center gap-2 border-b-[1.5px] border-[var(--fnv-sage400)] pb-0.5 text-[15px] font-semibold text-[var(--fnv-forest)] hover:text-[var(--fnv-forest2)]"
              >
                Check my resume <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* STEP 3: TAILOR */}
          <div className="mt-20 lg:mt-28 grid grid-cols-1 items-center gap-10 lg:grid-cols-2 lg:gap-16">
            <div className="rounded-[26px] bg-[var(--fnv-ivory)]/80 backdrop-blur-xs p-2 sm:p-4 lg:bg-transparent">
              <div className="flex items-center gap-3">
                <span className="grid h-8 w-8 place-items-center rounded-full border border-[var(--fnv-sage400)] fnv-serif text-base text-[var(--fnv-forest)]">
                  3
                </span>
                <span className="fnv-mono text-[var(--fnv-ink3)]">Honest AI Tailor</span>
              </div>
              <h3 className="mt-4 fnv-serif text-3xl sm:text-[44px] font-light leading-[1.06] tracking-[-0.02em]">
                One resume, <em className="text-[var(--fnv-forest)]">tailored</em> to every role.
              </h3>
              <p className="mt-4 max-w-[470px] text-[16px] sm:text-[17px] leading-[1.6] text-[var(--fnv-ink2)]">
                Paste any job post or clip open ATS boards like Greenhouse, Lever, and Ashby.
                Farnavi separates transferable skills from real gaps and streams honest diff
                proposals you control.
              </p>
              <ul className="mt-5 space-y-2.5 text-[15px] text-[var(--fnv-ink)]">
                <li className="flex items-center gap-2.5">
                  <span className="fnv-tick-dot" />
                  Side-by-side Before/After diffs you accept or reject
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="fnv-tick-dot" />
                  Matching cover letter &amp; references in the exact same series
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="fnv-tick-dot" />
                  Version snapshots so you never lose a previous draft
                </li>
              </ul>
              <Link
                href={startHref}
                className="mt-6 inline-flex items-center gap-2 border-b-[1.5px] border-[var(--fnv-sage400)] pb-0.5 text-[15px] font-semibold text-[var(--fnv-forest)] hover:text-[var(--fnv-forest2)]"
              >
                Tailor to a job <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="relative min-h-[380px] sm:min-h-[450px] rounded-[28px] p-4 sm:p-6">
              <Image
                src="/marketing/compass2.webp"
                alt=""
                width={150}
                height={101}
                className="pointer-events-none hidden sm:block absolute -left-8 -top-12 z-10 w-[144px] -rotate-[8deg]"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div className="fnv-glass2 rounded-[18px] p-4 text-[12.5px] leading-[1.58] text-[var(--fnv-ink2)]">
                  <div className="fnv-mono text-[10px] text-[var(--fnv-ink3)]">
                    Job post · Spotify
                  </div>
                  <p className="mt-2 font-semibold text-[var(--fnv-ink)]">
                    Senior Product Designer
                  </p>
                  <p className="mt-2">
                    Own end-to-end{" "}
                    <span className="rounded bg-[var(--fnv-sage400)]/30 px-1 font-semibold text-[var(--fnv-forest)]">
                      onboarding
                    </span>{" "}
                    experiences, evolve our{" "}
                    <span className="rounded bg-[var(--fnv-sage400)]/30 px-1 font-semibold text-[var(--fnv-forest)]">
                      design system
                    </span>
                    , and run{" "}
                    <span className="rounded bg-[var(--fnv-sage400)]/30 px-1 font-semibold text-[var(--fnv-forest)]">
                      A/B testing
                    </span>
                    .
                  </p>
                  <p className="mt-2">
                    Care deeply about{" "}
                    <span className="rounded bg-[var(--fnv-peach400)]/35 px-1 font-semibold text-[var(--fnv-clay)]">
                      accessibility
                    </span>{" "}
                    and{" "}
                    <span className="rounded bg-[var(--fnv-peach400)]/35 px-1 font-semibold text-[var(--fnv-clay)]">
                      mentoring
                    </span>
                    .
                  </p>
                </div>

                <div className="rounded-[18px] bg-[var(--fnv-paper)] p-4.5 text-[12.5px] leading-[1.55] shadow-[0_26px_50px_-20px_rgba(50,40,30,0.34)] border border-[var(--fnv-hairline)]">
                  <div className="fnv-mono text-[10px] text-[var(--fnv-sage600)]">
                    Suggested edit · bullet 2
                  </div>
                  <p className="mt-2.5 text-[#a08f80] line-through decoration-[var(--fnv-clay)]">
                    Built a design system used by 6 squads.
                  </p>
                  <p className="mt-2 text-[var(--fnv-ink)]">
                    Built a{" "}
                    <span className="rounded bg-[var(--fnv-sage400)]/28 px-1">
                      WCAG-AA accessible
                    </span>{" "}
                    design system used by 6 squads,{" "}
                    <span className="rounded bg-[var(--fnv-sage400)]/28 px-1">
                      mentoring 3 junior designers
                    </span>{" "}
                    on adoption.
                  </p>
                  <p className="mt-2.5 text-[11px] text-[var(--fnv-ink3)]">
                    Grounded in your source bullet &amp; notes
                  </p>
                  <div className="mt-3.5 flex gap-2">
                    <span className="rounded-full bg-[var(--fnv-forest)] px-3 py-1.5 text-[11.5px] font-semibold text-white">
                      Accept
                    </span>
                    <span className="rounded-full bg-[#F1ECE2] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--fnv-ink)]">
                      Edit
                    </span>
                    <span className="rounded-full bg-[#F1ECE2] px-3 py-1.5 text-[11.5px] font-semibold text-[var(--fnv-ink)]">
                      Skip
                    </span>
                  </div>
                </div>
              </div>

              <Image
                src="/marketing/tape2.webp"
                alt=""
                width={220}
                height={125}
                className="pointer-events-none hidden sm:block absolute right-0 -bottom-6 z-10 w-[210px] -rotate-[6deg]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 4: BEYOND THE RESUME (Editorial Bento)
         ===================================================================== */}
      <section className="fnv-b4-bg relative py-20 sm:py-24">
        <Image
          src="/marketing/plane2.webp"
          alt=""
          width={210}
          height={105}
          className="pointer-events-none hidden lg:block absolute right-14 top-10 w-[200px] -rotate-[4deg]"
        />

        <div className="mx-auto max-w-6xl px-5">
          <div className="mx-auto max-w-2xl text-center">
            <div className="fnv-mono text-[var(--fnv-sage600)]">Beyond the resume</div>
            <h2 className="mt-4 fnv-serif text-4xl sm:text-5xl md:text-[60px] font-light leading-[1.04] tracking-[-0.025em]">
              Your whole job search, <em className="text-[var(--fnv-forest)]">in one place</em>.
            </h2>
            <p className="mt-4 text-[16px] sm:text-[18px] leading-[1.55] text-[var(--fnv-ink2)]">
              Keep your tailored resumes, cover letters, job tracker, and live AI copilot together
              in one calm workspace.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-[1.25fr_1fr_1fr]">
            {/* Tall Job Tracker Card */}
            <div className="fnv-glass2 flex flex-col rounded-[26px] p-6 lg:row-span-2">
              <span className="fnv-mono text-[var(--fnv-sage600)]">Job tracker</span>
              <h3 className="mt-2.5 fnv-serif text-[25px] leading-[1.15]">
                Every application, from saved to offer.
              </h3>
              <p className="mt-2 text-[14.5px] leading-[1.5] text-[var(--fnv-ink2)]">
                Clip open ATS listings or paste job descriptions, link your tailored resume, and
                track every stage.
              </p>

              <div className="my-6 grid flex-1 grid-cols-3 gap-2.5">
                <div className="rounded-[16px] bg-[var(--fnv-sage50)]/80 p-2.5">
                  <div className="fnv-mono mb-2 text-[9px] text-[var(--fnv-ink3)]">Saved · 4</div>
                  <div className="mb-2 rounded-[11px] bg-[var(--fnv-paper)] p-2.5 text-xs shadow-xs">
                    <b className="block font-semibold">Zalando</b>
                    <span className="text-[11px] text-[var(--fnv-ink3)]">Product Designer</span>
                  </div>
                  <div className="rounded-[11px] bg-[var(--fnv-paper)] p-2.5 text-xs shadow-xs">
                    <b className="block font-semibold">Spotify</b>
                    <span className="text-[11px] text-[var(--fnv-ink3)]">UX Researcher</span>
                  </div>
                </div>
                <div className="rounded-[16px] bg-[var(--fnv-sage50)]/80 p-2.5">
                  <div className="fnv-mono mb-2 text-[9px] text-[var(--fnv-ink3)]">Applied · 6</div>
                  <div className="mb-2 rounded-[11px] bg-[var(--fnv-paper)] p-2.5 text-xs shadow-xs">
                    <b className="block font-semibold">Booking</b>
                    <span className="text-[11px] text-[var(--fnv-ink3)]">Amsterdam</span>
                    <span className="mt-1.5 inline-block rounded-full bg-[var(--fnv-peach50)] px-2 py-0.5 text-[10px] font-semibold text-[var(--fnv-clay)]">
                      Follow up
                    </span>
                  </div>
                  <div className="rounded-[11px] bg-[var(--fnv-paper)] p-2.5 text-xs shadow-xs">
                    <b className="block font-semibold">Klarna</b>
                    <span className="text-[11px] text-[var(--fnv-ink3)]">Stockholm</span>
                  </div>
                </div>
                <div className="rounded-[16px] bg-[var(--fnv-sage50)]/80 p-2.5">
                  <div className="fnv-mono mb-2 text-[9px] text-[var(--fnv-ink3)]">
                    Interview · 1
                  </div>
                  <div className="rounded-[11px] bg-[var(--fnv-paper)] p-2.5 text-xs shadow-xs ring-1 ring-[var(--fnv-sage400)]">
                    <b className="block font-semibold">N26</b>
                    <span className="text-[11px] text-[var(--fnv-ink3)]">Berlin</span>
                    <span className="mt-1.5 inline-block rounded-full bg-[var(--fnv-sage100)] px-2 py-0.5 text-[10px] font-semibold text-[var(--fnv-forest)]">
                      Prep ready
                    </span>
                  </div>
                </div>
              </div>

              <Link
                href="/tracker"
                className="inline-flex w-fit items-center gap-2 border-b-[1.5px] border-[var(--fnv-sage400)] pb-0.5 text-sm font-semibold text-[var(--fnv-forest)]"
              >
                Open the tracker <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {/* Word & PDF Parity Card */}
            <div className="fnv-glass2 rounded-[26px] p-6">
              <span className="fnv-mono text-[var(--fnv-sage600)]">1:1 Export engine</span>
              <h3 className="mt-2.5 fnv-serif text-[24px] leading-[1.15]">
                MS Word &amp; Vector PDF match line-for-line.
              </h3>
              <div className="mt-4 space-y-2.5 text-[13px]">
                <div className="flex items-center justify-between rounded-[14px] bg-[var(--fnv-paper)] px-3.5 py-2.5 border border-[var(--fnv-hairline)]/60">
                  <div>
                    <b className="block font-semibold">Vector PDF</b>
                    <span className="text-[11.5px] text-[var(--fnv-ink3)]">
                      Free on Series 11, 12 &amp; 14
                    </span>
                  </div>
                  <span className="fnv-serif text-lg text-[var(--fnv-forest)]">Free</span>
                </div>
                <div className="flex items-center justify-between rounded-[14px] bg-[var(--fnv-paper)] px-3.5 py-2.5 border border-[var(--fnv-hairline)]/60">
                  <div>
                    <b className="block font-semibold">Editable MS Word (.docx)</b>
                    <span className="text-[11.5px] text-[var(--fnv-ink3)]">
                      Visual 1:1 &amp; Strict ATS modes
                    </span>
                  </div>
                  <span className="rounded-full bg-[var(--fnv-sage100)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--fnv-forest)]">
                    Pro
                  </span>
                </div>
              </div>
            </div>

            {/* Cover Letter & References */}
            <div className="fnv-glass2 rounded-[26px] p-6">
              <span className="fnv-mono text-[var(--fnv-sage600)]">Matched suite</span>
              <h3 className="mt-2.5 fnv-serif text-[24px] leading-[1.15]">
                Cover letter &amp; references in one voice.
              </h3>
              <div className="mt-4 -rotate-[1.5deg] rounded-[12px] bg-[var(--fnv-paper)] p-4 shadow-[0_14px_30px_-18px_rgba(0,0,0,0.3)] border border-[var(--fnv-hairline)]/60">
                <div className="space-y-2">
                  <div className="h-1.5 w-full rounded bg-[#E9E2D5]" />
                  <div className="h-1.5 w-full rounded bg-[#E9E2D5]" />
                  <div className="h-1.5 w-4/5 rounded bg-[#E9E2D5]" />
                  <div className="h-1.5 w-full rounded bg-[#E9E2D5]" />
                  <div className="h-1.5 w-3/5 rounded bg-[#E9E2D5]" />
                </div>
              </div>
            </div>

            {/* Semantic Match */}
            <div className="fnv-glass2 rounded-[26px] p-6">
              <span className="fnv-mono text-[var(--fnv-sage600)]">Semantic JD audit</span>
              <h3 className="mt-2.5 fnv-serif text-[24px] leading-[1.15]">
                Direct matches, transferable skills &amp; real gaps.
              </h3>
              <div className="mt-4 rounded-[16px] bg-[var(--fnv-paper)] p-4 text-[14px] leading-[1.45] text-[var(--fnv-ink)] border border-[var(--fnv-hairline)]/60">
                <span className="fnv-serif text-[16px]">
                  &ldquo;Your usability library maps directly to Research Ops — want to highlight
                  it?&rdquo;
                </span>
                <span className="mt-2 block text-[11.5px] text-[var(--fnv-ink3)]">
                  1 free deep semantic scan included
                </span>
              </div>
            </div>

            {/* Streaming AI Copilot */}
            <div
              className="fnv-glass2 rounded-[26px] p-6"
              style={{
                background:
                  "linear-gradient(160deg, rgba(224,232,218,0.88), rgba(253,241,232,0.78))",
              }}
            >
              <span className="fnv-mono text-[var(--fnv-sage600)]">Streaming AI Copilot</span>
              <h3 className="mt-2.5 fnv-serif text-[24px] leading-[1.15]">
                Ask in plain words. Stop anytime.
              </h3>
              <div className="mt-4 ml-auto max-w-[88%] rounded-[16px] rounded-br-[4px] bg-[var(--fnv-forest)] px-3.5 py-2.5 text-[13px] leading-[1.4] text-[#F3EFE6]">
                Tighten my Tapsi bullets without losing metrics
              </div>
              <div className="mt-2.5 max-w-[88%] rounded-[16px] rounded-bl-[4px] bg-[var(--fnv-paper)] px-3.5 py-2.5 text-[13px] leading-[1.4] text-[var(--fnv-ink)]">
                Done — 3 concise diffs ready from your real projects. Review them?
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 5: THE FARNAVI PROMISE (Honest Trust)
         ===================================================================== */}
      <section className="fnv-s5-bg py-20 sm:py-24">
        <div className="mx-auto max-w-5xl px-5">
          <div className="mx-auto max-w-3xl text-center">
            <Image
              src="/marketing/mark.webp"
              alt="Farnavi mark"
              width={40}
              height={54}
              className="mx-auto mb-5 h-11 w-auto"
            />
            <blockquote className="fnv-serif text-3xl sm:text-[44px] font-light leading-[1.18] tracking-[-0.02em] text-[var(--fnv-ink)]">
              &ldquo;AI should help you <em className="text-[var(--fnv-forest)]">tell</em> your
              story better — never write one that isn&apos;t yours.&rdquo;
            </blockquote>
            <div className="fnv-mono mt-5 text-[var(--fnv-ink3)]">The Farnavi promise</div>
          </div>

          <div className="mt-14 grid grid-cols-1 gap-5 md:grid-cols-3">
            {[
              {
                icon: "✎",
                title: "Nothing invented",
                body: "Every suggestion comes from what you wrote. You accept or reject each change in a clear diff.",
              },
              {
                icon: "⌂",
                title: "Your data is yours",
                body: "Never sold, never shared with recruiters. Export your full workspace or erase your account anytime.",
              },
              {
                icon: "◎",
                title: "Built for global hiring",
                body: "English-first ATS precision in both A4 and US Letter, ready for North American, European, and global roles.",
              },
            ].map((item) => (
              <div key={item.title} className="fnv-glass2 rounded-[22px] p-6">
                <div className="grid h-10 w-10 place-items-center rounded-[13px] bg-[var(--fnv-sage100)] text-lg text-[var(--fnv-forest)]">
                  {item.icon}
                </div>
                <h4 className="mt-4 fnv-serif text-[22px] font-normal">{item.title}</h4>
                <p className="mt-2 text-[14.5px] leading-[1.55] text-[var(--fnv-ink2)]">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 6: TRANSPARENT 4-TIER PRICING TEASER (Aligned to 7f0950f)
         ===================================================================== */}
      <section className="fnv-s6-bg py-20 sm:py-24">
        <div className="mx-auto max-w-6xl px-5">
          <div className="mx-auto max-w-2xl text-center">
            <div className="fnv-mono text-[var(--fnv-sage600)]">Transparent pricing</div>
            <h2 className="mt-4 fnv-serif text-4xl sm:text-5xl md:text-[58px] font-light leading-[1.04] tracking-[-0.025em]">
              Start free. <em className="text-[var(--fnv-forest)]">Grow</em> when you&apos;re ready.
            </h2>
            <p className="mt-3.5 text-[16px] sm:text-[17px] text-[var(--fnv-ink2)]">
              One-time payment. Zero auto-renewal. No surprise charges.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {/* Free */}
            <div className="fnv-glass2 flex flex-col justify-between rounded-[26px] p-6">
              <div>
                <h4 className="fnv-mono text-[11.5px] text-[var(--fnv-sage600)]">Free</h4>
                <div className="mt-2 fnv-serif text-[48px] font-light leading-none">$0</div>
                <p className="mt-2 text-xs text-[var(--fnv-ink3)]">Forever free · No card needed</p>
                <ul className="mt-5 space-y-2.5 text-[14px] text-[var(--fnv-ink2)]">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                    <span>1 active resume + 1 cover letter</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                    <span>Clean watermark-free PDF on Series 11, 12, 14</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                    <span>5 AI rewrites, 1 JD scan &amp; 2 Vision imports</span>
                  </li>
                </ul>
              </div>
              <FarnaviPillButton href={startHref} variant="ghost" size="sm" className="mt-6 w-full">
                Start free
              </FarnaviPillButton>
            </div>

            {/* Monthly Pro */}
            <div className="fnv-glass2 flex flex-col justify-between rounded-[26px] p-6">
              <div>
                <h4 className="fnv-mono text-[11.5px] text-[var(--fnv-sage600)]">Monthly Pro</h4>
                <div className="mt-2 fnv-serif text-[48px] font-light leading-none">
                  $12<span className="fnv-sans text-sm text-[var(--fnv-ink3)]">/mo</span>
                </div>
                <p className="mt-2 text-xs text-[var(--fnv-ink3)]">Flexible · 1-click cancel</p>
                <ul className="mt-5 space-y-2.5 text-[14px] text-[var(--fnv-ink2)]">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                    <span>All 8 templates + 1:1 MS Word (.docx) &amp; ZIP</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                    <span>Unlimited resumes &amp; cover letters</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                    <span>Full AI Tailor, Copilot &amp; Version restore</span>
                  </li>
                </ul>
              </div>
              <FarnaviPillButton href="/pricing" variant="outline" size="sm" className="mt-6 w-full">
                Compare Monthly Pro
              </FarnaviPillButton>
            </div>

            {/* 30-Day Job Hunt Pass */}
            <div className="fnv-glass2 flex flex-col justify-between rounded-[26px] p-6">
              <div>
                <h4 className="fnv-mono text-[11.5px] text-[var(--fnv-sage600)]">
                  30-Day Job Hunt Pass
                </h4>
                <div className="mt-2 fnv-serif text-[48px] font-light leading-none">
                  $15<span className="fnv-sans text-sm text-[var(--fnv-ink3)]"> once</span>
                </div>
                <p className="mt-2 text-xs text-[var(--fnv-ink3)]">
                  One-time · Zero auto-renewal
                </p>
                <ul className="mt-5 space-y-2.5 text-[14px] text-[var(--fnv-ink2)]">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                    <span>Full Pro access for 30 days</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                    <span>1:1 Word DOCX, Vector PDF &amp; ZIP bundles</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-sage600)]" />
                    <span>Expires cleanly — never charges again</span>
                  </li>
                </ul>
              </div>
              <FarnaviPillButton href="/pricing" variant="outline" size="sm" className="mt-6 w-full">
                See 30-Day Pass
              </FarnaviPillButton>
            </div>

            {/* 90-Day Job Hunt Pass (Highlighted Best Value) */}
            <div className="fnv-pro-card relative flex flex-col justify-between rounded-[26px] p-6">
              <div>
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--fnv-forest)] px-3 py-1 text-[10.5px] font-semibold text-[#F8F4EC]">
                  <Sparkles className="h-3 w-3" /> Best Value · Zero Auto-Renew
                </span>
                <h4 className="mt-3 fnv-mono text-[11.5px] text-[var(--fnv-sage600)]">
                  90-Day Job Hunt Pass
                </h4>
                <div className="mt-2 fnv-serif text-[48px] font-light leading-none">
                  $39<span className="fnv-sans text-sm text-[var(--fnv-ink3)]"> once</span>
                </div>
                <p className="mt-2 text-xs text-[var(--fnv-ink2)]">
                  Full job-search runway · $13/mo equivalent
                </p>
                <ul className="mt-5 space-y-2.5 text-[14px] text-[var(--fnv-ink)]">
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-forest)]" />
                    <span>Full Pro access for 90 days, one-time</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-forest)]" />
                    <span>All 8 locked series + 1:1 MS Word export</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--fnv-forest)]" />
                    <span>Zero auto-renewal &amp; 14-day refund policy</span>
                  </li>
                </ul>
              </div>
              <FarnaviPillButton href="/pricing" size="sm" className="mt-6 w-full">
                Get 90-Day Pass <ArrowRight className="h-3.5 w-3.5" />
              </FarnaviPillButton>
            </div>
          </div>

          <p className="mt-6 text-center text-[13.5px] text-[var(--fnv-ink3)]">
            One-time payment on Passes · 1-click cancel on Monthly Pro ·{" "}
            <Link href="/refund" className="underline underline-offset-4 hover:text-[var(--fnv-ink)]">
              14-day refund policy
            </Link>
          </p>
        </div>
      </section>

      {/* =====================================================================
          SECTION 7: FAQ (shadcn Accordion)
         ===================================================================== */}
      <section className="py-16 sm:py-24">
        <div className="mx-auto max-w-[820px] px-5">
          <div className="text-center">
            <h2 className="fnv-serif text-4xl sm:text-5xl md:text-[58px] font-light leading-[1.04] tracking-[-0.025em]">
              Questions, <em className="text-[var(--fnv-forest)]">answered</em>.
            </h2>
          </div>

          <Accordion type="single" collapsible defaultValue="faq-0" className="mt-10">
            {FAQS.map((item, idx) => (
              <AccordionItem
                key={item.q}
                value={`faq-${idx}`}
                className="border-b border-[var(--fnv-hairline)]"
              >
                <AccordionTrigger className="py-5 text-left text-[16.5px] sm:text-[17.5px] font-medium text-[var(--fnv-ink)] hover:no-underline hover:text-[var(--fnv-forest)]">
                  {item.q}
                </AccordionTrigger>
                <AccordionContent className="pb-5 text-[15px] leading-[1.6] text-[var(--fnv-ink2)]">
                  {item.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>

      {/* =====================================================================
          SECTION 8: TORN EDITORIAL FOOTER
         ===================================================================== */}
      <MarketingFooter variant="torn" />
    </div>
  );
}