"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { ArrowRight, ChevronDown, LayoutDashboard, Menu } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { FarnaviPillButton } from "@/components/ds/primitives";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const RESUME_BUILDER_ITEMS = [
  { href: "/documents", label: "Resume Studio", desc: "Write & edit across 8 locked series" },
  { href: "/documents?tab=cover", label: "Cover Letters", desc: "Matching letter in the same voice" },
  { href: "/checker", label: "Tailor to a Job", desc: "Side-by-side honest AI suggestions" },
];

const TOOLS_ITEMS = [
  { href: "/tracker", label: "Job Tracker", desc: "Every application on one board" },
  { href: "/jobs", label: "Job Matches", desc: "Roles that fit, with stale-post alerts" },
  { href: "/interviews", label: "Interview Prep", desc: "STAR practice for roles you applied to" },
  { href: "/ai", label: "Sage · AI Guide", desc: "Ask what to fix in plain words" },
];

export function MarketingNavbar({ variant = "page" }: { variant?: "hero" | "page" }) {
  const pathname = usePathname();
  const { authenticated } = useStore();
  const [open, setOpen] = useState(false);

  const isHero = variant === "hero";

  return (
    <header
      className={cn(
        "z-30 w-full px-3 sm:px-5",
        isHero ? "absolute top-4 sm:top-[22px] left-0 right-0" : "sticky top-3 pt-3"
      )}
    >
      <nav
        aria-label="Primary navigation"
        className="fnv-glass mx-auto flex h-[54px] sm:h-[62px] w-full max-w-[960px] items-center justify-between rounded-full pl-4 pr-2 sm:pl-[22px] sm:pr-[10px]"
      >
        {/* Brand */}
        <Link
          href="/"
          className="flex items-center gap-2 text-[var(--fnv-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--fnv-sage600)] rounded-full pr-2"
        >
          <Image
            src="/marketing/mark.webp"
            alt="Farnavi mark"
            width={24}
            height={32}
            priority={isHero}
            className="h-6 sm:h-[30px] w-auto object-contain"
          />
          <span className="fnv-serif text-[16px] sm:text-[21px] font-normal tracking-[0.22em] sm:tracking-[0.24em]">
            FARNAVI
          </span>
        </Link>

        {/* Desktop Links — Exact v9 menu */}
        <ul className="hidden items-center gap-6 lg:gap-[30px] md:flex text-[14.5px] lg:text-[15px] font-medium text-[var(--fnv-ink2)]">
          <li>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-[var(--fnv-ink2)] hover:text-[var(--fnv-ink)] transition-colors focus-visible:outline-none cursor-pointer"
                >
                  <span>Resume Builder</span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                sideOffset={12}
                className="w-64 rounded-2xl border border-[#e3dbcc] bg-[#fffdf8]/95 p-1.5 backdrop-blur-md shadow-lg"
              >
                {RESUME_BUILDER_ITEMS.map((item) => (
                  <DropdownMenuItem key={item.href} asChild className="rounded-xl px-3 py-2 cursor-pointer">
                    <Link href={item.href} className="flex flex-col items-start">
                      <span className="text-sm font-medium text-[#1d2a22]">{item.label}</span>
                      <span className="text-xs text-[#7c887f]">{item.desc}</span>
                    </Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </li>

          <li>
            <Link
              href="/#templates"
              className="text-[var(--fnv-ink2)] hover:text-[var(--fnv-ink)] transition-colors"
            >
              Templates
            </Link>
          </li>

          <li>
            <Link
              href="/checker"
              className={cn(
                "transition-colors",
                pathname === "/checker"
                  ? "text-[var(--fnv-forest)] font-semibold"
                  : "text-[var(--fnv-ink2)] hover:text-[var(--fnv-ink)]"
              )}
            >
              ATS Check
            </Link>
          </li>

          <li>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-[var(--fnv-ink2)] hover:text-[var(--fnv-ink)] transition-colors focus-visible:outline-none cursor-pointer"
                >
                  <span>Tools</span>
                  <ChevronDown className="h-3.5 w-3.5 opacity-60" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                sideOffset={12}
                className="w-64 rounded-2xl border border-[#e3dbcc] bg-[#fffdf8]/95 p-1.5 backdrop-blur-md shadow-lg"
              >
                {TOOLS_ITEMS.map((item) => (
                  <DropdownMenuItem key={item.href} asChild className="rounded-xl px-3 py-2 cursor-pointer">
                    <Link href={item.href} className="flex flex-col items-start">
                      <span className="text-sm font-medium text-[#1d2a22]">{item.label}</span>
                      <span className="text-xs text-[#7c887f]">{item.desc}</span>
                    </Link>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </li>

          <li>
            <Link
              href="/pricing"
              className={cn(
                "transition-colors",
                pathname === "/pricing"
                  ? "text-[var(--fnv-forest)] font-semibold"
                  : "text-[var(--fnv-ink2)] hover:text-[var(--fnv-ink)]"
              )}
            >
              Pricing
            </Link>
          </li>
        </ul>

        {/* Right actions */}
        <div className="flex items-center gap-2 sm:gap-[18px]">
          {authenticated ? (
            <>
              <Link
                href="/documents"
                className="hidden sm:inline-flex text-[14.5px] font-medium text-[var(--fnv-ink2)] hover:text-[var(--fnv-ink)]"
              >
                Documents
              </Link>
              <FarnaviPillButton href="/dashboard" size="sm" className="h-10 sm:h-[44px] px-4 sm:px-5">
                <LayoutDashboard className="h-3.5 w-3.5" />
                <span>Dashboard</span>
              </FarnaviPillButton>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="hidden sm:inline-flex text-[15px] font-medium text-[var(--fnv-ink)] hover:text-[var(--fnv-forest)] transition-colors"
              >
                Log in
              </Link>
              <FarnaviPillButton
                href="/login?mode=register"
                size="sm"
                className="h-10 sm:h-[44px] px-4 sm:px-5 text-[13.5px] sm:text-[15px]"
              >
                <span>Start free</span>
              </FarnaviPillButton>
            </>
          )}

          {/* Mobile Drawer */}
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild>
              <button
                type="button"
                aria-label="Open menu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/80 bg-white/75 text-[var(--fnv-ink)] md:hidden cursor-pointer"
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
                {RESUME_BUILDER_ITEMS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="rounded-xl px-3 py-2 text-[14.5px] font-medium text-[var(--fnv-ink)] hover:bg-[var(--fnv-sage100)]/70"
                  >
                    {item.label}
                  </Link>
                ))}
                <Link
                  href="/#templates"
                  onClick={() => setOpen(false)}
                  className="rounded-xl px-3 py-2 text-[14.5px] font-medium text-[var(--fnv-ink)] hover:bg-[var(--fnv-sage100)]/70"
                >
                  Templates
                </Link>
                <Link
                  href="/checker"
                  onClick={() => setOpen(false)}
                  className="rounded-xl px-3 py-2 text-[14.5px] font-medium text-[var(--fnv-ink)] hover:bg-[var(--fnv-sage100)]/70"
                >
                  ATS Check
                </Link>

                <div className="fnv-mono px-3 pt-3 pb-1 text-[10px] text-[var(--fnv-ink3)]">
                  Tools
                </div>
                {TOOLS_ITEMS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="rounded-xl px-3 py-2 text-[14px] font-medium text-[var(--fnv-ink2)] hover:bg-[var(--fnv-sage100)]/70"
                  >
                    {item.label}
                  </Link>
                ))}
                <Link
                  href="/pricing"
                  onClick={() => setOpen(false)}
                  className="rounded-xl px-3 py-2 text-[14.5px] font-medium text-[var(--fnv-ink)] hover:bg-[var(--fnv-sage100)]/70"
                >
                  Pricing
                </Link>
              </div>

              <div className="mt-6 flex flex-col gap-2.5">
                {authenticated ? (
                  <FarnaviPillButton href="/dashboard" onClick={() => setOpen(false)} className="w-full">
                    Open Dashboard <ArrowRight className="h-4 w-4" />
                  </FarnaviPillButton>
                ) : (
                  <>
                    <FarnaviPillButton href="/login?mode=register" onClick={() => setOpen(false)} className="w-full">
                      Build my resume, free <ArrowRight className="h-4 w-4" />
                    </FarnaviPillButton>
                    <FarnaviPillButton
                      href="/login"
                      variant="outline"
                      onClick={() => setOpen(false)}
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
    </header>
  );
}