"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from "@/components/ui/sheet";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { FarnaviMonogram } from "@/components/farnavi-logo";
import { CreateResumeModal } from "@/components/studio/create-resume-modal";
import {
  Home,
  Files,
  LayoutTemplate,
  ScanSearch,
  Search,
  SquareKanban,
  Send,
  MessagesSquare,
  Sparkles,
  Linkedin,
  CircleDollarSign,
  LifeBuoy,
  Settings,
  Bell,
  Menu,
  Crown,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Command,
  Plus,
  type LucideIcon,
} from "lucide-react";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  countKey?: "docs" | "tracker";
};

const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "Main",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: Home },
      { href: "/documents", label: "Documents", icon: Files, countKey: "docs" },
      { href: "/templates", label: "Templates", icon: LayoutTemplate },
      { href: "/checker", label: "ATS Checker", icon: ScanSearch },
    ],
  },
  {
    group: "Jobs",
    items: [
      { href: "/jobs", label: "Find Jobs", icon: Search },
      { href: "/tracker", label: "Job Tracker", icon: SquareKanban, countKey: "tracker" },
      { href: "/auto-apply", label: "Apply Assistant", icon: Send },
      { href: "/interviews", label: "Interviews", icon: MessagesSquare },
    ],
  },
  {
    group: "AI",
    items: [
      { href: "/ai", label: "Sage", icon: Sparkles },
      { href: "/ai/linkedin", label: "LinkedIn Coach", icon: Linkedin },
      { href: "/tools", label: "Salary Insights", icon: CircleDollarSign },
    ],
  },
  {
    group: "Support",
    items: [{ href: "/help", label: "Help Center", icon: LifeBuoy }],
  },
];

const TITLES: Record<string, string> = {
  "/": "Dashboard",
  "/dashboard": "Dashboard",
  "/documents": "Documents",
  "/templates": "Templates",
  "/checker": "ATS Checker",
  "/jobs": "Find Jobs",
  "/tracker": "Job Tracker",
  "/auto-apply": "Apply Assistant",
  "/interviews": "Interviews",
  "/ai": "Sage",
  "/ai/career-map": "Career Map",
  "/ai/linkedin": "LinkedIn Coach",
  "/tools": "Salary Insights",
  "/pricing": "Plans & Pricing",
  "/settings": "Settings",
  "/help": "Help Center",
};

function getInitials(name?: string | null): string {
  const clean = (name || "").trim();
  if (!clean) return "FN";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function SidebarBrand({ collapsed }: { collapsed?: boolean }) {
  return (
    <Link
      href="/dashboard"
      className="inline-flex items-center gap-2 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22704C]"
    >
      <FarnaviMonogram className="h-6 w-6 shrink-0" />
      {!collapsed && (
        <span className="text-[12.5px] font-semibold tracking-[0.2em] text-[#0E100F]">
          FARNAVI
        </span>
      )}
    </Link>
  );
}

function NavLinks({
  collapsed,
  counts,
  onNavigate,
}: {
  collapsed?: boolean;
  counts: { docs: number; tracker: number };
  onNavigate?: () => void;
}) {
  const path = usePathname();
  return (
    <nav
      aria-label="Workspace navigation"
      className="flex-1 space-y-4 overflow-y-auto px-2.5 py-2 scrollbar-thin"
    >
      {NAV.map((g) => (
        <div key={g.group}>
          {!collapsed && (
            <div className="mb-1 px-2.5 text-[10px] font-semibold uppercase tracking-[0.11em] text-[#878C89]">
              {g.group}
            </div>
          )}
          <div className="space-y-0.5">
            {g.items.map((it) => {
              const active = path === it.href;
              const badgeCount = it.countKey ? counts[it.countKey] : 0;
              const link = (
                <Link
                  href={it.href}
                  onClick={onNavigate}
                  data-active={active ? "true" : "false"}
                  className={cn(
                    "v5-nav-item flex items-center gap-2.5 px-2.5 py-[7px] text-[13px]",
                    collapsed && "justify-center px-0"
                  )}
                >
                  <it.icon
                    strokeWidth={1.5}
                    className={cn(
                      "h-4 w-4 shrink-0 transition-colors",
                      active ? "text-[#22704C]" : "text-[#7D827F]"
                    )}
                  />
                  {!collapsed && (
                    <>
                      <span className="truncate">{it.label}</span>
                      {badgeCount > 0 && (
                        <span className="ml-auto text-[11px] font-normal tabular-nums text-[#878C89]">
                          {badgeCount}
                        </span>
                      )}
                    </>
                  )}
                </Link>
              );
              return collapsed ? (
                <Tooltip key={it.href}>
                  <TooltipTrigger asChild>{link}</TooltipTrigger>
                  <TooltipContent side="right">{it.label}</TooltipContent>
                </Tooltip>
              ) : (
                <React.Fragment key={it.href}>{link}</React.Fragment>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );
}

function SidebarUpgradeCard({ collapsed }: { collapsed?: boolean }) {
  if (collapsed) {
    return (
      <div className="flex justify-center px-2 pb-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              asChild
              variant="ghost"
              size="icon"
              className="h-9 w-9 rounded-[9px] text-[#22704C] hover:bg-[#F1F2F0]"
            >
              <Link href="/pricing" aria-label="Go Pro — See plans">
                <Crown strokeWidth={1.5} className="h-4 w-4" />
              </Link>
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">Go Pro · See plans</TooltipContent>
        </Tooltip>
      </div>
    );
  }

  return (
    <div className="px-2.5 pb-2 pt-1">
      <Link
        href="/pricing"
        className="flex items-center gap-2.5 rounded-[12px] border border-[#EFEFEE] bg-[#F7F8F6] px-2.5 py-2.5 transition-colors hover:bg-[#F1F2F0]"
      >
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-[8px] bg-white shadow-[0_0_0_1px_rgba(16,24,20,0.05)] text-[#22704C]">
          <Crown strokeWidth={1.5} className="h-[15px] w-[15px]" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="text-[12px] font-semibold leading-tight text-[#0E100F]">
            Go Pro
          </div>
          <div className="mt-0.5 truncate text-[11px] leading-tight text-[#878C89]">
            8 templates, Word
          </div>
        </div>
        <span className="shrink-0 text-[11.5px] font-medium text-[#0E100F]">
          See plans
        </span>
      </Link>
    </div>
  );
}

function SidebarUserRow({
  collapsed,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const router = useRouter();
  const { user, authenticated, signOut } = useStore();
  const initials = useMemo(() => getInitials(user.name), [user.name]);

  if (collapsed) {
    return (
      <div className="flex justify-center border-t border-[#EFEFEE] px-2 py-2.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Account menu"
              className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#22704C]"
            >
              <Avatar className="h-8 w-8 border border-[#E7E7E6]">
                <AvatarFallback className="bg-[#EFEFEE] text-[11px] font-semibold text-[#0E100F]">
                  {initials}
                </AvatarFallback>
              </Avatar>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            side="right"
            className="w-56 rounded-[14px] border-[#E7E7E6] bg-white p-1.5 shadow-[0_16px_40px_-16px_rgba(14,16,15,0.2)]"
          >
            <DropdownMenuLabel className="px-2.5 py-2">
              <div className="truncate text-[13px] font-semibold text-[#0E100F]">
                {user.name || "Farnavi Member"}
              </div>
              <div className="truncate text-[11.5px] font-normal text-[#878C89]">
                {user.email}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="bg-[#EFEFEE]" />
            <DropdownMenuItem
              className="rounded-[8px] px-2.5 py-1.5 text-[13px]"
              onClick={() => {
                onNavigate?.();
                router.push("/settings");
              }}
            >
              Profile &amp; Settings
            </DropdownMenuItem>
            <DropdownMenuItem
              className="rounded-[8px] px-2.5 py-1.5 text-[13px]"
              onClick={() => {
                onNavigate?.();
                router.push("/pricing");
              }}
            >
              <span>Plans</span>
              <Badge
                variant="secondary"
                className="ml-auto rounded-[6px] bg-[#EDF4EF] text-[10.5px] font-medium text-[#22704C]"
              >
                {user.plan}
              </Badge>
            </DropdownMenuItem>
            <DropdownMenuSeparator className="bg-[#EFEFEE]" />
            <DropdownMenuItem
              className="rounded-[8px] px-2.5 py-1.5 text-[13px] text-[#A34E62] focus:text-[#A34E62]"
              onClick={() => (authenticated ? signOut() : router.push("/login"))}
            >
              <LogOut strokeWidth={1.5} className="mr-2 h-4 w-4" />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    );
  }

  return (
    <div className="border-t border-[#EFEFEE] px-2.5 py-2.5">
      <div className="flex items-center gap-2.5 rounded-[10px] px-1.5 py-1">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex min-w-0 flex-1 items-center gap-2.5 text-left focus-visible:outline-none"
            >
              <Avatar className="h-8 w-8 shrink-0 border border-[#E7E7E6]">
                <AvatarFallback className="bg-[#EFEFEE] text-[11px] font-semibold text-[#0E100F]">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[12.5px] font-semibold leading-tight text-[#0E100F]">
                  {user.name || "Farnavi Member"}
                </div>
                <div className="mt-0.5 truncate text-[11px] leading-tight text-[#878C89]">
                  {user.target || "Set target role"}
                </div>
              </div>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            side="top"
            className="w-56 rounded-[14px] border-[#E7E7E6] bg-white p-1.5 shadow-[0_16px_40px_-16px_rgba(14,16,15,0.2)]"
          >
            <DropdownMenuLabel className="px-2.5 py-2">
              <div className="truncate text-[13px] font-semibold text-[#0E100F]">
                {user.name || "Farnavi Member"}
              </div>
              <div className="truncate text-[11.5px] font-normal text-[#878C89]">
                {user.email}
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator className="bg-[#EFEFEE]" />
            <DropdownMenuItem
              className="rounded-[8px] px-2.5 py-1.5 text-[13px]"
              onClick={() => {
                onNavigate?.();
                router.push("/settings");
              }}
            >
              Profile &amp; Settings
            </DropdownMenuItem>
            <DropdownMenuItem
              className="rounded-[8px] px-2.5 py-1.5 text-[13px]"
              onClick={() => {
                onNavigate?.();
                router.push("/pricing");
              }}
            >
              <span>Plans</span>
              <Badge
                variant="secondary"
                className="ml-auto rounded-[6px] bg-[#EDF4EF] text-[10.5px] font-medium text-[#22704C]"
              >
                {user.plan}
              </Badge>
            </DropdownMenuItem>
            <DropdownMenuSeparator className="bg-[#EFEFEE]" />
            <DropdownMenuItem
              className="rounded-[8px] px-2.5 py-1.5 text-[13px] text-[#A34E62] focus:text-[#A34E62]"
              onClick={() => (authenticated ? signOut() : router.push("/login"))}
            >
              <LogOut strokeWidth={1.5} className="mr-2 h-4 w-4" />
              Log out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Link
          href="/settings"
          onClick={onNavigate}
          aria-label="Settings"
          className="grid h-7 w-7 shrink-0 place-items-center rounded-[8px] text-[#7D827F] transition-colors hover:bg-[#F1F2F0] hover:text-[#0E100F]"
        >
          <Settings strokeWidth={1.5} className="h-[15px] w-[15px]" />
        </Link>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { docs, tracker } = useStore();
  const isEditorRoute = path.startsWith("/editor");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [cmd, setCmd] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  useEffect(() => {
    const fn = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCmd((v) => !v);
      }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, []);

  const title = TITLES[path] ?? (isEditorRoute ? "Resume Studio" : "Farnavi");
  const counts = useMemo(
    () => ({ docs: docs.length, tracker: tracker.length }),
    [docs.length, tracker.length]
  );

  if (isEditorRoute) {
    return (
      <TooltipProvider delayDuration={200}>
        <div className="v5-studio-atmosphere min-h-screen p-[12px] overflow-x-clip">
          {children}
        </div>
      </TooltipProvider>
    );
  }

  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex min-h-screen gap-[10px] bg-[#F2F3F1] p-[10px] pb-[72px] overflow-x-clip md:pb-[10px]">
        {/* Desktop White Rounded Sidebar Panel */}
        <aside
          className={cn(
            "v5-panel sticky top-[10px] hidden h-[calc(100vh-20px)] shrink-0 flex-col transition-[width] duration-200 ease-out md:flex",
            collapsed ? "w-[66px]" : "w-[228px]"
          )}
        >
          <div
            className={cn(
              "flex h-[54px] shrink-0 items-center px-4",
              collapsed ? "justify-center px-2" : "justify-between"
            )}
          >
            <SidebarBrand collapsed={collapsed} />
            {!collapsed && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 rounded-[8px] text-[#878C89] hover:bg-[#F1F2F0] hover:text-[#0E100F]"
                onClick={() => setCollapsed(true)}
                aria-label="Collapse sidebar"
              >
                <PanelLeftClose strokeWidth={1.5} className="h-[15px] w-[15px]" />
              </Button>
            )}
          </div>

          {collapsed && (
            <div className="flex justify-center pb-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 rounded-[8px] text-[#878C89] hover:bg-[#F1F2F0] hover:text-[#0E100F]"
                onClick={() => setCollapsed(false)}
                aria-label="Expand sidebar"
              >
                <PanelLeftOpen strokeWidth={1.5} className="h-[15px] w-[15px]" />
              </Button>
            </div>
          )}

          <NavLinks collapsed={collapsed} counts={counts} />
          <SidebarUpgradeCard collapsed={collapsed} />
          <SidebarUserRow collapsed={collapsed} />
        </aside>

        {/* Main Column — Transparent Background, Stack of Separate White Panels */}
        <div className="flex min-w-0 flex-1 flex-col gap-[10px]">
          {/* Standalone Top Bar Panel (54px, radius 16px) */}
          <header className="v5-bar sticky top-[10px] z-40 flex h-[54px] shrink-0 items-center gap-2 px-3 sm:px-4">
            <Sheet open={mobileNav} onOpenChange={setMobileNav}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Open workspace menu"
                  className="h-8 w-8 rounded-[8px] text-[#0E100F] hover:bg-[#F1F2F0] md:hidden"
                >
                  <Menu strokeWidth={1.5} className="h-[17px] w-[17px]" />
                </Button>
              </SheetTrigger>
              <SheetContent
                side="left"
                className="fnv-ds app-v5 flex w-[272px] flex-col border-r border-[#E7E7E6] bg-white p-0"
              >
                <SheetTitle className="flex h-[54px] items-center px-4">
                  <SidebarBrand />
                </SheetTitle>
                <NavLinks counts={counts} onNavigate={() => setMobileNav(false)} />
                <SidebarUpgradeCard />
                <SidebarUserRow onNavigate={() => setMobileNav(false)} />
              </SheetContent>
            </Sheet>

            <div className="truncate text-[14.5px] font-semibold tracking-[-0.01em] text-[#0E100F]">
              {title}
            </div>

            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={() => setCmd(true)}
                className="hidden h-9 w-[204px] items-center gap-2 rounded-[9px] border border-[#E7E7E6] bg-[#F7F8F6] px-2.5 text-[13px] text-[#878C89] transition-colors hover:bg-[#F1F2F0] hover:text-[#4A4F4C] md:inline-flex"
              >
                <Search strokeWidth={1.5} className="h-[15px] w-[15px] shrink-0 text-[#878C89]" />
                <span className="truncate">Search</span>
                <kbd className="ml-auto inline-flex items-center gap-0.5 rounded-[5px] border border-[#E7E7E6] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#878C89]">
                  <Command strokeWidth={1.5} className="h-2.5 w-2.5" />K
                </kbd>
              </button>

              <Button
                variant="ghost"
                size="icon"
                aria-label="Quick search"
                className="h-8 w-8 rounded-[8px] text-[#4A4F4C] hover:bg-[#F1F2F0] md:hidden"
                onClick={() => setCmd(true)}
              >
                <Search strokeWidth={1.5} className="h-4 w-4" />
              </Button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Notifications"
                    className="relative h-9 w-9 rounded-[9px] text-[#4A4F4C] hover:bg-[#F1F2F0]"
                  >
                    <Bell strokeWidth={1.5} className="h-4 w-4" />
                    <span className="absolute right-2 top-2 h-[7px] w-[7px] rounded-full bg-[#22704C] ring-2 ring-white" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-72 rounded-[14px] border-[#E7E7E6] bg-white p-1.5 shadow-[0_16px_40px_-16px_rgba(14,16,15,0.2)]"
                >
                  <DropdownMenuLabel className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#878C89]">
                    Notifications
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator className="bg-[#EFEFEE]" />
                  <div className="px-2.5 py-4 text-center text-[12.5px] text-[#878C89]">
                    You&apos;re all caught up.
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>

              {!((path ?? "") === "/documents" || (path ?? "").startsWith("/documents/")) && (
                <button
                  type="button"
                  onClick={() => setCreateOpen(true)}
                  className="v5-btn-forest inline-flex h-9 shrink-0 items-center gap-1.5 px-3 text-[13px] font-semibold sm:px-3.5"
                >
                  <Plus strokeWidth={1.5} className="h-[15px] w-[15px]" />
                  <span className="hidden sm:inline">New document</span>
                  <span className="sm:hidden">New</span>
                </button>
              )}
            </div>
          </header>

          <main
            className={cn(
              "w-full min-w-0 flex-1",
              isEditorRoute ? "" : "mx-auto max-w-[1360px]"
            )}
          >
            {children}
          </main>
        </div>

        {/* Mobile Bottom Navigation */}
        <nav
          aria-label="Mobile workspace navigation"
          className="v5-mobile-bar fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 px-1.5 py-1.5 md:hidden"
        >
          {[
            { href: "/dashboard", label: "Home", icon: Home },
            { href: "/documents", label: "Docs", icon: Files },
            { href: "/jobs", label: "Jobs", icon: Search },
            { href: "/tracker", label: "Tracker", icon: SquareKanban },
          ].map((it) => {
            const active = path === it.href;
            return (
              <Link
                key={it.href}
                href={it.href}
                className={cn(
                  "flex flex-col items-center justify-center gap-0.5 rounded-[10px] py-1.5 text-[10px] font-medium transition-colors",
                  active ? "bg-[#EDF4EF] font-semibold text-[#22704C]" : "text-[#7D827F]"
                )}
              >
                <it.icon strokeWidth={1.5} className="h-[17px] w-[17px]" />
                <span>{it.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileNav(true)}
            className="flex flex-col items-center justify-center gap-0.5 rounded-[10px] py-1.5 text-[10px] font-medium text-[#7D827F]"
          >
            <Menu strokeWidth={1.5} className="h-[17px] w-[17px]" />
            <span>More</span>
          </button>
        </nav>

        {/* Global New Document Modal */}
        <CreateResumeModal open={createOpen} onOpenChange={setCreateOpen} />

        {/* Command Palette (Cmd/Ctrl + K) */}
        <CommandDialog open={cmd} onOpenChange={setCmd}>
          <CommandInput placeholder="Search pages, documents, actions…" />
          <CommandList>
            <CommandEmpty>No results.</CommandEmpty>
            <CommandGroup heading="Pages">
              {NAV.flatMap((g) => g.items).map((it) => (
                <CommandItem
                  key={it.href}
                  onSelect={() => {
                    router.push(it.href);
                    setCmd(false);
                  }}
                >
                  <it.icon strokeWidth={1.5} className="mr-2 h-4 w-4 text-[#22704C]" />
                  {it.label}
                </CommandItem>
              ))}
            </CommandGroup>
            <CommandGroup heading="Documents">
              {docs.map((d) => (
                <CommandItem
                  key={d.id}
                  onSelect={() => {
                    router.push(`/editor/${d.id}`);
                    setCmd(false);
                  }}
                >
                  <Files strokeWidth={1.5} className="mr-2 h-4 w-4 text-[#22704C]" />
                  {d.title}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </CommandDialog>
      </div>
    </TooltipProvider>
  );
}