"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  ArrowRight,
  Briefcase,
  ChevronDown,
  FilePenLine,
  FileText,
  HelpCircle,
  LayoutDashboard,
  LayoutTemplate,
  Menu,
  MessagesSquare,
  ScanSearch,
  Sparkles,
  SquareKanban,
  Target,
  Wand2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { FarnaviPillButton } from "@/components/ds/primitives";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

type MegaMenuKey = "builder" | "tools" | null;

const RESUME_BUILDER_PRIMARY = [
  {
    href: "/documents",
    label: "Resume Studio",
    desc: "Write and edit across 8 recruiter-tested series",
    icon: FilePenLine,
  },
  {
    href: "/documents?tab=cover",
    label: "Cover Letters",
    desc: "A matching first draft written in your own voice",
    icon: FileText,
  },
  {
    href: "/checker",
    label: "Tailor to a Job",
    desc: "Honest side-by-side diffs — zero invented skills",
    icon: Wand2,
  },
  {
    href: "/templates",
    label: "Template Gallery",
    desc: "ATS-safe layouts with true 1:1 Word & PDF parity",
    icon: LayoutTemplate,
  },
];

const RESUME_BUILDER_SECONDARY = [
  { href: "/checker", label: "ATS Resume Checker", icon: ScanSearch },
  { href: "/pricing", label: "Transparent Pricing", icon: Sparkles },
  { href: "/help", label: "Help & Guides", icon: HelpCircle },
];

const TOOLS_PRIMARY = [
  {
    href: "/tracker",
    label: "Job Tracker",
    desc: "Every application, deadline and next step on one board",
    icon: SquareKanban,
  },
  {
    href: "/jobs",
    label: "Job Matches",
    desc: "Roles that fit, with a heads-up on stale posts",
    icon: Target,
  },
  {
    href: "/interviews",
    label: "Interview Prep",
    desc: "Practice STAR questions tailored to the role",
    icon: MessagesSquare,
  },
  {
    href: "/ai",
    label: "Sage · AI Guide",
    desc: "Ask what to strengthen or how to explain a gap",
    icon: Sparkles,
  },
];

const TOOLS_SECONDARY = [
  { href: "/tools", label: "All Career Tools", icon: Briefcase },
  { href: "/checker", label: "ATS Check", icon: ScanSearch },
  { href: "/help", label: "Help Center", icon: HelpCircle },
];

export function MarketingNavbar({ variant = "page" }: { variant?: "hero" | "page" }) {
  const pathname = usePathname();
  const { authenticated } = useStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeMenu, setActiveMenu] = useState<MegaMenuKey>(null);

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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveMenu(null);
    };
    const onPointerDown = (e: MouseEvent) => {
      if (navWrapRef.current && !navWrapRef.current.contains(e.target as Node)) {
        setActiveMenu(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      clearCloseTimer();
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, []);

  const isHero = variant === "hero";
  const isOpen = activeMenu !== null;
  const primaryItems = activeMenu === "tools" ? TOOLS_PRIMARY : RESUME_BUILDER_PRIMARY;
  const secondaryItems = activeMenu === "tools" ? TOOLS_SECONDARY : RESUME_BUILDER_SECONDARY;

  return (
    <header
      className={cn(
        "z-40 w-full px-3 sm:px-5",
        isHero ? "fixed top-3.5 sm:top-5 left-0 right-0 pointer-events-none" : "sticky top-3 pt-3"
      )}
    >
      <div
        ref={navWrapRef}
        onMouseEnter={clearCloseTimer}
        onMouseLeave={scheduleClose}
        data-open={isOpen ? "true" : "false"}
        className={cn(
          "fnv-craft-nav pointer-events-auto mx-auto w-full max-w-[920px] overflow-hidden",
          isOpen ? "rounded-[24px]" : "rounded-[28px]"
        )}
      >
        {/* Top Row (Craft.do compact 56px frosted bar) */}
        <nav
          aria-label="Primary navigation"
          className="flex h-[54px] sm:h-[58px] w-full items-center justify-between pl-4 pr-2 sm:pl-6 sm:pr-2.5"
        >
          {/* Brand */}
          <Link
            href="/"
            onClick={() => setActiveMenu(null)}
            className="flex items-center gap-2 text-[#1d2a22] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--fnv-sage600)] rounded-full pr-2"
          >
            <Image
              src="/marketing/mark.webp"
              alt="Farnavi mark"
              width={22}
              height={30}
              priority={isHero}
              className="h-6 sm:h-[27px] w-auto object-contain"
            />
            <span className="fnv-serif text-[16px] sm:text-[19px] font-normal tracking-[0.22em]">
              FARNAVI
            </span>
          </Link>

          {/* Desktop Links — Inactive links dim smoothly when a mega-menu opens (exact Craft.do detail) */}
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
                    : isOpen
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
                onClick={() => setActiveMenu(null)}
                className={cn(
                  "py-1.5 transition-opacity duration-200",
                  isOpen
                    ? "text-[#1d2a22] opacity-45 hover:opacity-85"
                    : "text-[#1d2a22]/85 hover:text-[#1d2a22]"
                )}
              >
                Templates
              </Link>
            </li>

            <li>
              <Link
                href="/checker"
                onMouseEnter={() => setActiveMenu(null)}
                onClick={() => setActiveMenu(null)}
                className={cn(
                  "py-1.5 transition-opacity duration-200",
                  pathname === "/checker"
                    ? "text-[var(--fnv-forest)] font-semibold"
                    : isOpen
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
                    : isOpen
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
                onMouseEnter={() => setActiveMenu(null)}
                onClick={() => setActiveMenu(null)}
                className={cn(
                  "py-1.5 transition-opacity duration-200",
                  pathname === "/pricing"
                    ? "text-[var(--fnv-forest)] font-semibold"
                    : isOpen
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
                    "hidden sm:inline-flex text-[14px] font-medium transition-opacity",
                    isOpen ? "text-[#1d2a22] opacity-50 hover:opacity-90" : "text-[#1d2a22]/80 hover:text-[#1d2a22]"
                  )}
                >
                  Documents
                </Link>
                <Link
                  href="/dashboard"
                  className="inline-flex h-[38px] sm:h-[40px] items-center gap-1.5 rounded-full bg-[#1d2a22] px-4 sm:px-5 text-[13.5px] font-semibold text-[#f8f4ec] shadow-xs transition-colors hover:bg-[#2e4636]"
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
                    "hidden sm:inline-flex text-[14px] font-medium transition-opacity",
                    isOpen ? "text-[#1d2a22] opacity-50 hover:opacity-90" : "text-[#1d2a22]/85 hover:text-[#1d2a22]"
                  )}
                >
                  Log in
                </Link>
                <Link
                  href="/login?mode=register"
                  className="inline-flex h-[38px] sm:h-[40px] items-center justify-center rounded-full bg-[#1d2a22] px-4 sm:px-5 text-[13.5px] sm:text-[14px] font-semibold text-[#f8f4ec] shadow-xs transition-colors hover:bg-[#2e4636]"
                >
                  Start free
                </Link>
              </>
            )}

            {/* Mobile Drawer */}
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  aria-label="Open menu"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/80 bg-white/70 text-[#1d2a22] md:hidden cursor-pointer"
                >
                  <Menu className="h-4 w-4" />
                </button>
              </SheetTrigger>
              <SheetContent
                side="right"
                className="fnv-ds w-[300px] border-l border-[var(--fnv-hairline)] bg-[var(--fnv-ivory)] p-6"
              >
                <SheetHeader className="text-left">
                  <SheetTitle className="flex items-center gap-2 fnv-serif text-lg tracking-[0.2em] font-normal text-[var(--fnv-ink)]">
                    <Image
                      src="/marketing/mark.webp"
                      alt="Farnavi"
                      width={24}
                      height={32}
                      className="h-6 w-auto"
                    />
                    FARNAVI
                  </SheetTitle>
                </SheetHeader>

                <div className="mt-6 flex flex-col gap-1">
                  <div className="fnv-mono px-3 pt-2 pb-1 text-[10px] text-[var(--fnv-ink3)]">
                    Resume Builder
                  </div>
                  {RESUME_BUILDER_PRIMARY.map((item) => (
                    <Link
                      key={item.href + item.label}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className="rounded-xl px-3 py-2 text-[14.5px] font-medium text-[var(--fnv-ink)] hover:bg-[var(--fnv-sage100)]/70"
                    >
                      {item.label}
                    </Link>
                  ))}

                  <div className="fnv-mono px-3 pt-3 pb-1 text-[10px] text-[var(--fnv-ink3)]">
                    Tools
                  </div>
                  {TOOLS_PRIMARY.map((item) => (
                    <Link
                      key={item.href + item.label}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className="rounded-xl px-3 py-2 text-[14px] font-medium text-[var(--fnv-ink2)] hover:bg-[var(--fnv-sage100)]/70"
                    >
                      {item.label}
                    </Link>
                  ))}
                  <Link
                    href="/pricing"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-xl px-3 py-2 text-[14.5px] font-medium text-[var(--fnv-ink)] hover:bg-[var(--fnv-sage100)]/70"
                  >
                    Pricing
                  </Link>
                </div>

                <div className="mt-6 flex flex-col gap-2.5">
                  {authenticated ? (
                    <FarnaviPillButton href="/dashboard" onClick={() => setMobileOpen(false)} className="w-full">
                      Open Dashboard <ArrowRight className="h-4 w-4" />
                    </FarnaviPillButton>
                  ) : (
                    <>
                      <FarnaviPillButton href="/login?mode=register" onClick={() => setMobileOpen(false)} className="w-full">
                        Build my resume, free <ArrowRight className="h-4 w-4" />
                      </FarnaviPillButton>
                      <FarnaviPillButton
                        href="/login"
                        variant="outline"
                        onClick={() => setMobileOpen(false)}
                        className="w-full"
                      >
                        Log in
                      </FarnaviPillButton>
                    </>
                  )}
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </nav>

        {/* Craft.do Unified Expanding Mega-Menu Panel (smoothly grows downward inside the SAME glass container) */}
        <div
          className={cn(
            "hidden md:grid transition-[grid-template-rows,opacity] duration-300 ease-out",
            isOpen ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0 pointer-events-none"
          )}
        >
          <div className="overflow-hidden">
            <div className="border-t border-[#1d2a22]/[0.06] px-6 pt-5 pb-6">
              <div className="grid grid-cols-[1fr_1fr_210px] gap-x-4 gap-y-2">
                {/* 2x2 Primary Columns (Craft.do Plan/Write/Organize/Customize grid style) */}
                <div className="col-span-2 grid grid-cols-2 gap-x-4 gap-y-3 pr-2">
                  {primaryItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href + item.label}
                        href={item.href}
                        onClick={() => setActiveMenu(null)}
                        className="group rounded-2xl p-3 transition-colors hover:bg-[#1d2a22]/[0.045]"
                      >
                        <div className="flex items-center gap-2.5 text-[14.5px] font-semibold text-[#1d2a22]">
                          <Icon className="h-4 w-4 stroke-[1.7] text-[#2e4636] transition-transform duration-200 group-hover:scale-105" />
                          <span>{item.label}</span>
                        </div>
                        <p className="mt-1.5 text-[12.5px] leading-[1.45] text-[#4a5a4f]/85">
                          {item.desc}
                        </p>
                      </Link>
                    );
                  })}
                </div>

                {/* Right Secondary Rail (separated by subtle vertical hairline like Craft.do) */}
                <div className="border-l border-[#1d2a22]/[0.07] pl-5 flex flex-col justify-start gap-1">
                  {secondaryItems.map((item) => {
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.href + item.label}
                        href={item.href}
                        onClick={() => setActiveMenu(null)}
                        className="flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px] font-medium text-[#1d2a22]/85 transition-colors hover:bg-[#1d2a22]/[0.045] hover:text-[#1d2a22]"
                      >
                        <Icon className="h-4 w-4 stroke-[1.7] text-[#56705a]" />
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