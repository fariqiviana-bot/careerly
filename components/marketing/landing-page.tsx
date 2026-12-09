"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { MarketingFooter } from "@/components/marketing/footer";
import { TornLayer } from "@/components/marketing/torn-edge";
import { FarnaviPillButton } from "@/components/ds/primitives";

interface ShowcaseTemplate {
  seriesId: string;
  name: string;
  tag: string;
  accent: string;
  previewSrc: string;
}

/**
 * Real 8 locked Farnavi templates, styled with v9's editorial card accents
 * and clean single-line captions (no floating Free/Pro pills over thumbnails).
 */
const LOCKED_TEMPLATES: ShowcaseTemplate[] = [
  {
    seriesId: "11",
    name: "Ivy League",
    tag: "ATS-safe",
    accent: "#C9785A",
    previewSrc: "/templates/11/preview-resume-1p-a4.png",
  },
  {
    seriesId: "12",
    name: "Single Column",
    tag: "Most popular",
    accent: "#2E4636",
    previewSrc: "/templates/12/preview-resume-1p-a4.png",
  },
  {
    seriesId: "14",
    name: "Minimal",
    tag: "ATS-safe",
    accent: "#1D2A22",
    previewSrc: "/templates/14/preview-resume-1p-a4.png",
  },
  {
    seriesId: "2",
    name: "Executive",
    tag: "Serif",
    accent: "#9A7420",
    previewSrc: "/templates/2/preview-resume-1p-a4.png",
  },
  {
    seriesId: "3",
    name: "Elegant",
    tag: "Modern",
    accent: "#EBA585",
    previewSrc: "/templates/3/preview-resume-1p-a4.png",
  },
  {
    seriesId: "4",
    name: "Double Column",
    tag: "Two-column",
    accent: "#56705A",
    previewSrc: "/templates/4/preview-resume-1p-a4.png",
  },
  {
    seriesId: "22",
    name: "Photo Column",
    tag: "Portrait",
    accent: "#365F79",
    previewSrc: "/templates/22/preview-resume-1p-a4.png",
  },
  {
    seriesId: "24",
    name: "Healthcare",
    tag: "Structured",
    accent: "#5E5490",
    previewSrc: "/templates/24/preview-resume-1p-a4.png",
  },
];

const V9_FAQS = [
  {
    q: "Is Farnavi really free?",
    a: "Yes. Free ($0) includes 1 active resume, 1 active cover letter, unlimited ATS checks, clean watermark-free Vector PDF downloads on our 3 Free ATS-safe templates, 5 free AI rewrites, 1 semantic JD scan, and 2 Vision PDF imports. Upgrade only when you want more: Monthly Pro ($12/month, 1-click cancel), a 30-Day Job Hunt Pass ($15 one-time), or our Best Value 90-Day Job Hunt Pass ($39 one-time, zero auto-renewal).",
  },
  {
    q: "What is an ATS-friendly resume?",
    a: "An ATS-friendly resume uses standard section headings, real selectable text, consistent dates, and clean reading order so applicant tracking systems like Workday, Greenhouse, and Lever parse your experience accurately without scrambling columns or dropping keywords.",
  },
  {
    q: "How do I check if my resume is ATS-friendly?",
    a: "Open Farnavi's free ATS Checker or switch to 'What ATS Sees' inside the Studio. We scan headings, formatting, keyword coverage, and weak bullets instantly — and show you the exact plain-text reading order hiring software sees.",
  },
  {
    q: "How do I tailor my resume to a job description?",
    a: "Paste a job post or clip an open ATS link (Greenhouse, Lever, Ashby, Workable, SmartRecruiters). Farnavi highlights direct matches, transferable skills grounded in your real entries, and honest gaps, then proposes side-by-side edits you approve one by one.",
  },
  {
    q: "Will employers know I used AI?",
    a: "No generic robotic buzzwords and zero invented skills. Farnavi's Honest Mode only rewords and strengthens what you've actually done — preserving your voice and real metrics so you can stand behind every line in the interview.",
  },
  {
    q: "What is a ghost job, and how do I spot one?",
    a: "A ghost job is a listing left open for months with no active hiring pipeline. Watch for posts older than 60 days, vague copy-pasted requirements, and repeated reposts — Farnavi flags stale listings directly in Job Matches so you spend your energy on active roles.",
  },
];

export function LandingPage() {
  const { authenticated } = useStore();
  const [activeTpl, setActiveTpl] = useState(1); // Single Column centered
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  // Dynamic continuous silk ribbon positioning (mirrors v9 script, responsive to viewport)
  const s2Ref = useRef<HTMLElement | null>(null);
  const row1Ref = useRef<HTMLDivElement | null>(null);
  const row2Ref = useRef<HTMLDivElement | null>(null);
  const row3Ref = useRef<HTMLDivElement | null>(null);
  const [ribbonGeom, setRibbonGeom] = useState<{
    topA: number;
    leftA: number;
    heightA: number;
    topB: number;
    leftB: number;
    heightB: number;
  } | null>(null);

  useEffect(() => {
    const computeRibbon = () => {
      const s2 = s2Ref.current;
      const r1El = row1Ref.current;
      const r2El = row2Ref.current;
      const r3El = row3Ref.current;
      if (!s2 || !r1El || !r2El || !r3El) return;
      if (window.innerWidth < 1024) {
        setRibbonGeom(null);
        return;
      }
      const s2Rect = s2.getBoundingClientRect();
      const r1 = r1El.getBoundingClientRect().top - s2Rect.top;
      const r2 = r2El.getBoundingClientRect().top - s2Rect.top;
      const r3 = r3El.getBoundingClientRect().top - s2Rect.top;

      const H = Math.max(640, r2 + 250 - (r1 - 300));
      const W = (H * 827) / 768;
      // Anchor right edge proportionally to v9's 1365 / 1440 ratio
      const rightAnchor = Math.min(s2Rect.width - 24, s2Rect.width * (1365 / 1440));
      const L = rightAnchor - W;
      const H2 = Math.max(760, (r3 + 250 - (r2 + 250)) * 2.05);

      setRibbonGeom({
        topA: r1 - 300,
        leftA: L,
        heightA: H,
        topB: r2 + 244,
        leftB: L,
        heightB: H2,
      });
    };

    computeRibbon();
    const ro = new ResizeObserver(computeRibbon);
    if (s2Ref.current) ro.observe(s2Ref.current);
    window.addEventListener("resize", computeRibbon);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", computeRibbon);
    };
  }, []);

  const startHref = authenticated ? "/documents" : "/login?mode=register";
  const count = LOCKED_TEMPLATES.length;
  const shiftTemplate = (delta: number) => setActiveTpl((prev) => (prev + delta + count) % count);
  const getOffsetIndex = (offset: number) => (activeTpl + offset + count) % count;
  const visibleSlots = [-2, -1, 0, 1, 2];

  return (
    <div className="w-full overflow-x-clip">
      {/* =====================================================================
          SECTION 1: HERO (v9 Watercolor Sky + Open-Book Sapling Desk + Studio UI)
         ===================================================================== */}
      <div className="px-2 pt-2 sm:px-3.5 sm:pt-3.5">
        <section className="relative mx-auto max-w-[1412px] overflow-hidden rounded-[24px] sm:rounded-[30px] bg-[#cfdccb] pb-12 sm:pb-16 lg:min-h-[1210px]">
          {/* Underlying desk botanical illustration (v9 desk.webp with open-book sapling on right) */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[#F4EEE2]"
            style={{
              backgroundImage: "url('/marketing/desk.webp')",
              backgroundRepeat: "no-repeat",
              backgroundSize: "max(100%, 1540px) auto",
              backgroundPosition: "center 100%",
            }}
          />

          {/* Torn paper watercolor sky — richer sage top + warm peach lower blush */}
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
              className="object-cover object-top scale-[1.02] saturate-[1.22] contrast-[1.04]"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  "radial-gradient(60% 42% at 80% 8%, rgba(154,183,155,0.34), transparent 70%), radial-gradient(58% 44% at 18% 58%, rgba(242,185,160,0.34), transparent 72%), linear-gradient(180deg, rgba(207,220,203,0.16) 0%, rgba(248,244,236,0.06) 44%, rgba(242,185,160,0.14) 76%, rgba(248,244,236,0) 100%)",
              }}
            />
          </TornLayer>

          {/* Floating Glass Navbar */}
          <MarketingNavbar variant="hero" />

          {/* Hero Copy — Exact v9 wording */}
          <div className="relative z-10 mx-auto max-w-4xl px-5 pt-24 sm:pt-36 text-center">
            <div className="fnv-glass mx-auto inline-flex items-center gap-2.5 rounded-full py-1 pl-1.5 pr-4 text-[12px] sm:text-[13.5px] font-medium text-[var(--fnv-ink2)]">
              <span className="rounded-full bg-[var(--fnv-forest)] px-2.5 py-1 text-[10px] sm:text-[11px] font-semibold tracking-[0.06em] text-white">
                NEW
              </span>
              <span className="hidden sm:inline">
                Honest AI tailoring — it never invents your experience
              </span>
              <span className="sm:hidden">Honest AI that never invents your experience</span>
            </div>

            <h1 className="mt-5 sm:mt-[26px] fnv-serif text-[36px] sm:text-[66px] lg:text-[84px] font-light leading-[1.06] sm:leading-[1.0] tracking-[-0.025em] text-[var(--fnv-ink)]">
              The AI resume builder{" "}
              <br className="hidden sm:block" />
              that helps you <em className="font-light text-[var(--fnv-forest)]">grow</em>,{" "}
              <span className="fnv-sans font-semibold tracking-[-0.05em] text-[32px] sm:text-[58px] lg:text-[74px]">
                honestly.
              </span>
            </h1>

            <p className="mx-auto mt-4 sm:mt-6 max-w-[640px] text-[16px] sm:text-[19px] leading-[1.55] text-[var(--fnv-ink2)]">
              <span className="hidden sm:inline">
                Write your resume, check it with our ATS resume checker, and tailor it to any job
                post in one click. Farnavi rewords what you&apos;ve really done. It never makes
                anything up.
              </span>
              <span className="sm:hidden">
                Write, check and tailor your resume to any job, using only what you&apos;ve really
                done.
              </span>
            </p>

            <div className="mt-6 sm:mt-[34px] flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 sm:gap-3.5 px-2 sm:px-0">
              <FarnaviPillButton href={startHref} size="lg">
                <span>{authenticated ? "Open my workspace" : "Build my resume, free"}</span>
                <ArrowRight className="h-4 w-4" />
              </FarnaviPillButton>
              <FarnaviPillButton href="/checker" variant="ghost" size="lg">
                Check my resume
              </FarnaviPillButton>
            </div>

            <div className="mt-4 sm:mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[12.5px] sm:text-[13.5px] text-[var(--fnv-ink2)]">
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[var(--fnv-sage600)]" />
                No credit card
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[var(--fnv-sage600)]" />
                PDF &amp; DOCX export
              </span>
              <span className="hidden sm:inline-flex items-center gap-1.5">
                <Check className="h-3.5 w-3.5 text-[var(--fnv-sage600)]" />
                ATS-safe templates marked
              </span>
            </div>
          </div>

          {/* Interactive Product Window + Floating Editorial Cards + Magnifying Lens with Dark Green Handle */}
          <div className="relative z-10 mx-auto mt-9 sm:mt-14 max-w-[1360px] px-3 sm:px-6">
            {/* Left Floating Cards (xl+) */}
            <div className="hidden xl:block">
              <div className="fnv-float-glass absolute left-6 top-[110px] z-20 w-[206px] rounded-[16px] px-4 py-3.5">
                <div className="fnv-mono text-[10px] text-[var(--fnv-ink3)]">ATS readability</div>
                <div className="mt-1.5 flex items-baseline gap-1.5">
                  <span className="fnv-serif text-[40px] leading-none text-[var(--fnv-ink)]">96</span>
                  <span className="text-[13px] text-[var(--fnv-ink3)]">/ 100</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#e7e1d4]">
                  <div
                    className="h-full w-[96%] rounded-full"
                    style={{
                      background: "linear-gradient(90deg, var(--fnv-sage400), var(--fnv-forest))",
                    }}
                  />
                </div>
                <div className="mt-2 text-[11.5px] font-semibold text-[var(--fnv-sage600)]">
                  Standard headings · real, readable text
                </div>
              </div>

              <div className="fnv-float-glass absolute left-9 top-[310px] z-20 flex w-[236px] items-start gap-2.5 rounded-[16px] px-3.5 py-3 text-[12.5px] leading-[1.4]">
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[9px] bg-[var(--fnv-peach200)] text-sm text-[var(--fnv-ink)]">
                  ✦
                </span>
                <div>
                  <b className="font-semibold text-[var(--fnv-ink)]">Quantified 3 bullets</b>
                  <p className="text-[var(--fnv-ink3)]">Using only numbers you gave us.</p>
                </div>
              </div>
            </div>

            {/* Right Floating Promise Note (xl+) — leaves desk sapling unobstructed */}
            <div className="hidden xl:block">
              <div className="fnv-float-glass absolute right-5 top-[48px] z-20 w-[196px] rotate-[3deg] rounded-[16px] px-4 py-4">
                <div className="fnv-mono text-[10px] text-[var(--fnv-clay)]">Our promise</div>
                <div className="mt-2 fnv-serif text-[20px] italic leading-[1.2] text-[var(--fnv-ink)]">
                  No invented experience.{" "}
                  <span className="text-[var(--fnv-forest)]">Ever.</span>
                </div>
              </div>
            </div>

            {/* Main Frosted Studio Window */}
            <div className="fnv-glass relative mx-auto w-full max-w-[968px] rounded-[22px] p-2 sm:p-2.5">
              {/* Top Window Bar */}
              <div className="flex h-9 sm:h-[38px] items-center gap-2 px-2.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[#E9A58A]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#E8CE8E]" />
                <span className="h-2.5 w-2.5 rounded-full bg-[#A9C2A3]" />
                <div className="mx-auto hidden sm:flex items-center gap-1 rounded-full bg-white/55 p-1 text-[12.5px] font-medium text-[var(--fnv-ink2)]">
                  <span className="px-3.5 py-1 rounded-full">Write</span>
                  <span className="px-3.5 py-1 rounded-full">Design</span>
                  <span className="px-3.5 py-1 rounded-full">Check</span>
                  <span className="px-3.5 py-1 rounded-full bg-white text-[var(--fnv-ink)] shadow-xs">
                    Tailor
                  </span>
                </div>
                <span className="ml-auto sm:ml-0 fnv-mono text-[10px] text-[var(--fnv-ink3)]">
                  Saved · v12
                </span>
              </div>

              {/* 3-Column Studio Body */}
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-[168px_1fr_286px]">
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
                  <div className="mt-1 px-2.5 py-2 text-[13px] font-medium text-[var(--fnv-sage600)]">
                    + Add section
                  </div>
                </div>

                {/* Center A4 Document Stage */}
                <div className="relative flex justify-center overflow-hidden rounded-[14px] bg-gradient-to-b from-[#EDE6D8] to-[#E6DECE] px-3 pt-5 pb-6 md:h-[466px] md:pb-0">
                  <div className="w-full max-w-[380px] rounded-[3px] bg-[var(--fnv-paper)] p-6 sm:px-8 sm:py-7 text-[8.5px] leading-[1.5] text-[#333] shadow-[0_18px_40px_-16px_rgba(50,40,30,0.35)]">
                    <div className="fnv-serif text-[23px] leading-tight text-[var(--fnv-ink)]">
                      Lena Moradi
                    </div>
                    <div className="mt-0.5 text-[9.5px] font-semibold tracking-[0.04em] text-[var(--fnv-sage600)]">
                      PRODUCT DESIGNER
                    </div>
                    <div className="mt-1 text-[7.5px] text-[#888]">
                      Berlin · lena.moradi@mail.com · linkedin.com/in/lenamoradi
                    </div>

                    <div className="fnv-mono mt-3.5 mb-1.5 border-b border-[#e6e0d4] pb-0.5 text-[7.5px] tracking-[0.14em] text-[var(--fnv-sage600)]">
                      EXPERIENCE
                    </div>
                    <div className="flex justify-between text-[9px] font-semibold text-[#222]">
                      <span>Senior Product Designer, Tapsi</span>
                      <span className="font-normal text-[#999] text-[8px]">2022 — now</span>
                    </div>
                    <ul className="mt-1 list-disc space-y-0.5 pl-3">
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

                    <div className="mt-2 flex justify-between text-[9px] font-semibold text-[#222]">
                      <span>Product Designer, Digikala</span>
                      <span className="font-normal text-[#999] text-[8px]">2019 — 2022</span>
                    </div>
                    <ul className="mt-1 list-disc space-y-0.5 pl-3">
                      <li>Shipped checkout improvements that cut drop-off by 11%.</li>
                      <li>
                        Partnered with data science on <span className="fnv-hl">A/B testing</span>{" "}
                        for search.
                      </li>
                    </ul>

                    <div className="fnv-mono mt-3 mb-1 border-b border-[#e6e0d4] pb-0.5 text-[7.5px] tracking-[0.14em] text-[var(--fnv-sage600)]">
                      EDUCATION
                    </div>
                    <div className="flex justify-between text-[8.5px] font-semibold text-[#222]">
                      <span>B.A. Visual Communication, University of Tehran</span>
                      <span className="font-normal text-[#999] text-[8px]">2015 — 2019</span>
                    </div>

                    <div className="fnv-mono mt-3 mb-1 border-b border-[#e6e0d4] pb-0.5 text-[7.5px] tracking-[0.14em] text-[var(--fnv-sage600)]">
                      SKILLS
                    </div>
                    <div>Figma · Prototyping · User research · Design systems · HTML/CSS</div>
                  </div>
                </div>

                {/* Right AI Tailor Panel */}
                <div className="hidden md:flex rounded-[14px] bg-[var(--fnv-paper)]/85 p-3.5 flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between text-[13px] font-semibold text-[var(--fnv-ink)]">
                      <span>Tailor to job</span>
                      <span className="fnv-mono text-[9.5px] text-[var(--fnv-sage600)]">
                        AI · Honest mode
                      </span>
                    </div>

                    <div className="mt-2.5 flex items-center gap-2.5 rounded-[12px] border border-[#eee7da] bg-white p-3">
                      <div className="grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[9px] bg-[#1DB954] text-sm font-bold text-white">
                        S
                      </div>
                      <div className="min-w-0 text-[12.5px] leading-tight">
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
                      className="relative mx-auto mt-4 mb-1.5 grid h-[118px] w-[118px] place-items-center rounded-full"
                      style={{
                        background:
                          "conic-gradient(var(--fnv-sage600) 0 87%, #E8E1D3 87% 100%)",
                      }}
                    >
                      <div className="absolute inset-[10px] rounded-full bg-[var(--fnv-paper)]" />
                      <div className="relative text-center">
                        <span className="fnv-serif block text-[36px] leading-none text-[var(--fnv-ink)]">
                          87%
                        </span>
                        <span className="text-[10.5px] text-[var(--fnv-ink3)]">match</span>
                      </div>
                    </div>

                    <div className="fnv-mono mt-2 text-[10px] text-[var(--fnv-ink3)]">Keywords</div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <span className="rounded-full bg-[var(--fnv-sage100)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--fnv-forest)]">
                        design system
                      </span>
                      <span className="rounded-full bg-[var(--fnv-sage100)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--fnv-forest)]">
                        A/B testing
                      </span>
                      <span className="rounded-full bg-[var(--fnv-sage100)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--fnv-forest)]">
                        onboarding
                      </span>
                      <span className="rounded-full border border-dashed border-[var(--fnv-peach400)] bg-[var(--fnv-peach50)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--fnv-clay)]">
                        accessibility
                      </span>
                      <span className="rounded-full border border-dashed border-[var(--fnv-peach400)] bg-[var(--fnv-peach50)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--fnv-clay)]">
                        mentoring
                      </span>
                    </div>
                  </div>

                  <FarnaviPillButton
                    href={startHref}
                    size="sm"
                    className="mt-3.5 h-10 w-full text-[13.5px]"
                  >
                    Apply 4 honest suggestions
                  </FarnaviPillButton>
                </div>
              </div>

              {/* Hero Magnifying Lens + Dark Green Handle (exact v9 geometry over window) */}
              <div
                aria-hidden
                className="pointer-events-none hidden lg:block absolute left-[240px] top-[202px] z-20"
              >
                {/* Dark green handle */}
                <div
                  className="fnv-lens-handle absolute left-[170px] top-[174px] h-[116px] w-[22px] rounded-[12px] shadow-md"
                  style={{ transform: "rotate(-45deg)", transformOrigin: "top center" }}
                />
                {/* Circular glass lens */}
                <div className="relative grid h-[206px] w-[206px] place-items-center overflow-hidden rounded-full border-[7px] border-white/85 bg-[#FFFDF8]/94 shadow-[0_0_0_1.5px_rgba(46,70,54,0.25),inset_0_-20px_30px_rgba(200,190,170,0.25),0_30px_50px_-18px_rgba(30,45,35,0.5)]">
                  <div
                    className="pointer-events-none absolute inset-0 rounded-full"
                    style={{
                      background:
                        "radial-gradient(60% 40% at 35% 20%, rgba(255,255,255,0.75), transparent 60%)",
                    }}
                  />
                  <div className="relative px-6 text-[16.5px] leading-[1.45] text-[#2a2a2a]">
                    Led the redesign of rider onboarding,{" "}
                    <span className="fnv-ok">increasing activation by&nbsp;18%</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* =====================================================================
          SECTION 2: TEMPLATES SHOWCASE (v9 style + real 8 locked templates)
         ===================================================================== */}
      <section id="templates" className="fnv-tpls-bg relative py-16 sm:py-24">
        <div className="mx-auto max-w-4xl px-5 text-center">
          <div className="fnv-mono text-[var(--fnv-sage600)]">Resume templates</div>
          <h2 className="mt-4 fnv-serif text-[34px] sm:text-5xl md:text-[58px] font-light leading-[1.06] sm:leading-[1.04] tracking-[-0.025em]">
            Templates recruiters <em className="text-[var(--fnv-forest)]">and</em>{" "}
            <span className="fnv-sans font-semibold tracking-[-0.05em] text-[31px] sm:text-[46px] md:text-[54px]">
              ATS can read.
            </span>
          </h2>
          <p className="mx-auto mt-4 max-w-[600px] text-[15.5px] sm:text-[18px] leading-[1.55] text-[var(--fnv-ink2)]">
            Designed layouts for every style, with ATS-safe picks clearly marked. Switch anytime
            without retyping.
          </p>
        </div>

        {/* Interactive Fanned Carousel */}
        <div className="relative mx-auto mt-10 sm:mt-14 max-w-[1380px] px-4">
          <button
            type="button"
            aria-label="Previous template"
            onClick={() => shiftTemplate(-1)}
            className="fnv-glass absolute left-3 sm:left-8 top-1/2 z-20 grid h-10 w-10 sm:h-[52px] sm:w-[52px] -translate-y-1/2 place-items-center rounded-full text-[var(--fnv-ink)] transition hover:scale-105 cursor-pointer"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Next template"
            onClick={() => shiftTemplate(1)}
            className="fnv-glass absolute right-3 sm:right-8 top-1/2 z-20 grid h-10 w-10 sm:h-[52px] sm:w-[52px] -translate-y-1/2 place-items-center rounded-full text-[var(--fnv-ink)] transition hover:scale-105 cursor-pointer"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          <div className="flex items-center justify-center gap-5 sm:gap-7 py-4">
            {visibleSlots.map((offset) => {
              const idx = getOffsetIndex(offset);
              const tpl = LOCKED_TEMPLATES[idx];
              const isCenter = offset === 0;
              const isOuter = Math.abs(offset) === 2;
              const rotateDeg = offset * 2;

              return (
                <div
                  key={`${tpl.seriesId}-${offset}`}
                  onClick={() => !isCenter && setActiveTpl(idx)}
                  className={cn(
                    "relative shrink-0 transition-all duration-300",
                    isOuter && "hidden lg:block",
                    !isCenter && !isOuter && "hidden md:block",
                    isCenter
                      ? "z-10 w-[270px] sm:w-[320px]"
                      : "w-[235px] xl:w-[262px] opacity-90 hover:opacity-100 cursor-pointer"
                  )}
                  style={{
                    transform: isCenter
                      ? undefined
                      : `rotate(${rotateDeg}deg) translateY(${Math.abs(offset) * 14}px)`,
                  }}
                >
                  {isCenter && (
                    <Image
                      src="/marketing/sprig.webp"
                      alt=""
                      width={190}
                      height={94}
                      className="pointer-events-none absolute -right-8 -top-7 sm:-right-12 sm:-top-8 z-20 w-[124px] sm:w-[180px] rotate-[18deg] drop-shadow-[0_8px_10px_rgba(30,45,35,0.16)]"
                    />
                  )}

                  <div
                    className={cn(
                      "relative rounded-[22px] p-2.5 sm:p-3 transition-shadow",
                      isCenter
                        ? "bg-white/80 shadow-[0_40px_60px_-26px_rgba(34,53,42,0.5)] ring-[1.5px] ring-[var(--fnv-sage400)]"
                        : "bg-white/55 border border-white/80 shadow-[0_20px_40px_-22px_rgba(40,55,45,0.35)]"
                    )}
                  >
                    <div className="relative aspect-[210/297] w-full overflow-hidden rounded-[10px] bg-[var(--fnv-paper)]">
                      {/* Curated v9 color accent band along top of card */}
                      <div
                        aria-hidden
                        className="absolute inset-x-0 top-0 z-10 h-[4px]"
                        style={{ backgroundColor: tpl.accent }}
                      />
                      <Image
                        src={tpl.previewSrc}
                        alt={tpl.name}
                        fill
                        sizes={isCenter ? "320px" : "262px"}
                        className="object-cover object-top"
                      />
                    </div>

                    {isCenter && (
                      <div className="absolute inset-x-5 bottom-5 z-10 flex justify-center">
                        <FarnaviPillButton
                          href="/templates"
                          size="sm"
                          className="h-[42px] px-5 text-[14px]"
                        >
                          Use this template <ArrowRight className="h-3.5 w-3.5" />
                        </FarnaviPillButton>
                      </div>
                    )}
                  </div>

                  {/* Clean v9 single-line caption: Name + muted grey tag */}
                  <div className="mt-4 text-center text-[13.5px] font-semibold text-[var(--fnv-ink2)]">
                    {tpl.name}
                    <small className="ml-2 text-[12.5px] font-normal text-[var(--fnv-ink3)]">
                      {tpl.tag}
                    </small>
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
                  "h-[7px] rounded-full transition-all cursor-pointer",
                  i === activeTpl
                    ? "w-[26px] bg-[var(--fnv-forest)]"
                    : "w-[7px] bg-[#CFCABD] hover:bg-[var(--fnv-sage400)]"
                )}
              />
            ))}
          </div>

          {/* 3 Editorial Craft Features — NO white boxes (exact v9 layout & copy) */}
          <div className="mx-auto mt-10 sm:mt-12 grid max-w-[960px] grid-cols-3 gap-3 sm:gap-12 px-2">
            {[
              {
                img: "/marketing/check2.webp",
                text: "ATS-safe templates clearly marked, so you know before you apply",
              },
              {
                img: "/marketing/swatch2.webp",
                text: "Each design keeps its own curated colours and fonts",
              },
              {
                img: "/marketing/layouts2.webp",
                text: "One-page, two-column or multi-page layouts",
              },
            ].map((item) => (
              <div
                key={item.text}
                className="flex flex-col sm:flex-row items-center text-center sm:text-left gap-2 sm:gap-3.5"
              >
                <Image
                  src={item.img}
                  alt=""
                  width={104}
                  height={84}
                  className="h-14 w-[70px] sm:h-[84px] sm:w-[104px] shrink-0 object-contain"
                />
                <p className="text-[12px] sm:text-[15px] leading-[1.4] text-[var(--fnv-ink2)]">
                  {item.text}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 3: ATS COMPATIBILITY TRUST ROW (Exact v9 copy & names)
         ===================================================================== */}
      <div className="py-10 sm:py-14 px-5 text-center">
        <div className="fnv-mono text-[var(--fnv-ink3)]">
          Built for the applicant tracking systems recruiters use
        </div>
        <div className="mx-auto mt-5 flex max-w-5xl flex-wrap items-center justify-center gap-x-8 sm:gap-x-[62px] gap-y-3 text-[18px] sm:text-[24px] text-[#9AA096]">
          <span className="fnv-serif">Workday</span>
          <span className="fnv-sans font-bold tracking-[-0.04em]">Greenhouse</span>
          <span className="fnv-serif">Lever</span>
          <span className="fnv-sans font-bold tracking-[-0.04em]">iCIMS</span>
          <span className="fnv-serif">SmartRecruiters</span>
          <span className="fnv-sans font-bold tracking-[-0.04em]">Taleo</span>
        </div>
      </div>

      {/* =====================================================================
          SECTION 4: THREE CALM STEPS WITH CONTINUOUS SILK RIBBON
         ===================================================================== */}
      <section ref={s2Ref} id="how-it-works" className="fnv-s2-bg relative overflow-hidden py-16 sm:py-28">
        {/* Continuous Silk Ribbon behind cards (exact v9 swept geometry on desktop) */}
        {ribbonGeom && (
          <>
            <img
              src="/marketing/ribbon.webp"
              alt=""
              aria-hidden
              className="pointer-events-none hidden lg:block absolute z-0 w-auto max-w-none saturate-110 brightness-108 contrast-95 drop-shadow-[0_30px_40px_rgba(60,70,60,0.12)]"
              style={{
                height: `${ribbonGeom.heightA}px`,
                left: `${ribbonGeom.leftA}px`,
                top: `${ribbonGeom.topA}px`,
              }}
            />
            <div
              aria-hidden
              className="pointer-events-none hidden lg:block absolute z-0"
              style={{
                left: `${ribbonGeom.leftB}px`,
                top: `${ribbonGeom.topB}px`,
                WebkitMaskImage: "linear-gradient(180deg, #000 62%, transparent 82%)",
                maskImage: "linear-gradient(180deg, #000 62%, transparent 82%)",
              }}
            >
              <img
                src="/marketing/ribbon.webp"
                alt=""
                className="block w-auto max-w-none -scale-y-100 saturate-110 brightness-108 contrast-95 drop-shadow-[0_30px_40px_rgba(60,70,60,0.12)]"
                style={{ height: `${ribbonGeom.heightB}px` }}
              />
            </div>
          </>
        )}

        <div className="relative z-10 mx-auto max-w-[1200px] px-5">
          <div className="mx-auto max-w-2xl text-center">
            <div className="fnv-mono text-[var(--fnv-sage600)]">
              01 — 03 &nbsp;·&nbsp; How Farnavi works
            </div>
            <h2 className="mt-4 fnv-serif text-[34px] sm:text-5xl md:text-[64px] font-light leading-[1.06] sm:leading-[1.02] tracking-[-0.025em]">
              Write, check, tailor:
              <br />
              <em className="text-[var(--fnv-forest)]">three calm</em>{" "}
              <span className="fnv-sans font-semibold tracking-[-0.05em] text-[31px] sm:text-[46px] md:text-[58px]">
                steps.
              </span>
            </h2>
            <p className="mt-4 text-[15.5px] sm:text-[18px] leading-[1.55] text-[var(--fnv-ink2)]">
              Start fresh or upload your old resume, see what hiring software sees, then fit it to
              the job you want.
            </p>
          </div>

          {/* STEP 1: WRITE */}
          <div
            ref={row1Ref}
            className="mt-16 lg:mt-[180px] grid grid-cols-1 items-center gap-12 lg:grid-cols-2 lg:gap-[70px]"
          >
            <div className="fnv-step-halo">
              <div className="flex items-center gap-3">
                <span className="grid h-[34px] w-[34px] place-items-center rounded-full border border-[var(--fnv-sage400)] fnv-serif text-base text-[var(--fnv-forest)]">
                  1
                </span>
                <span className="fnv-mono text-[var(--fnv-ink3)]">Write</span>
              </div>
              <h3 className="mt-4 fnv-serif text-[30px] sm:text-[46px] font-light leading-[1.05] tracking-[-0.02em]">
                Start with what you&apos;ve <em className="text-[var(--fnv-forest)]">already</em>{" "}
                done.
              </h3>
              <p className="mt-4 max-w-[470px] text-[15.5px] sm:text-[17px] leading-[1.6] text-[var(--fnv-ink2)]">
                Import your LinkedIn, an old PDF or a messy draft. Farnavi organises it into clean,
                recruiter-ready sections in under a minute.
              </p>
              <ul className="mt-5 space-y-2.5 text-[15px] text-[var(--fnv-ink)]">
                <li className="flex items-center gap-2.5">
                  <span className="fnv-tick-dot" />
                  Reads PDF, DOCX and LinkedIn profiles
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="fnv-tick-dot" />
                  Keeps your words — rewrites only when you ask
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="fnv-tick-dot" />
                  Works in English for any market
                </li>
              </ul>
              <Link
                href={startHref}
                className="mt-6 inline-flex items-center gap-2 border-b-[1.5px] border-[var(--fnv-sage400)] pb-0.5 text-[15px] font-semibold text-[var(--fnv-forest)] hover:text-[var(--fnv-forest2)]"
              >
                Try the importer <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="relative z-10 min-h-[380px] sm:h-[500px] flex flex-col gap-4 sm:block">
              <Image
                src="/marketing/pen2.webp"
                alt=""
                width={260}
                height={114}
                className="pointer-events-none hidden sm:block absolute -left-8 -top-[108px] z-10 w-[240px] -rotate-[6deg]"
              />

              <div className="space-y-3 sm:space-y-0">
                <div className="fnv-glass sm:absolute sm:left-6 sm:top-[70px] flex w-full sm:w-[204px] items-center gap-3 rounded-[16px] px-4 py-3.5 text-sm font-semibold">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[#0A66C2] text-sm font-bold text-white">
                    in
                  </span>
                  <div>
                    LinkedIn
                    <span className="block text-xs font-normal text-[var(--fnv-ink3)]">
                      Profile imported
                    </span>
                  </div>
                </div>

                <div className="fnv-glass sm:absolute sm:left-6 sm:top-[200px] flex w-full sm:w-[204px] items-center gap-3 rounded-[16px] px-4 py-3.5 text-sm font-semibold">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[var(--fnv-clay)] text-xs font-bold text-white">
                    PDF
                  </span>
                  <div>
                    Old_resume.pdf
                    <span className="block text-xs font-normal text-[var(--fnv-ink3)]">
                      2 pages · parsed
                    </span>
                  </div>
                </div>

                <div className="fnv-glass sm:absolute sm:left-6 sm:top-[330px] flex w-full sm:w-[204px] items-center gap-3 rounded-[16px] px-4 py-3.5 text-sm font-semibold">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-[var(--fnv-sage600)] text-sm font-bold text-white">
                    ¶
                  </span>
                  <div>
                    Pasted notes
                    <span className="block text-xs font-normal text-[var(--fnv-ink3)]">
                      312 words
                    </span>
                  </div>
                </div>
              </div>

              <svg
                aria-hidden
                className="hidden sm:block absolute left-[228px] top-0 h-full w-[96px]"
                viewBox="0 0 110 500"
                fill="none"
              >
                <path
                  d="M0 104 C60 104 50 250 110 250 M0 234 C50 234 60 250 110 250 M0 364 C60 364 50 250 110 250"
                  stroke="#56705A"
                  strokeWidth="1.6"
                  strokeDasharray="5 6"
                />
                <circle cx="110" cy="250" r="5" fill="#2E4636" />
              </svg>

              <div className="fnv-glass hidden sm:inline-flex items-center gap-1.5 absolute right-4 top-6 z-20 rounded-full px-3 py-1.5 text-xs font-medium text-[var(--fnv-ink)]">
                <span className="text-[var(--fnv-sage600)]">●</span> Organised in 42s
              </div>

              <div className="sm:absolute sm:right-6 sm:top-[52px] w-full sm:w-[264px] sm:h-[396px] rounded-[6px] bg-[var(--fnv-paper)] p-5 shadow-[0_26px_50px_-20px_rgba(50,40,30,0.4)] sm:rotate-[2deg]">
                <div className="flex items-center justify-between">
                  <span className="fnv-serif text-[20px]">Lena Moradi</span>
                  <span className="sm:hidden text-[11px] font-medium text-[var(--fnv-sage600)]">
                    ● Organised in 42s
                  </span>
                </div>
                <div className="mt-2 h-1.5 w-3/5 rounded bg-[#ECE6DA]" />
                <div className="fnv-mono mt-4 text-[8px] text-[var(--fnv-sage600)]">EXPERIENCE</div>
                <div className="mt-2 space-y-1.5">
                  <div className="h-1.5 w-full rounded bg-[#ECE6DA]" />
                  <div className="h-1.5 w-5/6 rounded bg-[#ECE6DA]" />
                  <div className="h-1.5 w-full rounded bg-[#ECE6DA]" />
                  <div className="h-1.5 w-3/5 rounded bg-[#ECE6DA]" />
                </div>
                <div className="fnv-mono mt-4 text-[8px] text-[var(--fnv-sage600)]">EDUCATION</div>
                <div className="mt-2 space-y-1.5">
                  <div className="h-1.5 w-5/6 rounded bg-[#ECE6DA]" />
                  <div className="h-1.5 w-3/5 rounded bg-[#ECE6DA]" />
                </div>
                <div className="fnv-mono mt-4 text-[8px] text-[var(--fnv-sage600)]">SKILLS</div>
                <div className="mt-2 space-y-1.5">
                  <div className="h-1.5 w-full rounded bg-[#ECE6DA]" />
                  <div className="h-1.5 w-4/5 rounded bg-[#ECE6DA]" />
                  <div className="h-1.5 w-3/5 rounded bg-[#ECE6DA]" />
                </div>
              </div>

              <Image
                src="/marketing/stack2.webp"
                alt=""
                width={170}
                height={156}
                className="pointer-events-none hidden sm:block absolute left-[220px] top-[396px] z-10 w-[160px] rotate-[6deg]"
              />
            </div>
          </div>

          {/* STEP 2: CHECK */}
          <div
            ref={row2Ref}
            className="mt-20 lg:mt-[120px] grid grid-cols-1 items-center gap-12 lg:grid-cols-2 lg:gap-[70px]"
          >
            <div className="order-2 lg:order-1 relative z-10 min-h-[380px] sm:h-[500px]">
              <div className="w-full sm:absolute sm:left-6 sm:top-[44px] sm:w-[266px] sm:h-[418px] rounded-[6px] bg-[var(--fnv-paper)] p-5 text-[10px] leading-[1.55] text-[#444] shadow-[0_26px_50px_-20px_rgba(50,40,30,0.4)]">
                <div className="fnv-serif text-[20px] text-[var(--fnv-ink)]">Lena Moradi</div>
                <div className="text-[10px] font-semibold tracking-[0.06em] text-[var(--fnv-sage600)]">
                  PRODUCT DESIGNER
                </div>
                <p className="mt-3.5 font-medium text-[var(--fnv-ink)]">
                  Senior Product Designer, Tapsi — 2022–now
                </p>
                <p className="mt-1">
                  • Responsible for onboarding design and many other tasks across the team.
                </p>
                <p className="mt-1">• Built a design system used by 6 squads.</p>
                <p className="mt-1">• Ran usability sessions and research.</p>
                <p className="mt-2.5 font-medium text-[var(--fnv-ink)]">
                  Product Designer, Digikala — 2019/22
                </p>
                <p className="mt-1">• Checkout improvements that cut drop-off by 11%.</p>
              </div>

              {/* Step 2 Magnifying Lens + Dark Green Handle */}
              <div
                aria-hidden
                className="pointer-events-none hidden sm:block absolute left-[106px] top-[150px] z-20"
              >
                <div
                  className="fnv-lens-handle absolute left-[138px] top-[146px] h-[88px] w-[18px] rounded-[10px]"
                  style={{ transform: "rotate(-45deg)", transformOrigin: "top center" }}
                />
                <div className="relative grid h-[168px] w-[168px] place-items-center overflow-hidden rounded-full border-[6px] border-white/90 bg-[#FFFDF8]/92 shadow-[0_0_0_1.5px_rgba(46,70,54,0.3),0_24px_40px_-14px_rgba(30,45,35,0.45)]">
                  <div className="px-4 text-[14.5px] leading-[1.4] text-[#333]">
                    Responsible for{" "}
                    <span className="fnv-hl">onboarding design and many other tasks</span>
                  </div>
                </div>
              </div>

              <Image
                src="/marketing/glasses2.webp"
                alt=""
                width={230}
                height={134}
                className="pointer-events-none hidden sm:block absolute -left-10 top-[425px] z-20 w-[224px] -rotate-[7deg]"
              />

              <div className="mt-4 sm:mt-0 space-y-3 sm:space-y-0">
                <div className="fnv-glass sm:absolute sm:right-4 sm:top-[40px] sm:w-[236px] rounded-[14px] px-3.5 py-3 text-[13px] leading-[1.35]">
                  <div className="fnv-mono text-[10px] text-[var(--fnv-clay)]">WEAK BULLET</div>
                  &ldquo;Responsible for…&rdquo; hides your impact. Add the result you achieved.
                  <span className="mt-2 inline-block rounded-full bg-[var(--fnv-sage100)] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--fnv-forest)]">
                    Rewrite with my numbers
                  </span>
                </div>

                <div className="fnv-glass sm:absolute sm:right-4 sm:top-[176px] sm:w-[236px] rounded-[14px] px-3.5 py-3 text-[13px] leading-[1.35]">
                  <div className="fnv-mono text-[10px] text-[#A88A3E]">FORMAT</div>
                  Date styles are inconsistent (2019/22 vs 2022–now).
                  <span className="mt-2 inline-block rounded-full bg-[var(--fnv-sage100)] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--fnv-forest)]">
                    Fix all dates
                  </span>
                </div>

                <div className="fnv-glass sm:absolute sm:right-5 sm:bottom-[30px] sm:w-[248px] flex items-center gap-3.5 rounded-[16px] p-4">
                  <span className="fnv-serif text-[44px] leading-none text-[var(--fnv-ink)]">
                    72
                  </span>
                  <div className="text-[12.5px] leading-[1.4]">
                    <b className="font-semibold text-[var(--fnv-ink)]">Good start</b>
                    <span className="block text-[var(--fnv-ink3)]">2 fixes → est. 91</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="order-1 lg:order-2 fnv-step-halo">
              <div className="flex items-center gap-3">
                <span className="grid h-[34px] w-[34px] place-items-center rounded-full border border-[var(--fnv-sage400)] fnv-serif text-base text-[var(--fnv-forest)]">
                  2
                </span>
                <span className="fnv-mono text-[var(--fnv-ink3)]">Check</span>
              </div>
              <h3 className="mt-4 fnv-serif text-[30px] sm:text-[46px] font-light leading-[1.05] tracking-[-0.02em]">
                See what recruiters&apos; software <em className="text-[var(--fnv-forest)]">really</em>{" "}
                sees.
              </h3>
              <p className="mt-4 max-w-[470px] text-[15.5px] sm:text-[17px] leading-[1.6] text-[var(--fnv-ink2)]">
                Our lens reads your resume like an applicant tracking system and a hiring manager at
                once — then explains every fix in plain words.
              </p>
              <ul className="mt-5 space-y-2.5 text-[15px] text-[var(--fnv-ink)]">
                <li className="flex items-center gap-2.5">
                  <span className="fnv-tick-dot" />
                  Checks headings, keywords and formatting
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="fnv-tick-dot" />
                  Line-by-line feedback, not a mystery score
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="fnv-tick-dot" />
                  Free, unlimited checks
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
          <div
            ref={row3Ref}
            className="mt-20 lg:mt-[120px] grid grid-cols-1 items-center gap-12 lg:grid-cols-2 lg:gap-[70px]"
          >
            <div className="fnv-step-halo">
              <div className="flex items-center gap-3">
                <span className="grid h-[34px] w-[34px] place-items-center rounded-full border border-[var(--fnv-sage400)] fnv-serif text-base text-[var(--fnv-forest)]">
                  3
                </span>
                <span className="fnv-mono text-[var(--fnv-ink3)]">Tailor</span>
              </div>
              <h3 className="mt-4 fnv-serif text-[30px] sm:text-[46px] font-light leading-[1.05] tracking-[-0.02em]">
                One resume, <em className="text-[var(--fnv-forest)]">tailored</em> to every role.
              </h3>
              <p className="mt-4 max-w-[470px] text-[15.5px] sm:text-[17px] leading-[1.6] text-[var(--fnv-ink2)]">
                Paste a job post. Farnavi highlights what matters, reorders your strengths and
                suggests edits — you approve every word before it changes.
              </p>
              <ul className="mt-5 space-y-2.5 text-[15px] text-[var(--fnv-ink)]">
                <li className="flex items-center gap-2.5">
                  <span className="fnv-tick-dot" />
                  Side-by-side changes you can accept or reject
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="fnv-tick-dot" />
                  Matching cover letter in the same voice
                </li>
                <li className="flex items-center gap-2.5">
                  <span className="fnv-tick-dot" />
                  Version history for every application
                </li>
              </ul>
              <Link
                href={startHref}
                className="mt-6 inline-flex items-center gap-2 border-b-[1.5px] border-[var(--fnv-sage400)] pb-0.5 text-[15px] font-semibold text-[var(--fnv-forest)] hover:text-[var(--fnv-forest2)]"
              >
                Tailor to a job <ArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="relative z-10 min-h-[380px] sm:h-[500px]">
              <Image
                src="/marketing/compass2.webp"
                alt=""
                width={170}
                height={114}
                className="pointer-events-none hidden sm:block absolute -left-10 -top-[82px] z-10 w-[164px] -rotate-[8deg]"
              />

              <div className="grid grid-cols-1 gap-4 sm:block">
                <div className="fnv-glass sm:absolute sm:left-4 sm:top-[40px] sm:w-[254px] sm:h-[416px] rounded-[18px] p-4.5 text-[12.5px] leading-[1.6] text-[var(--fnv-ink2)]">
                  <div className="fnv-mono text-[10px] text-[var(--fnv-ink3)]">
                    Job post · Spotify
                  </div>
                  <p className="mt-2.5 font-semibold text-[var(--fnv-ink)]">
                    Senior Product Designer
                  </p>
                  <p className="mt-2">
                    You&apos;ll own end-to-end{" "}
                    <span className="rounded bg-[var(--fnv-sage400)]/35 px-1 font-semibold text-[var(--fnv-forest)]">
                      onboarding
                    </span>{" "}
                    experiences, evolve our{" "}
                    <span className="rounded bg-[var(--fnv-sage400)]/35 px-1 font-semibold text-[var(--fnv-forest)]">
                      design system
                    </span>
                    , and run{" "}
                    <span className="rounded bg-[var(--fnv-sage400)]/35 px-1 font-semibold text-[var(--fnv-forest)]">
                      A/B testing
                    </span>{" "}
                    with data partners.
                  </p>
                  <p className="mt-2">
                    You care about{" "}
                    <span className="rounded bg-[var(--fnv-peach400)]/35 px-1 font-semibold text-[var(--fnv-clay)]">
                      accessibility
                    </span>{" "}
                    and enjoy{" "}
                    <span className="rounded bg-[var(--fnv-peach400)]/35 px-1 font-semibold text-[var(--fnv-clay)]">
                      mentoring
                    </span>{" "}
                    other designers.
                  </p>
                  <p className="mt-2 text-[var(--fnv-ink3)]">Stockholm · Hybrid</p>
                </div>

                {/* Dashed connector line */}
                <div
                  aria-hidden
                  className="hidden sm:block absolute left-[268px] top-[200px] z-10 h-[2px] w-[76px]"
                  style={{
                    background:
                      "repeating-linear-gradient(90deg, var(--fnv-sage600) 0 6px, transparent 6px 12px)",
                  }}
                />

                <div className="sm:absolute sm:right-4 sm:top-[70px] sm:w-[286px] rounded-[18px] bg-[var(--fnv-paper)] p-4.5 text-[12.5px] leading-[1.55] shadow-[0_26px_50px_-20px_rgba(50,40,30,0.35)]">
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
                    Based on your note: &ldquo;helped juniors use the system&rdquo;
                  </p>
                  <div className="mt-3.5 flex gap-2">
                    <span className="rounded-full bg-[var(--fnv-forest)] px-3 py-1.5 text-[12px] font-semibold text-white">
                      Accept
                    </span>
                    <span className="rounded-full bg-[#F1ECE2] px-3 py-1.5 text-[12px] font-semibold text-[var(--fnv-ink)]">
                      Edit
                    </span>
                    <span className="rounded-full bg-[#F1ECE2] px-3 py-1.5 text-[12px] font-semibold text-[var(--fnv-ink)]">
                      Skip
                    </span>
                  </div>
                </div>
              </div>

              <Image
                src="/marketing/tape2.webp"
                alt=""
                width={260}
                height={148}
                className="pointer-events-none hidden sm:block absolute right-0 top-[406px] z-10 w-[250px] -rotate-[6deg]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 5: DARK "THE FARNAVI PROMISE" BAND (NEW — fluid/promise.webp)
         ===================================================================== */}
      <div className="px-2.5 sm:px-6 my-4">
        <section className="fnv-promise-band relative mx-auto max-w-[1392px] overflow-hidden rounded-[28px] sm:rounded-[40px] py-16 sm:py-28 px-5 sm:px-10">
          <div className="mx-auto grid max-w-[1160px] grid-cols-1 items-center gap-10 lg:grid-cols-2 lg:gap-20">
            {/* Left copy */}
            <div className="text-center lg:text-left">
              <div className="fnv-mono text-[var(--fnv-peach)]">The Farnavi promise</div>
              <h2 className="mt-4 fnv-serif text-[34px] sm:text-5xl lg:text-[60px] font-light leading-[1.05] tracking-[-0.025em] text-[#F6F1E7]">
                Tailoring that <em className="text-[var(--fnv-peach)]">never</em> invents
                experience.
              </h2>
              <p className="mx-auto lg:mx-0 mt-5 max-w-[500px] text-[15.5px] sm:text-[18px] leading-[1.6] text-[#F3EFE6]/80">
                Some AI tools pad resumes with skills you don&apos;t have, and that can cost you in
                the interview. Farnavi only reorders, rewords and highlights what&apos;s true. You
                approve every change before it&apos;s saved.
              </p>
              <div className="mt-7">
                <Link
                  href={startHref}
                  className="fnv-btn-light inline-flex h-[52px] sm:h-[54px] items-center gap-2.5 rounded-full px-7 text-[15.5px] sm:text-base font-semibold tracking-[-0.01em]"
                >
                  <span>Tailor my resume</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>

            {/* Right Honest Diff Card + Botanical Mark */}
            <div className="relative mx-auto w-full max-w-[540px]">
              <Image
                src="/marketing/mark.webp"
                alt=""
                width={52}
                height={70}
                className="pointer-events-none absolute -right-1 -top-9 sm:-right-6 sm:-top-11 z-20 h-[52px] sm:h-[70px] w-auto rotate-[12deg] brightness-0 invert opacity-85"
              />

              <div className="relative rounded-[26px] border border-white/60 bg-[#FBF8F2]/95 p-5 sm:p-7 text-[var(--fnv-ink)] shadow-[0_40px_80px_-40px_rgba(0,0,0,0.6)]">
                <div className="fnv-mono text-[10.5px] text-[var(--fnv-ink3)]">
                  Job post asks for
                </div>

                <div className="mt-3 mb-4 flex flex-wrap gap-2">
                  <span className="rounded-full bg-[var(--fnv-sage100)] px-3 py-1 text-[12px] font-medium text-[var(--fnv-forest)]">
                    Figma
                  </span>
                  <span className="rounded-full bg-[var(--fnv-sage100)] px-3 py-1 text-[12px] font-medium text-[var(--fnv-forest)]">
                    Design systems
                  </span>
                  <span className="rounded-full border border-dashed border-[var(--fnv-peach400)] bg-[var(--fnv-peach50)] px-3 py-1 text-[12px] font-medium text-[var(--fnv-clay)]">
                    Kubernetes
                  </span>
                </div>

                <div className="space-y-2.5">
                  <div className="rounded-[14px] bg-[var(--fnv-paper)] px-4 py-3 text-sm">
                    <b className="block font-semibold text-[var(--fnv-forest)]">
                      ✓ Figma, Design systems
                    </b>
                    <span className="text-[13px] text-[var(--fnv-ink2)]">
                      Found in your resume · moved to the top
                    </span>
                  </div>

                  <div className="rounded-[14px] bg-[var(--fnv-paper)] px-4 py-3 text-sm">
                    <b className="block font-semibold text-[var(--fnv-clay)]">✕ Kubernetes</b>
                    <span className="text-[13px] text-[var(--fnv-ink2)]">
                      Not in your experience · we won&apos;t add it
                    </span>
                  </div>

                  <div className="rounded-[14px] bg-[var(--fnv-sage50)] px-4 py-3 text-sm">
                    <b className="fnv-mono mb-1 block text-[10.5px] font-medium text-[var(--fnv-sage600)]">
                      Sage suggests
                    </b>
                    <span className="text-[13px] text-[var(--fnv-ink2)]">
                      Mention your real work with developers on the design-to-code handoff instead.
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* =====================================================================
          SECTION 6: BEYOND THE RESUME — 5 GLOSSY FLUID BENTO TILES
         ===================================================================== */}
      <section className="fnv-b4-bg relative py-16 sm:py-24">
        <Image
          src="/marketing/plane2.webp"
          alt=""
          width={220}
          height={110}
          className="pointer-events-none hidden md:block absolute right-8 lg:right-20 top-8 w-[140px] lg:w-[220px] -rotate-[4deg]"
        />

        <div className="mx-auto max-w-[1180px] px-5">
          <div className="mx-auto max-w-[820px] text-center">
            <div className="fnv-mono text-[var(--fnv-sage600)]">Beyond the resume</div>
            <h2 className="mt-4 fnv-serif text-[34px] sm:text-5xl md:text-[64px] font-light leading-[1.06] sm:leading-[1.02] tracking-[-0.025em]">
              Everything your job search needs,{" "}
              <em className="text-[var(--fnv-forest)]">in one place</em>.
            </h2>
            <p className="mx-auto mt-4 max-w-[600px] text-[15.5px] sm:text-[18px] leading-[1.55] text-[var(--fnv-ink2)]">
              Your resume, your applications, the right roles and the next interview, all in one
              calm workspace.
            </p>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-[1.25fr_1fr_1fr]">
            {/* 1. Tall Left Tile: Job Tracker (fluid/tracker.webp) */}
            <div className="fnv-fluid-tile fnv-tile-tk flex flex-col rounded-[26px] p-6 lg:row-span-2">
              <span className="fnv-mono text-[var(--fnv-ter)]">Job tracker</span>
              <h3 className="mt-2.5 fnv-serif text-[23px] sm:text-[25px] font-normal leading-[1.15]">
                Every application, deadline and next step on one board.
              </h3>
              <p className="mt-2 text-[14.5px] leading-[1.5] text-[var(--fnv-ink2)]">
                See which resume you sent, who replied, and what to do next.
              </p>

              <div className="my-6 grid flex-1 grid-cols-3 gap-2 sm:gap-2.5">
                <div className="rounded-[16px] bg-[var(--fnv-sage50)]/75 p-2.5">
                  <div className="fnv-mono mb-2 text-[9px] text-[var(--fnv-ink3)]">Saved · 4</div>
                  <div className="fnv-tile-card-shadow mb-2 rounded-[12px] bg-[var(--fnv-paper)] p-2.5 text-[12px]">
                    <b className="block font-semibold">Zalando</b>
                    <span className="text-[11px] text-[var(--fnv-ink3)]">Product Designer</span>
                  </div>
                  <div className="fnv-tile-card-shadow rounded-[12px] bg-[var(--fnv-paper)] p-2.5 text-[12px]">
                    <b className="block font-semibold">Spotify</b>
                    <span className="text-[11px] text-[var(--fnv-ink3)]">UX Researcher</span>
                  </div>
                </div>

                <div className="rounded-[16px] bg-[var(--fnv-sage50)]/75 p-2.5">
                  <div className="fnv-mono mb-2 text-[9px] text-[var(--fnv-ink3)]">Applied · 6</div>
                  <div className="fnv-tile-card-shadow mb-2 rounded-[12px] bg-[var(--fnv-paper)] p-2.5 text-[12px]">
                    <b className="block font-semibold">Booking.com</b>
                    <span className="text-[11px] text-[var(--fnv-ink3)]">Amsterdam</span>
                    <span className="mt-1.5 inline-block rounded-full bg-[var(--fnv-peach50)] px-2 py-0.5 text-[10px] font-semibold text-[var(--fnv-clay)]">
                      Follow up Thu
                    </span>
                  </div>
                  <div className="fnv-tile-card-shadow rounded-[12px] bg-[var(--fnv-paper)] p-2.5 text-[12px]">
                    <b className="block font-semibold">Klarna</b>
                    <span className="text-[11px] text-[var(--fnv-ink3)]">Stockholm</span>
                  </div>
                </div>

                <div className="rounded-[16px] bg-[var(--fnv-sage50)]/75 p-2.5">
                  <div className="fnv-mono mb-2 text-[9px] text-[var(--fnv-ink3)]">
                    Interview · 1
                  </div>
                  <div className="fnv-tile-card-shadow rounded-[12px] bg-[var(--fnv-paper)] p-2.5 text-[12px] ring-[1.5px] ring-[var(--fnv-sage400)]">
                    <b className="block font-semibold">N26</b>
                    <span className="text-[11px] text-[var(--fnv-ink3)]">Berlin · Wed 11:00</span>
                    <span className="mt-1.5 inline-block rounded-full bg-[var(--fnv-sage100)] px-2 py-0.5 text-[10px] font-semibold text-[var(--fnv-forest)]">
                      Prep ready
                    </span>
                  </div>
                </div>
              </div>

              <Link
                href="/tracker"
                className="inline-flex w-fit items-center gap-2 border-b-[1.5px] border-[var(--fnv-sage400)] pb-0.5 text-[15px] font-semibold text-[var(--fnv-forest)]"
              >
                Open the tracker <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            {/* 2. Top-Middle Tile: Job Matches (fluid/matches.webp) */}
            <div className="fnv-fluid-tile fnv-tile-tm rounded-[26px] p-6">
              <span className="fnv-mono text-[var(--fnv-mistblue)]">Job matches</span>
              <h3 className="mt-2.5 fnv-serif text-[23px] sm:text-[25px] font-normal leading-[1.15]">
                Roles that fit, with a heads-up on stale posts.
              </h3>
              <div className="mt-4 space-y-2.5 text-[13px]">
                <div className="fnv-tile-card-shadow flex items-center justify-between rounded-[14px] bg-[var(--fnv-paper)] px-3.5 py-2.5">
                  <div>
                    <b className="block font-semibold">Senior UX Designer</b>
                    <span className="text-[11.5px] text-[var(--fnv-ink3)]">
                      Delivery Hero · Berlin
                    </span>
                  </div>
                  <span className="fnv-serif text-[18px] text-[var(--fnv-mistblue)]">88%</span>
                </div>
                <div className="fnv-tile-card-shadow flex items-center justify-between rounded-[14px] bg-[var(--fnv-paper)] px-3.5 py-2.5">
                  <div>
                    <b className="block font-semibold">Product Designer</b>
                    <span className="text-[11.5px] text-[var(--fnv-ink3)]">
                      Revolut · Remote EU
                    </span>
                  </div>
                  <span className="fnv-serif text-[18px] text-[var(--fnv-mistblue)]">81%</span>
                </div>
                <div className="fnv-tile-card-shadow flex items-center justify-between rounded-[14px] bg-[var(--fnv-paper)] px-3.5 py-2.5 opacity-75">
                  <div>
                    <b className="block font-semibold">UI Designer</b>
                    <span className="text-[11.5px] text-[var(--fnv-ink3)]">Posted 94 days ago</span>
                  </div>
                  <span className="rounded-full bg-[var(--fnv-peach50)] px-2.5 py-1 text-[11px] font-semibold text-[var(--fnv-clay)]">
                    Looks stale
                  </span>
                </div>
              </div>
            </div>

            {/* 3. Top-Right Tile: Interview Prep (fluid/interview.webp) */}
            <div className="fnv-fluid-tile fnv-tile-ti rounded-[26px] p-6">
              <span className="fnv-mono text-[var(--fnv-hea)]">Interview prep</span>
              <h3 className="mt-2.5 fnv-serif text-[23px] sm:text-[25px] font-normal leading-[1.15]">
                Practice questions for the role you applied to.
              </h3>
              <div className="fnv-tile-card-shadow mt-4 rounded-[16px] bg-[var(--fnv-paper)] p-4 fnv-serif text-[17px] leading-[1.4] text-[var(--fnv-ink)]">
                &ldquo;Tell me about a time you changed a team&apos;s mind with research.&rdquo;
                <small className="mt-2.5 block fnv-sans text-[11.5px] text-[var(--fnv-ink3)]">
                  From the N26 job post · STAR draft from your resume
                </small>
              </div>
            </div>

            {/* 4. Bottom-Middle Tile: Cover Letter (fluid/cover.webp) */}
            <div className="fnv-fluid-tile fnv-tile-tcl rounded-[26px] p-6">
              <span className="fnv-mono text-[var(--fnv-saf)]">Cover letter</span>
              <h3 className="mt-2.5 fnv-serif text-[23px] sm:text-[25px] font-normal leading-[1.15]">
                A first draft in your voice.
              </h3>
              <div className="fnv-tile-card-shadow mt-5 -rotate-[1.5deg] rounded-[12px] bg-[var(--fnv-paper)] p-4.5">
                <div className="space-y-2.5">
                  <div className="h-[7px] w-full rounded bg-[#E9E2D5]" />
                  <div className="h-[7px] w-full rounded bg-[#E9E2D5]" />
                  <div className="h-[7px] w-4/5 rounded bg-[#E9E2D5]" />
                  <div className="h-[7px] w-full rounded bg-[#E9E2D5]" />
                  <div className="h-[7px] w-3/5 rounded bg-[#E9E2D5]" />
                </div>
              </div>
            </div>

            {/* 5. Bottom-Right Tile: Sage · Your AI Guide (fluid/sagetile.webp) */}
            <div className="fnv-fluid-tile fnv-tile-sage rounded-[26px] p-6">
              <span className="fnv-mono text-[var(--fnv-sage600)]">Sage · your AI guide</span>
              <h3 className="mt-2.5 fnv-serif text-[23px] sm:text-[25px] font-normal leading-[1.15]">
                Ask what to fix, or how to explain a gap.
              </h3>
              <div className="mt-4 ml-auto max-w-[88%] rounded-[16px] rounded-br-[4px] bg-[var(--fnv-forest)] px-3.5 py-2.5 text-[13px] leading-[1.45] text-[#F3EFE6]">
                Make my Klarna bullets sound less junior
              </div>
              <div className="fnv-tile-card-shadow mt-2.5 max-w-[88%] rounded-[16px] rounded-bl-[4px] bg-[var(--fnv-paper)] px-3.5 py-2.5 text-[13px] leading-[1.45] text-[var(--fnv-ink)]">
                Done — 3 lines rewritten from your real projects. Review them?
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 7: PRIVACY BAND (Exact v9 "Your story stays yours.")
         ===================================================================== */}
      <section className="fnv-s5-bg py-16 sm:py-20">
        <div className="mx-auto max-w-[1080px] px-5">
          <div className="text-center">
            <div className="fnv-mono text-[var(--fnv-sage600)]">Privacy</div>
            <h2 className="mt-4 fnv-serif text-[34px] sm:text-5xl md:text-[64px] font-light leading-[1.06] sm:leading-[1.02] tracking-[-0.025em]">
              Your story <em className="text-[var(--fnv-forest)]">stays yours</em>.
            </h2>
          </div>

          <div className="mt-10 sm:mt-14 grid grid-cols-1 gap-4 sm:gap-5 md:grid-cols-3">
            <div className="fnv-glass2 rounded-[22px] p-6">
              <div className="grid h-[42px] w-[42px] place-items-center rounded-[14px] bg-[var(--fnv-sage100)] text-[19px] text-[var(--fnv-forest)]">
                ⌂
              </div>
              <h4 className="mt-4 fnv-serif text-[22px] font-normal text-[var(--fnv-ink)]">
                Used only to help you
              </h4>
              <p className="mt-2 text-[14.5px] leading-[1.55] text-[var(--fnv-ink2)]">
                Your resume and job data power your own tools. Never sold, never shared with
                recruiters.
              </p>
            </div>

            <div className="fnv-glass2 rounded-[22px] p-6">
              <div className="grid h-[42px] w-[42px] place-items-center rounded-[14px] bg-[var(--fnv-sage100)] text-[19px] text-[var(--fnv-forest)]">
                ⇩
              </div>
              <h4 className="mt-4 fnv-serif text-[22px] font-normal text-[var(--fnv-ink)]">
                Export or delete anytime
              </h4>
              <p className="mt-2 text-[14.5px] leading-[1.55] text-[var(--fnv-ink2)]">
                Download everything, or erase your account and documents for good, from settings.
              </p>
            </div>

            <div className="fnv-glass2 rounded-[22px] p-6">
              <div className="grid h-[42px] w-[42px] place-items-center rounded-[14px] bg-[var(--fnv-sage100)] text-[19px] text-[var(--fnv-forest)]">
                ◎
              </div>
              <h4 className="mt-4 fnv-serif text-[22px] font-normal text-[var(--fnv-ink)]">
                Clear about AI
              </h4>
              <p className="mt-2 text-[14.5px] leading-[1.55] text-[var(--fnv-ink2)]">
                Our privacy policy names the AI service we use and what it sees.{" "}
                <Link
                  href="/privacy"
                  className="underline underline-offset-4 text-[var(--fnv-ink)] hover:text-[var(--fnv-forest)]"
                >
                  Read the policy
                </Link>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 8: PRICING (v9 Look + coins2.webp, Real 4-Tier Cards Preserved)
         ===================================================================== */}
      <section className="fnv-s6-bg relative py-16 sm:py-24">
        {/* coins2 illustration — left on desktop, centered above on mobile */}
        <Image
          src="/marketing/coins2.webp"
          alt=""
          width={184}
          height={204}
          className="pointer-events-none mx-auto mb-3 block w-[108px] xl:mb-0 xl:absolute xl:left-6 2xl:left-16 xl:top-[245px] xl:w-[170px] xl:-rotate-[4deg]"
        />

        <div className="relative z-10 mx-auto max-w-[1160px] px-5">
          <div className="mx-auto max-w-2xl text-center">
            <div className="fnv-mono text-[var(--fnv-sage600)]">Pricing</div>
            <h2 className="mt-4 fnv-serif text-[34px] sm:text-5xl md:text-[64px] font-light leading-[1.06] sm:leading-[1.02] tracking-[-0.025em]">
              Start free. <em className="text-[var(--fnv-forest)]">Grow</em> when you&apos;re
              ready.
            </h2>
            <p className="mt-3.5 text-[15.5px] sm:text-[17px] text-[var(--fnv-ink2)]">
              One-time payment. Zero auto-renewal. No surprise charges.
            </p>
          </div>

          {/* 4 Real Pricing Cards (EXACT prices, names, bullets & buttons preserved) */}
          <div className="mt-10 sm:mt-12 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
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

            {/* 90-Day Job Hunt Pass — v9 Pro Card Highlight */}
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
            Prices in USD · Upgrade only when you want more ·{" "}
            <Link href="/refund" className="underline underline-offset-4 hover:text-[var(--fnv-ink)]">
              14-day refund policy
            </Link>
          </p>
        </div>
      </section>

      {/* =====================================================================
          SECTION 9: FAQ (v9 SEO Questions + lamp2.webp + Sans Font + +/- Icon)
         ===================================================================== */}
      <section className="relative py-14 sm:py-24">
        <div className="relative mx-auto max-w-[1180px] px-5">
          {/* Lamp illustration — right on desktop, centered above on mobile */}
          <Image
            src="/marketing/lamp2.webp"
            alt=""
            width={210}
            height={225}
            className="pointer-events-none mx-auto mb-4 block w-[120px] lg:mb-0 lg:absolute lg:right-4 xl:right-8 lg:top-[116px] lg:w-[205px]"
          />

          <div className="text-center">
            <h2 className="fnv-serif text-[34px] sm:text-5xl md:text-[64px] font-light leading-[1.06] sm:leading-[1.02] tracking-[-0.025em]">
              Questions, <em className="text-[var(--fnv-forest)]">answered</em>.
            </h2>
          </div>

          {/* FAQ list shifted slightly left on desktop to balance lamp2 on right */}
          <div className="mx-auto mt-9 sm:mt-11 max-w-[820px] lg:ml-14 xl:ml-[120px] lg:mr-auto">
            {V9_FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="border-b border-[var(--fnv-hairline)]">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="fnv-sans flex w-full items-center justify-between gap-4 py-5 px-1 text-left text-[15.5px] sm:text-[17px] font-medium text-[var(--fnv-ink)] hover:text-[var(--fnv-forest)] transition-colors cursor-pointer"
                  >
                    <span>{item.q}</span>
                    <span
                      aria-hidden
                      className="shrink-0 text-[22px] leading-none font-normal text-[var(--fnv-sage600)]"
                    >
                      {isOpen ? "−" : "+"}
                    </span>
                  </button>
                  {isOpen && (
                    <p className="pb-5 px-1 text-[15px] leading-[1.6] text-[var(--fnv-ink2)]">
                      {item.a}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* =====================================================================
          SECTION 10: FINAL CTA & TORN FOOTER
         ===================================================================== */}
      <MarketingFooter variant="torn" />
    </div>
  );
}