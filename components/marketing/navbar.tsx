"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FarnaviLogo } from "@/components/farnavi-logo";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Briefcase,
  ChevronDown,
  ChevronRight,
  FilePenLine,
  FileText,
  HelpCircle,
  LayoutDashboard,
  LayoutTemplate,
  MessagesSquare,
  ScanSearch,
  Sparkles,
  SquareKanban,
  Target,
  Wand2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";

type MegaMenuKey = "builder" | "tools" | null;
type MobileAccordionKey = "builder" | "tools" | null;

const RESUME_BUILDER_PRIMARY = [
  {
    href: "/documents",
    label: "Resume Studio",
    desc: "Write and edit across 8 recruiter-tested templates",
    icon: FilePenLine,
    dot: "#E8C56E",
  },
  {
    href: "/documents?tab=cover",
    label: "Cover Letters",
    desc: "A matching first draft written in your own voice",
    icon: FileText,
    dot: "#9CB4C9",
  },
  {
    href: "/checker",
    label: "Tailor to a Job",
    desc: "Honest side-by-side diffs — zero invented skills",
    icon: Wand2,
    dot: "#82B488",
  },
  {
    href: "/templates",
    label: "Template Gallery",
    desc: "ATS-safe layouts with true 1:1 Word & PDF parity",
    icon: LayoutTemplate,
    dot: "#F2B9A0",
  },
];

const RESUME_BUILDER_SECONDARY = [
  { href: "/ats-xray", label: "Free ATS X-Ray", icon: ScanSearch, dot: "#EAE4D8" },
  { href: "/checker", label: "ATS Resume Checker", icon: ScanSearch, dot: "#EAE4D8" },
  { href: "/pricing", label: "Transparent Pricing", icon: Sparkles, dot: "#EAE4D8" },
  { href: "/help", label: "Help & Guides", icon: HelpCircle, dot: "#EAE4D8" },
];

const TOOLS_PRIMARY = [
  {
    href: "/tracker",
    label: "Job Tracker",
    desc: "Every application, deadline and next step on one board",
    icon: SquareKanban,
    dot: "#82B488",
  },
  {
    href: "/jobs",
    label: "Job Matches",
    desc: "Roles that fit, with a heads-up on stale posts",
    icon: Target,
    dot: "#E8C56E",
  },
  {
    href: "/interviews",
    label: "Interview Prep",
    desc: "Practice STAR questions tailored to the role",
    icon: MessagesSquare,
    dot: "#9CB4C9",
  },
  {
    href: "/ai",
    label: "Sage · AI Guide",
    desc: "Ask what to strengthen or how to explain a gap",
    icon: Sparkles,
    dot: "#F2B9A0",
  },
];

const TOOLS_SECONDARY = [
  { href: "/tools", label: "All Career Tools", icon: Briefcase, dot: "#EAE4D8" },
  { href: "/ats-xray", label: "Free ATS X-Ray", icon: ScanSearch, dot: "#EAE4D8" },
  { href: "/checker", label: "ATS Check", icon: ScanSearch, dot: "#EAE4D8" },
  { href: "/help", label: "Help Center", icon: HelpCircle, dot: "#EAE4D8" },
];

export function MarketingNavbar({ variant = "page" }: { variant?: "hero" | "page" }) {
  const pathname = usePathname();
  const { authenticated } = useStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileSection, setMobileSection] = useState<MobileAccordionKey>("builder");
  const [activeMenu, setActiveMenu] = useState<MegaMenuKey>(null);
  const [scrolled, setScrolled] = useState(false);

  const navWrapRef = useRef<HTMLDivElement | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearCloseTimer = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const openMenu = (key: MegaMenuKey) => {
    clearCloseTimer();
    setActiveMenu(key);
  };

  const scheduleClose = () => {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => {
      setActiveMenu(null);
    }, 150);
  };

  const closeAll = () => {
    setActiveMenu(null);
    setMobileOpen(false);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeAll();
    };
    const onPointerDown = (e: MouseEvent) => {
      if (navWrapRef.current && !navWrapRef.current.contains(e.target as Node)) {
        closeAll();
      }
    };
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      clearCloseTimer();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, []);

  const isHero = variant === "hero";
  const isDesktopOpen = activeMenu !== null;
  const primaryItems = activeMenu === "tools" ? TOOLS_PRIMARY : RESUME_BUILDER_PRIMARY;
  const secondaryItems = activeMenu === "tools" ? TOOLS_SECONDARY : RESUME_BUILDER_SECONDARY;

  const mobileBuilderItems = [...RESUME_BUILDER_PRIMARY, ...RESUME_BUILDER_SECONDARY];
  const mobileToolsItems = [...TOOLS_PRIMARY, ...TOOLS_SECONDARY];

  return (
    <header
      className={cn(
        "z-50 w-full pointer-events-none transition-[top,padding] duration-300 ease-out",
        isHero
          ? scrolled
            ? "fixed top-2.5 sm:top-3.5 left-0 right-0 px-3 sm:px-5"
            : "fixed top-[20px] md:top-[36px] left-0 right-0 px-5 sm:px-6"
          : "sticky top-2.5 sm:top-3.5 pt-2.5 sm:pt-3 px-3 sm:px-5"
      )}
    >
      <div
        ref={navWrapRef}
        onMouseEnter={clearCloseTimer}
        onMouseLeave={scheduleClose}
        data-open={isDesktopOpen ? "true" : "false"}
        data-mobile-open={mobileOpen ? "true" : "false"}
        data-scrolled={scrolled ? "true" : "false"}
        className={cn(
          "fnv-craft-nav pointer-events-auto mx-auto w-full max-w-[920px] overflow-hidden",
          isDesktopOpen || mobileOpen ? "rounded-[24px]" : "rounded-[28px]"
        )}
      >
        {/* Top Row (compact frosted pill bar) */}
        <nav
          aria-label="Primary navigation"
          className="flex h-[52px] sm:h-[58px] w-full items-center justify-between pl-4 pr-2 sm:pl-6 sm:pr-2.5"
        >
          {/* Brand */}
          <Link
            href="/"
            onClick={closeAll}
            className="flex items-center gap-2 text-[#1d2a22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--fnv-sage600)] rounded-full pr-2"
          >
            <FarnaviLogo variant="horizontal" size="sm" />
          </Link>

          {/* Desktop Links — Inactive links dim smoothly when mega-menu opens */}
          <ul className="hidden items-center gap-6 lg:gap-7 md:flex text-[14px] font-medium">
            <li>
              <button
                type="button"
                aria-expanded={activeMenu === "builder"}
                onMouseEnter={() => openMenu("builder")}
                onClick={() => setActiveMenu(activeMenu === "builder" ? null : "builder")}
                className={cn(
                  "inline-flex items-center gap-1 py-1.5 transition-opacity duration-200 cursor-pointer focus-visible:outline-none",
                  activeMenu === "builder"
                    ? "text-[#1d2a22] font-semibold opacity-100"
                    : isDesktopOpen
                      ? "text-[#1d2a22] opacity-45 hover:opacity-80"
                      : "text-[#1d2a22]/85 hover:text-[#1d2a22]"
                )}
              >
                <span>Resume Builder</span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 transition-transform duration-200",
                    activeMenu === "builder" ? "rotate-180 opacity-80" : "opacity-50"
                  )}
                />
              </button>
            </li>

            <li>
              <Link
                href="/#templates"
                onMouseEnter={() => setActiveMenu(null)}
                onClick={closeAll}
                className={cn(
                  "py-1.5 transition-opacity duration-200",
                  isDesktopOpen
                    ? "text-[#1d2a22] opacity-45 hover:opacity-85"
                    : "text-[#1d2a22]/85 hover:text-[#1d2a22]"
                )}
              >
                Templates
              </Link>
            </li>

            <li>
              <Link
                href="/ats-xray"
                data-testid="marketing-header-ats-xray-link"
                onMouseEnter={() => setActiveMenu(null)}
                onClick={closeAll}
                className={cn(
                  "py-1.5 whitespace-nowrap transition-opacity duration-200",
                  pathname === "/ats-xray"
                    ? "text-[var(--fnv-forest)] font-semibold"
                    : isDesktopOpen
                      ? "text-[#1d2a22] opacity-45 hover:opacity-85"
                      : "text-[#1d2a22]/85 hover:text-[#1d2a22]"
                )}
              >
                ATS X-Ray
              </Link>
            </li>

            <li>
              <Link
                href="/checker"
                onMouseEnter={() => setActiveMenu(null)}
                onClick={closeAll}
                className={cn(
                  "py-1.5 transition-opacity duration-200",
                  pathname === "/checker"
                    ? "text-[var(--fnv-forest)] font-semibold"
                    : isDesktopOpen
                      ? "text-[#1d2a22] opacity-45 hover:opacity-85"
                      : "text-[#1d2a22]/85 hover:text-[#1d2a22]"
                )}
              >
                ATS Check
              </Link>
            </li>

            <li>
              <button
                type="button"
                aria-expanded={activeMenu === "tools"}
                onMouseEnter={() => openMenu("tools")}
                onClick={() => setActiveMenu(activeMenu === "tools" ? null : "tools")}
                className={cn(
                  "inline-flex items-center gap-1 py-1.5 transition-opacity duration-200 cursor-pointer focus-visible:outline-none",
                  activeMenu === "tools"
                    ? "text-[#1d2a22] font-semibold opacity-100"
                    : isDesktopOpen
                      ? "text-[#1d2a22] opacity-45 hover:opacity-80"
                      : "text-[#1d2a22]/85 hover:text-[#1d2a22]"
                )}
              >
                <span>Tools</span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 transition-transform duration-200",
                    activeMenu === "tools" ? "rotate-180 opacity-80" : "opacity-50"
                  )}
                />
              </button>
            </li>

            <li>
              <Link
                href="/pricing"
                data-testid="marketing-header-pricing-link"
                onMouseEnter={() => setActiveMenu(null)}
                onClick={closeAll}
                className={cn(
                  "py-1.5 transition-opacity duration-200",
                  pathname === "/pricing"
                    ? "text-[var(--fnv-forest)] font-semibold"
                    : isDesktopOpen
                      ? "text-[#1d2a22] opacity-45 hover:opacity-85"
                      : "text-[#1d2a22]/85 hover:text-[#1d2a22]"
                )}
              >
                Pricing
              </Link>
            </li>
          </ul>

          {/* Right Actions */}
          <div className="flex items-center gap-2 sm:gap-4">
            {authenticated ? (
              <>
                <Link
                  href="/documents"
                  className={cn(
                    "hidden md:inline-flex text-[14px] font-medium transition-opacity",
                    isDesktopOpen ? "text-[#1d2a22] opacity-50 hover:opacity-90" : "text-[#1d2a22]/80 hover:text-[#1d2a22]"
                  )}
                >
                  Documents
                </Link>
                <Link
                  href="/dashboard"
                  onClick={closeAll}
                  className="inline-flex h-[36px] sm:h-[40px] items-center gap-1.5 rounded-full bg-[#2E4636] px-3.5 sm:px-5 text-[13px] sm:text-[13.5px] font-semibold text-[#ffffff] shadow-xs transition-colors hover:bg-[#22352A]"
                >
                  <LayoutDashboard className="h-3.5 w-3.5" />
                  <span>Dashboard</span>
                </Link>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className={cn(
                    "hidden md:inline-flex text-[14px] font-medium transition-opacity",
                    isDesktopOpen ? "text-[#1d2a22] opacity-50 hover:opacity-90" : "text-[#1d2a22]/85 hover:text-[#1d2a22]"
                  )}
                >
                  Log in
                </Link>
                <Link
                  href="/login?mode=register"
                  onClick={closeAll}
                  className="inline-flex h-[36px] sm:h-[40px] items-center justify-center rounded-full bg-[#2E4636] px-4 sm:px-5 text-[13.5px] sm:text-[14px] font-semibold text-[#ffffff] shadow-xs transition-colors hover:bg-[#22352A]"
                >
                  Start free
                </Link>
              </>
            )}

            {/* Craft.do Mobile Toggle Button (= when closed, clean — dash when open) */}
            <button
              type="button"
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileOpen}
              onClick={() => setMobileOpen((prev) => !prev)}
              className={cn(
                "inline-flex h-[36px] w-[36px] items-center justify-center rounded-full transition-colors md:hidden cursor-pointer",
                mobileOpen
                  ? "bg-transparent text-[#1d2a22]"
                  : "border border-white/85 bg-white/75 text-[#1d2a22] shadow-[0_2px_8px_-4px_rgba(29,42,34,0.2)]"
              )}
            >
              <span className="relative flex h-4 w-4 flex-col items-center justify-center">
                <span
                  className={cn(
                    "block h-[1.7px] w-[16px] rounded-full bg-[#1d2a22] transition-all duration-200",
                    mobileOpen ? "translate-y-0" : "-translate-y-[3px]"
                  )}
                />
                <span
                  className={cn(
                    "block h-[1.7px] w-[16px] rounded-full bg-[#1d2a22] transition-all duration-200",
                    mobileOpen ? "opacity-0 scale-x-50 -mt-[1.7px]" : "translate-y-[3px]"
                  )}
                />
              </span>
            </button>
          </div>
        </nav>

        {/* Craft.do Unified Expanding Mobile Menu (inside the SAME frosted glass pill!) */}
        <div
          className={cn(
            "grid transition-[grid-template-rows,opacity] duration-300 ease-out md:hidden",
            mobileOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0 pointer-events-none"
          )}
        >
          <div className="overflow-hidden">
            <div className="max-h-[calc(100svh-112px)] overflow-y-auto px-3 pb-4 pt-1.5 space-y-2">
              {/* Accordion Card 1: Resume Builder (Craft "Product" card) */}
              <div className="rounded-[18px] border border-white/75 bg-white/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]">
                <button
                  type="button"
                  aria-expanded={mobileSection === "builder"}
                  onClick={() =>
                    setMobileSection((cur) => (cur === "builder" ? null : "builder"))
                  }
                  className="flex w-full items-center justify-between px-4 py-3.5 text-[15px] font-medium text-[#1d2a22] cursor-pointer"
                >
                  <span>Resume Builder</span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 text-[#1d2a22]/75 transition-transform duration-200",
                      mobileSection === "builder" && "rotate-180"
                    )}
                  />
                </button>

                <div
                  className={cn(
                    "grid transition-[grid-template-rows,opacity] duration-250 ease-out",
                    mobileSection === "builder"
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0 pointer-events-none"
                  )}
                >
                  <div className="overflow-hidden">
                    <div className="mx-3.5 border-t border-[#1d2a22]/[0.08]" />
                    <div className="flex flex-col py-2 px-2">
                      {mobileBuilderItems.map((item) => (
                        <Link
                          key={item.href + item.label}
                          href={item.href}
                          onClick={closeAll}
                          className="flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-[14.5px] font-semibold text-[#1d2a22] transition-colors active:bg-[#1d2a22]/[0.05]"
                        >
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: item.dot }}
                          />
                          <span>{item.label}</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Single-row Frosted Cards (Craft Pricing / Learn / Download style) */}
              <Link
                href="/#templates"
                onClick={closeAll}
                className="flex w-full items-center justify-between rounded-[16px] border border-white/75 bg-white/90 px-4 py-3.5 text-[15px] font-medium text-[#1d2a22] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] active:bg-white/75"
              >
                <span>Templates</span>
                <ChevronRight className="h-4 w-4 text-[#1d2a22]/65" />
              </Link>

              <Link
                href="/ats-xray"
                data-testid="marketing-mobile-ats-xray-link"
                onClick={closeAll}
                className="flex w-full items-center justify-between rounded-[16px] border border-white/75 bg-white/90 px-4 py-3.5 text-[15px] font-medium text-[#1d2a22] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] active:bg-white/75"
              >
                <span>ATS X-Ray</span>
                <ChevronRight className="h-4 w-4 text-[#1d2a22]/65" />
              </Link>

              <Link
                href="/checker"
                onClick={closeAll}
                className="flex w-full items-center justify-between rounded-[16px] border border-white/75 bg-white/90 px-4 py-3.5 text-[15px] font-medium text-[#1d2a22] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] active:bg-white/75"
              >
                <span>ATS Check</span>
                <ChevronRight className="h-4 w-4 text-[#1d2a22]/65" />
              </Link>

              <Link
                href="/pricing"
                data-testid="marketing-mobile-pricing-link"
                onClick={closeAll}
                className="flex w-full items-center justify-between rounded-[16px] border border-white/75 bg-white/90 px-4 py-3.5 text-[15px] font-medium text-[#1d2a22] shadow-[inset_0_1px_0_rgba(255,255,255,0.85)] active:bg-white/75"
              >
                <span>Pricing</span>
                <ChevronRight className="h-4 w-4 text-[#1d2a22]/65" />
              </Link>

              {/* Accordion Card 2: Tools (Craft "Community" card) */}
              <div className="rounded-[18px] border border-white/75 bg-white/90 shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]">
                <button
                  type="button"
                  aria-expanded={mobileSection === "tools"}
                  onClick={() =>
                    setMobileSection((cur) => (cur === "tools" ? null : "tools"))
                  }
                  className="flex w-full items-center justify-between px-4 py-3.5 text-[15px] font-medium text-[#1d2a22] cursor-pointer"
                >
                  <span>Tools</span>
                  <ChevronDown
                    className={cn(
                      "h-4 w-4 text-[#1d2a22]/75 transition-transform duration-200",
                      mobileSection === "tools" && "rotate-180"
                    )}
                  />
                </button>

                <div
                  className={cn(
                    "grid transition-[grid-template-rows,opacity] duration-250 ease-out",
                    mobileSection === "tools"
                      ? "grid-rows-[1fr] opacity-100"
                      : "grid-rows-[0fr] opacity-0 pointer-events-none"
                  )}
                >
                  <div className="overflow-hidden">
                    <div className="mx-3.5 border-t border-[#1d2a22]/[0.08]" />
                    <div className="flex flex-col py-2 px-2">
                      {mobileToolsItems.map((item) => (
                        <Link
                          key={item.href + item.label}
                          href={item.href}
                          onClick={closeAll}
                          className="flex items-center gap-3 rounded-xl px-2.5 py-2.5 text-[14.5px] font-semibold text-[#1d2a22] transition-colors active:bg-[#1d2a22]/[0.05]"
                        >
                          <span
                            aria-hidden="true"
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: item.dot }}
                          />
                          <span>{item.label}</span>
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Craft Bottom Full-Width Primary CTA + Centered Log in */}
              <div className="pt-1.5">
                {authenticated ? (
                  <>
                    <Link
                      href="/dashboard"
                      onClick={closeAll}
                      className="flex h-[48px] w-full items-center justify-center rounded-[14px] bg-[#2E4636] text-[15px] font-semibold text-[#ffffff] shadow-[0_8px_20px_-10px_rgba(29,42,34,0.55)] active:bg-[#22352A]"
                    >
                      Open Dashboard
                    </Link>
                    <Link
                      href="/documents"
                      onClick={closeAll}
                      className="mt-2.5 block py-1.5 text-center text-[15px] font-medium text-[#1d2a22]"
                    >
                      My Documents
                    </Link>
                  </>
                ) : (
                  <>
                    <Link
                      href="/login?mode=register"
                      onClick={closeAll}
                      className="flex h-[48px] w-full items-center justify-center rounded-[14px] bg-[#2E4636] text-[15px] font-semibold text-[#ffffff] shadow-[0_8px_20px_-10px_rgba(29,42,34,0.55)] active:bg-[#22352A]"
                    >
                      Build my resume, free
                    </Link>
                    <Link
                      href="/login"
                      onClick={closeAll}
                      className="mt-2.5 block py-1.5 text-center text-[15px] font-medium text-[#1d2a22]"
                    >
                      Log in
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Craft.do Unified Expanding Desktop Mega-Menu Panel (individual opaque white cards) */}
        <div
          className={cn(
            "hidden md:grid transition-[grid-template-rows,opacity] duration-300 ease-out",
            isDesktopOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0 pointer-events-none"
          )}
        >
          <div className="overflow-hidden">
            <div className="px-3.5 pb-3.5 pt-2">
              <div className="grid grid-cols-[1fr_1fr_236px] gap-2.5">
                <div className="col-span-2 grid grid-cols-2 gap-2.5">
                  {primaryItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href + item.label}
                        href={item.href}
                        onClick={closeAll}
                        className="fnv-craft-menu-card group flex flex-col justify-between rounded-[18px] px-4 py-3.5 min-h-[104px]"
                      >
                        <div className="flex items-center gap-2.5 text-[14.5px] font-semibold text-[#1d2a22]">
                          <Icon className="h-4 w-4 stroke-[1.8] text-[#2e4636] transition-transform duration-200 group-hover:scale-105" />
                          <span>{item.label}</span>
                        </div>
                        <p className="mt-3 text-[12.5px] leading-[1.45] text-[#4a5a4f]">
                          {item.desc}
                        </p>
                      </Link>
                    );
                  })}
                </div>

                <div className="flex flex-col gap-2">
                  {secondaryItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href + item.label}
                        href={item.href}
                        onClick={closeAll}
                        className="fnv-craft-menu-card flex flex-1 items-center gap-2.5 rounded-[14px] px-4 py-3 text-[13.5px] font-semibold text-[#1d2a22]"
                      >
                        <Icon className="h-4 w-4 shrink-0 stroke-[1.8] text-[#2e4636]" />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}