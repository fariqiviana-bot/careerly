"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, LayoutDashboard } from "lucide-react";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { FarnaviPillButton } from "@/components/ds/primitives";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const LINKS = [
  { href: "/#templates", label: "Templates" },
  { href: "/#how-it-works", label: "How it works" },
  { href: "/checker", label: "ATS Check" },
  { href: "/pricing", label: "Pricing" },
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
        isHero ? "absolute top-4 sm:top-5 left-0 right-0" : "sticky top-3 pt-3"
      )}
    >
      <nav
        aria-label="Primary navigation"
        className="fnv-glass mx-auto flex h-14 sm:h-[62px] w-full max-w-[960px] items-center justify-between rounded-full pl-4 pr-2 sm:pl-5 sm:pr-2.5"
      >
        {/* Brand */}
        <Link
          href="/"
          className="flex items-center gap-2 text-[var(--fnv-ink)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--fnv-sage600)] rounded-full pr-2"
        >
          <Image
            src="/marketing/mark.webp"
            alt="Farnavi botanical mark"
            width={26}
            height={35}
            priority={isHero}
            className="h-7 w-auto object-contain"
          />
          <span className="fnv-serif text-[17px] sm:text-[20px] font-normal tracking-[0.22em]">
            FARNAVI
          </span>
        </Link>

        {/* Desktop links */}
        <ul className="hidden items-center gap-7 md:flex">
          {LINKS.map((item) => {
            const active = pathname === item.href;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  className={cn(
                    "text-[14.5px] font-medium transition-colors",
                    active
                      ? "text-[var(--fnv-forest)] font-semibold"
                      : "text-[var(--fnv-ink2)] hover:text-[var(--fnv-ink)]"
                  )}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>

        {/* Right actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          {authenticated ? (
            <>
              <Link
                href="/documents"
                className="hidden sm:inline-flex text-[14px] font-medium text-[var(--fnv-ink2)] hover:text-[var(--fnv-ink)] px-2"
              >
                Documents
              </Link>
              <FarnaviPillButton href="/dashboard" size="sm" className="h-10 px-4 sm:h-11 sm:px-5">
                <LayoutDashboard className="h-3.5 w-3.5" />
                <span>Dashboard</span>
              </FarnaviPillButton>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="hidden sm:inline-flex text-[14.5px] font-medium text-[var(--fnv-ink)] hover:text-[var(--fnv-forest)] px-2 transition-colors"
              >
                Log in
              </Link>
              <FarnaviPillButton
                href="/login?mode=register"
                size="sm"
                className="h-10 px-4 sm:h-11 sm:px-5 text-[13.5px] sm:text-[14.5px]"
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
                className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/80 bg-white/70 text-[var(--fnv-ink)] md:hidden"
              >
                <Menu className="h-4.5 w-4.5" />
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

              <div className="mt-7 flex flex-col gap-1">
                {LINKS.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="rounded-xl px-3 py-2.5 text-[15px] font-medium text-[var(--fnv-ink)] hover:bg-[var(--fnv-sage100)]/70"
                  >
                    {item.label}
                  </Link>
                ))}
                <div className="my-3 h-px bg-[var(--fnv-hairline)]" />
                <Link
                  href="/terms"
                  onClick={() => setOpen(false)}
                  className="rounded-xl px-3 py-2 text-sm text-[var(--fnv-ink2)] hover:bg-[var(--fnv-sage50)]"
                >
                  Terms of Service
                </Link>
                <Link
                  href="/privacy"
                  onClick={() => setOpen(false)}
                  className="rounded-xl px-3 py-2 text-sm text-[var(--fnv-ink2)] hover:bg-[var(--fnv-sage50)]"
                >
                  Privacy Policy
                </Link>
                <Link
                  href="/refund"
                  onClick={() => setOpen(false)}
                  className="rounded-xl px-3 py-2 text-sm text-[var(--fnv-ink2)] hover:bg-[var(--fnv-sage50)]"
                >
                  Refund Policy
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
                      Build my resume — free <ArrowRight className="h-4 w-4" />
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