"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Sparkles, Search, Columns3, FileText, CalendarDays, Mail, Clock, CheckCircle2, Bookmark } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { MarketingNavbar } from "@/components/marketing/navbar";
import { BentoGrid, BentoCard } from "@/components/ui/bento-grid";
import { Carousel, CarouselContent, CarouselItem, type CarouselApi } from "@/components/ui/carousel";
import { MarketingFooter } from "@/components/marketing/footer";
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


const BENTO_MATCH_JOBS: { title: string; meta: string; score?: number; stale?: boolean }[] = [
  { title: "Senior UX Designer", meta: "Delivery Hero · Berlin", score: 88 },
  { title: "Product Designer", meta: "Revolut · Remote EU", score: 81 },
  { title: "UI Designer", meta: "Posted 94 days ago", stale: true },
  { title: "UX Researcher", meta: "Spotify · Stockholm", score: 84 },
  { title: "Design Lead", meta: "Klarna · Stockholm", score: 76 },
  { title: "Product Designer", meta: "Zalando · Berlin", score: 79 },
  { title: "Service Designer", meta: "Booking.com · Amsterdam", score: 73 },
];

const BENTO_MATCH_ROWS = [
  { id: "mq1", offset: 0, dirClass: "" },
  { id: "mq2", offset: 3, dirClass: "is-rev" },
  { id: "mq3", offset: 5, dirClass: "is-slow" },
];

const BENTO_TRACKER_EVENTS = [
  { kind: "mail", title: "Klarna replied", sub: "Product Designer · invite to chat", time: "2m", bg: "#F6DDD5", fg: "#A9573F" },
  { kind: "cal", title: "Interview booked", sub: "N26 · Wed 11:00", time: "1h", bg: "#E8E2F4", fg: "#5E5490" },
  { kind: "clock", title: "Follow up with Booking.com", sub: "No reply after 7 days", time: "Thu", bg: "#F6E7BE", fg: "#9A7420" },
  { kind: "check", title: "Applied to Zalando", sub: "Sent: Resume · Product v3", time: "Mon", bg: "#E0E8DA", fg: "#2E4636" },
  { kind: "mark", title: "Saved Spotify role", sub: "UX Researcher · 84% match", time: "Sun", bg: "#DDEAF2", fg: "#365F79" },
];

const BENTO_SAGE_CHAT = [
  { from: "me", text: "Make my Klarna bullets sound less junior" },
  { from: "ai", text: "Done. 3 lines rewritten from your real projects. Review them?" },
  { from: "me", text: "How do I explain my 6-month gap?" },
];

export function LandingPage() {
  const { authenticated } = useStore();
  const [activeTpl, setActiveTpl] = useState(1);
  const [bentoTrackerFeed, setBentoTrackerFeed] = useState(() =>
    BENTO_TRACKER_EVENTS.map((ev, idx) => ({ ...ev, uid: idx })).reverse()
  );

  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return;
    }
    let counter = BENTO_TRACKER_EVENTS.length;
    const timer = window.setInterval(() => {
      const nextEv = BENTO_TRACKER_EVENTS[counter % BENTO_TRACKER_EVENTS.length];
      const uid = counter++;
      setBentoTrackerFeed((prev) => [{ ...nextEv, uid }, ...prev.slice(0, 5)]);
    }, 2200);
    return () => window.clearInterval(timer);
  }, []);
 // Single Column centered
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
  const [carouselApi, setCarouselApi] = useState<CarouselApi>();
  const tweenNodesRef = useRef<(HTMLDivElement | null)[]>([]);
  const slideZRef = useRef<(HTMLDivElement | null)[]>([]);

  const shiftTemplate = useCallback(
    (delta: number) => {
      if (carouselApi) {
        if (delta > 0) carouselApi.scrollNext();
        else carouselApi.scrollPrev();
      } else {
        setActiveTpl((prev) => (prev + delta + LOCKED_TEMPLATES.length) % LOCKED_TEMPLATES.length);
      }
    },
    [carouselApi]
  );

  const goToTemplate = useCallback(
    (idx: number) => {
      if (carouselApi) {
        carouselApi.scrollTo(idx);
      } else {
        setActiveTpl(idx);
      }
    },
    [carouselApi]
  );

  const applyEmblaTween = useCallback((api: CarouselApi) => {
    if (!api) return;
    const engine = api.internalEngine();
    const scrollProgress = api.scrollProgress();
    const snapList = api.scrollSnapList();
    const total = LOCKED_TEMPLATES.length;

    snapList.forEach((scrollSnap, snapIndex) => {
      const baseDiff = scrollSnap - scrollProgress;
      const slidesInSnap = engine.slideRegistry[snapIndex] || [];

      slidesInSnap.forEach((slideIndex) => {
        let diffToTarget = baseDiff;
        if (engine.options.loop) {
          engine.slideLooper.loopPoints.forEach((loopItem) => {
            const target = loopItem.target();
            if (slideIndex === loopItem.index && target !== 0) {
              const sign = Math.sign(target);
              if (sign === -1) diffToTarget = scrollSnap - (1 + scrollProgress);
              if (sign === 1) diffToTarget = scrollSnap + (1 - scrollProgress);
            }
          });
        }

        const slideUnits = diffToTarget * total;
        const absDist = Math.abs(slideUnits);
        const clamped = Math.min(absDist, 2.2);

        // Enhancv-style crisp depth: ZERO blur, ZERO rotation, full opacity=1 so side resume text stays razor-sharp
        const scale = 1 - Math.min(clamped * 0.085, 0.16);
        const translateY = Math.min(clamped * 12, 24);

        const node = tweenNodesRef.current[slideIndex];
        if (node) {
          node.style.transform = `translateY(${Math.round(translateY)}px) scale(${scale.toFixed(3)})`;
          node.style.opacity = "1";
        }


        const wrap = slideZRef.current[slideIndex];
        if (wrap) {
          wrap.style.zIndex = absDist < 0.45 ? "30" : absDist < 1.45 ? "20" : "10";
        }
      });
    });
  }, []);

  useEffect(() => {
    if (!carouselApi) return;

    const onSelect = () => setActiveTpl(carouselApi.selectedScrollSnap());
    const onScroll = () => applyEmblaTween(carouselApi);

    onSelect();
    applyEmblaTween(carouselApi);

    carouselApi.on("select", onSelect);
    carouselApi.on("scroll", onScroll);
    carouselApi.on("reInit", onSelect);
    carouselApi.on("reInit", onScroll);

    return () => {
      carouselApi.off("select", onSelect);
      carouselApi.off("scroll", onScroll);
      carouselApi.off("reInit", onSelect);
      carouselApi.off("reInit", onScroll);
    };
  }, [carouselApi, applyEmblaTween]);

  return (
    <div className="w-full overflow-x-clip">
      {/* =====================================================================
          SECTION 1: HERO (v13 Final Split Layout — Hero-Only Objects)
         ===================================================================== */}
      {/* Always-Pinned Floating Craft.do Glass Navbar (Desktop & Mobile) */}
      <MarketingNavbar variant="hero" />

      <section className="fnv-h13-stage" aria-label="Farnavi AI Resume Builder">
        {/* Two soft desktop radial glows (hidden on mobile per v13 spec) */}
        <div
          aria-hidden="true"
          className="fnv-h13-glow"
          style={{ left: -120, bottom: -160, width: 760, height: 520, background: "rgba(242,185,160,.55)" }}
        />
        <div
          aria-hidden="true"
          className="fnv-h13-glow"
          style={{ right: -140, top: -120, width: 620, height: 420, background: "rgba(246,231,190,.55)" }}
        />

        {/* Left-aligned (desktop) / Centered (mobile) Editorial Copy */}
        <div className="fnv-h13-copy">
          <div className="fnv-h13-eyebrow">AI resume builder</div>
          <h1 className="fnv-h13-h1">
            Your resume,
            <br />
            tailored{" "}
            <em>
              honestly
              <svg
                className="fnv-h13-ul"
                viewBox="0 0 200 22"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <defs>
                  <filter id="fnv-h13-pc">
                    <feTurbulence baseFrequency="1.2" numOctaves={2} seed={3} />
                    <feDisplacementMap in="SourceGraphic" scale={2.2} />
                  </filter>
                </defs>
                <path
                  d="M3,14 C50,6 120,5 196,9 M10,18 C70,12 130,11 188,14"
                  stroke="#F2B9A0"
                  strokeWidth={3.6}
                  fill="none"
                  strokeLinecap="round"
                  opacity={0.95}
                  filter="url(#fnv-h13-pc)"
                />
              </svg>
            </em>
            .
          </h1>
          <p className="fnv-h13-sub">
            <span className="fnv-h13-d">
              Write it, check it like an ATS would, and tailor it to every job in one click. We
              reword what you&apos;ve really done, never invent it.
            </span>
            <span className="fnv-h13-m">
              Write, check and tailor it to any job. We never invent your experience.
            </span>
          </p>

          <div className="fnv-h13-ctas">
            <Link href={startHref} className="fnv-h13-btn fnv-h13-btn-dark">
              <span>Build my resume, free</span>
              <span aria-hidden="true">&nbsp;→</span>
            </Link>
            <Link href="/checker" className="fnv-h13-btn fnv-h13-btn-glass">
              Check my resume
            </Link>
          </div>

          <div className="fnv-h13-ticks">
            <span>Free to start, no credit card</span>
          </div>

          <div className="fnv-h13-alt">
            Free, no credit card · <Link href="/checker">Check my resume</Link>
          </div>
        </div>

        {/* Mobile tilted peach depth sheet behind resume window */}
        <div aria-hidden="true" className="fnv-h13-back" />

        {/* Product Window (Desktop: Resume Sheet + Honest Tailor Panel | Mobile: Tilted Sheet) */}
        <div className="fnv-h13-win">
          <div className="fnv-h13-bar">
            <i className="fnv-h13-dot" style={{ background: "#E9A28C" }} />
            <i className="fnv-h13-dot" style={{ background: "#E8CB8A" }} />
            <i className="fnv-h13-dot" style={{ background: "#A9C2A4" }} />
            <div className="fnv-h13-tabs">
              <span className="fnv-h13-tab">Write</span>
              <span className="fnv-h13-tab">Check</span>
              <span className="fnv-h13-tab is-on">Tailor</span>
            </div>
            <span className="fnv-h13-saved">SAVED · V12</span>
          </div>

          <div className="fnv-h13-body">
            <div className="fnv-h13-doc">
              <div className="fnv-h13-sheet">
                <div className="fnv-h13-nm">Lena Moradi</div>
                <div className="fnv-h13-rl">PRODUCT DESIGNER</div>
                <div className="fnv-h13-ct">
                  Berlin · lena.moradi@mail.com · linkedin.com/in/lenamoradi
                </div>

                <h5>EXPERIENCE</h5>
                <div className="fnv-h13-job">
                  Senior Product Designer, Tapsi<span>2022 — now</span>
                </div>
                <div className="fnv-h13-li is-hl">
                  Led the redesign of rider <mark>onboarding</mark>, increasing activation by 18%
                  in two quarters.
                </div>
                <div className="fnv-h13-li">
                  Built a <mark>design system</mark> used by 6 squads across web and mobile.
                </div>
                <div className="fnv-h13-li">
                  Ran 40+ usability sessions; turned findings into a shared research library.
                </div>

                <div className="fnv-h13-job" style={{ marginTop: 14 }}>
                  Product Designer, Digikala<span>2019 — 2022</span>
                </div>
                <div className="fnv-h13-li">
                  Shipped checkout improvements that cut drop-off by 11%.
                </div>
                <div className="fnv-h13-li">
                  Mentored 3 junior designers through their first product launches.
                </div>

                <h5>EDUCATION</h5>
                <div className="fnv-h13-job">
                  B.A. Visual Communication, University of Tehran<span>2019</span>
                </div>

                <h5>SKILLS</h5>
                <div className="fnv-h13-li is-plain">
                  Figma · Design systems · Prototyping · User research · A/B testing · Workshop
                  facilitation
                </div>
              </div>
            </div>

            <div className="fnv-h13-panel">
              <div className="fnv-h13-ph">
                <b>Tailor to job</b>
                <i>HONEST MODE</i>
              </div>

              <div className="fnv-h13-jobc">
                <div className="fnv-h13-jl">S</div>
                <div>
                  <div className="fnv-h13-jobc-t">Senior Product Designer</div>
                  <div className="fnv-h13-jobc-s">Spotify · Stockholm</div>
                </div>
                <div className="fnv-h13-ring">
                  <span>87%</span>
                </div>
              </div>

              <div className="fnv-h13-kw">KEYWORDS FROM THE JOB</div>
              <div className="fnv-h13-chips">
                <span>onboarding</span>
                <span>design system</span>
                <span>A/B testing</span>
                <span>mentoring</span>
                <span className="is-no">Kubernetes</span>
              </div>

              <div className="fnv-h13-sug">
                <div className="fnv-h13-sug-k">SUGGESTED EDIT</div>
                <p>
                  Move &ldquo;onboarding&rdquo; to the top bullet. Kubernetes isn&apos;t in your
                  experience, so we won&apos;t add it.
                </p>
                <div className="fnv-h13-acts">
                  <span className="is-a">Accept</span>
                  <span>Edit</span>
                  <span>Skip</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Hero-Only Colored-Pencil Objects (public/hero/*) */}
        <div className="fnv-h13-inner" aria-hidden="true">
          <img className="fnv-h13-obj fnv-h13-swallow" src="/hero/h_swallow.png" alt="" />
        </div>
        <img
          aria-hidden="true"
          className="fnv-h13-obj fnv-h13-balloon"
          src="/hero/h_balloon.png"
          alt=""
        />
        <img
          aria-hidden="true"
          className="fnv-h13-obj fnv-h13-key"
          src="/hero/h_key.png"
          alt=""
        />

        {/* Floating Cards Anchored to Product Window */}
        <div className="fnv-h13-float fnv-h13-f1">
          <div className="fnv-h13-f1-k">ATS READABILITY</div>
          <div className="fnv-h13-f1-n">
            96 <small>/ 100</small>
          </div>
          <div className="fnv-h13-bar2">
            <i />
          </div>
          <p>Standard headings, real readable text</p>
        </div>

        <div className="fnv-h13-float fnv-h13-f3">
          <div className="fnv-h13-ring">
            <span>87%</span>
          </div>
          <div>
            <b>Match for Spotify</b>
            <p>Senior Product Designer</p>
          </div>
        </div>

        <div className="fnv-h13-float fnv-h13-f2">
          <div className="fnv-h13-f2-ic">✦</div>
          <div>
            <b>No invented experience</b>
            <p>Every change uses only what you&apos;ve really done.</p>
          </div>
        </div>
      </section>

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

          <Carousel
            setApi={setCarouselApi}
            opts={{
              align: "center",
              loop: true,
              startIndex: 1,
              dragFree: false,
              skipSnaps: false,
              duration: 28,
            }}
            className="w-full cursor-grab active:cursor-grabbing select-none"
          >
            <CarouselContent className="-ml-2 sm:-ml-4 pt-14 sm:pt-16 pb-10 items-start">
              {LOCKED_TEMPLATES.map((tpl, idx) => {
                const isCenter = idx === activeTpl;
                return (
                  <CarouselItem
                    key={tpl.seriesId}
                    ref={(el) => {
                      slideZRef.current[idx] = el;
                    }}
                    className="relative pl-2 sm:pl-4 basis-[76%] sm:basis-[322px] lg:basis-[336px]"
                  >
                    <div
                      ref={(el) => {
                        tweenNodesRef.current[idx] = el;
                      }}
                      onClick={() => !isCenter && goToTemplate(idx)}
                      className={cn(
                        "relative w-full origin-top",
                        !isCenter && "cursor-pointer"
                      )}
                    >
                      <Image
                        src="/marketing/sprig.webp"
                        alt=""
                        width={190}
                        height={94}
                        className={cn(
                          "pointer-events-none absolute -right-10 -top-10 sm:-right-14 sm:-top-12 z-20 w-[108px] sm:w-[140px] rotate-[12deg] drop-shadow-[0_6px_10px_rgba(30,45,35,0.12)] transition-opacity duration-300",
                          isCenter ? "opacity-100" : "opacity-0"
                        )}
                      />

                      <div
                        className={cn(
                          "relative rounded-[16px] p-[6px] sm:p-[8px] backdrop-blur-md transition-[background-color,box-shadow,border-color] duration-300",
                          isCenter
                            ? "bg-[#56705A]/[0.13] border border-white/85 shadow-[inset_0_1px_0_rgba(255,255,255,0.95),0_28px_52px_-22px_rgba(34,53,42,0.34)]"
                            : "bg-[#2E4636]/[0.055] border border-white/75 shadow-[inset_0_1px_0_rgba(255,255,255,0.85),0_14px_28px_-18px_rgba(34,53,42,0.18)]"
                        )}
                      >
                        <div className="relative aspect-[210/297] w-full overflow-hidden rounded-[10px] bg-white shadow-[0_1px_4px_rgba(29,42,34,0.08)]">
                          <Image
                            src={tpl.previewSrc}
                            alt={tpl.name}
                            fill
                            quality={95}
                            draggable={false}
                            sizes="(max-width: 640px) 92vw, 680px"
                            className="object-cover object-top"
                          />
                        </div>

                        <div
                          className={cn(
                            "absolute inset-x-5 bottom-5 z-10 flex justify-center transition-all duration-300",
                            isCenter ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2 pointer-events-none"
                          )}
                        >
                          <FarnaviPillButton
                            href="/templates"
                            size="sm"
                            className="h-[42px] px-5 text-[14px]"
                          >
                            Use this template <ArrowRight className="h-3.5 w-3.5" />
                          </FarnaviPillButton>
                        </div>
                      </div>

                      <div className="mt-4 text-center text-[13.5px] font-semibold text-[var(--fnv-ink2)]">
                        {tpl.name}
                        <small className="ml-2 text-[12.5px] font-normal text-[var(--fnv-ink3)]">
                          {tpl.tag}
                        </small>
                      </div>
                    </div>
                  </CarouselItem>
                );
              })}
            </CarouselContent>
          </Carousel>

          {/* Pagination Dots */}
          <div className="mt-5 flex items-center justify-center gap-2">
            {LOCKED_TEMPLATES.map((t, i) => (
              <button
                key={t.seriesId}
                type="button"
                aria-label={`Show ${t.name}`}
                onClick={() => goToTemplate(i)}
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
          {/* Magic UI Bento Grid (Farnavi Editorial Tokens, Plain CSS Keyframes) */}
          <BentoGrid className="mt-12 sm:mt-14">
            {/* 1. Job matches: Col 1, Rows 1-2 */}
            <BentoCard
              className="is-matches lg:col-start-1 lg:row-start-1 lg:row-end-3"
              eyebrow="Job matches"
              name="Roles that fit, with a heads-up on stale posts."
              description="Each role gets a match score from your real experience."
              href="/jobs"
              cta="See my matches →"
              accentColor="#365F79"
              bgImage="/marketing/bento/matches.jpg"
              Icon={Search}
              background={
                <div>
                  {BENTO_MATCH_ROWS.map((row) => {
                    const ordered = BENTO_MATCH_JOBS.slice(row.offset).concat(
                      BENTO_MATCH_JOBS.slice(0, row.offset)
                    );
                    const loopItems = [...ordered, ...ordered];
                    return (
                      <div key={row.id} className="fnv-bento-mq-row">
                        <div className={`fnv-bento-mq ${row.dirClass}`}>
                          {loopItems.map((job, idx) => (
                            <div
                              key={`${row.id}-${idx}`}
                              className={`fnv-bento-job ${job.stale ? "is-stale" : ""}`}
                            >
                              <b>{job.title}</b>
                              <small>{job.meta}</small>
                              <div className="fnv-bento-job-m">
                                <span className="fnv-bento-job-bar">
                                  <i style={{ width: `${job.score ?? 0}%` }} />
                                </span>
                                <span className="fnv-bento-job-s">
                                  {job.stale ? "Looks stale" : `${job.score}%`}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              }
            />

            {/* 2. Job tracker: Col 2, Rows 1-3 (Tallest centre) */}
            <BentoCard
              className="is-tracker lg:col-start-2 lg:row-start-1 lg:row-end-4"
              eyebrow="Job tracker"
              name="Every application, deadline and next step on one board."
              description="See which resume you sent, who replied, and what to do next."
              href="/tracker"
              cta="Open the tracker →"
              accentColor="#A9573F"
              bgImage="/marketing/bento/tracker.jpg"
              Icon={Columns3}
              background={
                <div className="fnv-bento-list">
                  {bentoTrackerFeed.map((ev) => (
                    <div key={ev.uid} className="fnv-bento-nt">
                      <span
                        className="fnv-bento-nt-dot"
                        style={{ backgroundColor: ev.bg, color: ev.fg }}
                      >
                        {ev.kind === "mail" && <Mail className="h-[18px] w-[18px]" />}
                        {ev.kind === "cal" && <CalendarDays className="h-[18px] w-[18px]" />}
                        {ev.kind === "clock" && <Clock className="h-[18px] w-[18px]" />}
                        {ev.kind === "check" && <CheckCircle2 className="h-[18px] w-[18px]" />}
                        {ev.kind === "mark" && <Bookmark className="h-[18px] w-[18px]" />}
                      </span>
                      <div className="min-w-0">
                        <b className="truncate">{ev.title}</b>
                        <small className="truncate">{ev.sub}</small>
                      </div>
                      <span className="fnv-bento-nt-t">{ev.time}</span>
                    </div>
                  ))}
                </div>
              }
            />

            {/* 3. Cover letter: Col 1, Row 3 (Short tile) */}
            <BentoCard
              shortMask
              className="is-cover lg:col-start-1 lg:row-start-3 lg:row-end-4"
              eyebrow="Cover letter"
              name="Your resume + the job post = a first draft in your voice."
              href="/documents?tab=cover"
              cta="Write my letter →"
              accentColor="#9A7420"
              bgImage="/marketing/bento/cover.jpg"
              Icon={Mail}
              background={
                <div className="fnv-bento-beam">
                  <svg
                    className="h-full w-full"
                    viewBox="0 0 380 236"
                    preserveAspectRatio="none"
                  >
                    <defs>
                      <linearGradient id="fnvBentoGoldBeam" x1="0" x2="1">
                        <stop offset="0" stopColor="#C3A266" stopOpacity="0" />
                        <stop offset="0.5" stopColor="#C3A266" />
                        <stop offset="1" stopColor="#9A7420" stopOpacity="0" />
                      </linearGradient>
                    </defs>
                    <path
                      d="M74 42 C130 42 140 66 190 66"
                      stroke="#E7DCC6"
                      strokeWidth="2"
                      fill="none"
                    />
                    <path
                      d="M74 96 C130 96 140 72 190 72"
                      stroke="#E7DCC6"
                      strokeWidth="2"
                      fill="none"
                    />
                    <path
                      d="M190 69 L306 69"
                      stroke="#E7DCC6"
                      strokeWidth="2"
                      fill="none"
                    />
                    <path
                      className="fnv-bento-flow"
                      d="M74 42 C130 42 140 66 190 66"
                      stroke="url(#fnvBentoGoldBeam)"
                      strokeWidth="3"
                      fill="none"
                    />
                    <path
                      className="fnv-bento-flow"
                      style={{ animationDelay: "0.6s" }}
                      d="M74 96 C130 96 140 72 190 72"
                      stroke="url(#fnvBentoGoldBeam)"
                      strokeWidth="3"
                      fill="none"
                    />
                    <path
                      className="fnv-bento-flow"
                      style={{ animationDelay: "1.2s" }}
                      d="M190 69 L306 69"
                      stroke="url(#fnvBentoGoldBeam)"
                      strokeWidth="3"
                      fill="none"
                    />
                  </svg>

                  {/* Left Node 1: Resume */}
                  <div className="fnv-bento-node" style={{ left: 26, top: 18 }}>
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="#56705A" strokeWidth="1.7">
                      <path d="M7 3h7l4 4v14H7z" />
                      <path d="M10 11h5M10 14h5M10 17h3" />
                    </svg>
                  </div>

                  {/* Left Node 2: Job Post */}
                  <div className="fnv-bento-node" style={{ left: 26, top: 72 }}>
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="#365F79" strokeWidth="1.7">
                      <rect x="4" y="7" width="16" height="12" rx="2" />
                      <path d="M9 7V5h6v2" />
                    </svg>
                  </div>

                  {/* Center Hub: Farnavi Leaf Mark */}
                  <div className="fnv-bento-node is-hub" style={{ left: 159, top: 38 }}>
                    <img
                      src="/marketing/mark.webp"
                      alt=""
                      className="h-8 w-auto object-contain"
                    />
                  </div>

                  {/* Right Node: Cover Letter */}
                  <div className="fnv-bento-node" style={{ left: 302, top: 45 }}>
                    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="#9A7420" strokeWidth="1.7">
                      <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
                      <path d="M4 7l8 6 8-6" />
                    </svg>
                  </div>
                </div>
              }
            />

            {/* 4. Interview prep: Col 3, Row 1 (Short tile) */}
            <BentoCard
              shortMask
              className="is-interview lg:col-start-3 lg:row-start-1 lg:row-end-2"
              eyebrow="Interview prep"
              name="Practice for the role you applied to."
              href="/interviews"
              cta="Start practicing →"
              accentColor="#5E5490"
              bgImage="/marketing/bento/interview.jpg"
              Icon={CalendarDays}
              background={
                <div className="fnv-bento-cal">
                  <h6>
                    Dec 13 – 19, 2026 <span>This week</span>
                  </h6>
                  <div className="fnv-bento-cal-g">
                    {["S", "M", "T", "W", "T", "F", "S"].map((d, idx) => (
                      <i key={idx}>{d}</i>
                    ))}
                    {[13, 14, 15, 16, 17, 18, 19].map((day) => (
                      <b key={day} className={day === 16 ? "is-day" : undefined}>
                        {day}
                      </b>
                    ))}
                  </div>
                  <div className="fnv-bento-cal-ev">
                    N26 · Wed 16 · 11:00
                    <span className="block font-medium">8 practice questions ready</span>
                  </div>
                </div>
              }
            />

            {/* 5. Sage · your AI guide: Col 3, Rows 2-3 */}
            <BentoCard
              className="is-sage lg:col-start-3 lg:row-start-2 lg:row-end-4"
              eyebrow="Sage · your AI guide"
              name="Ask what to fix, or how to explain a gap."
              description="Answers come from your real resume, never invented."
              href="/ai"
              cta="Ask Sage →"
              accentColor="var(--fnv-sage600)"
              bgImage="/marketing/bento/sagetile.jpg"
              customIcon={
                <img
                  src="/marketing/mark.webp"
                  alt=""
                  className="h-5 w-auto object-contain"
                />
              }
              background={
                <div className="fnv-bento-chat">
                  {BENTO_SAGE_CHAT.map((msg, idx) => (
                    <div
                      key={idx}
                      className={`fnv-bento-bub ${msg.from === "me" ? "is-me" : "is-ai"}`}
                      style={{ animationDelay: `${idx * 0.5}s` }}
                    >
                      {msg.text}
                    </div>
                  ))}
                  <div className="fnv-bento-typing">
                    <i />
                    <i />
                    <i />
                  </div>
                </div>
              }
            />
          </BentoGrid>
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