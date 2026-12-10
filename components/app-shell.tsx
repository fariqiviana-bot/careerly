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
import { FarnaviLogo } from "@/components/farnavi-logo";
import {
  LayoutDashboard,
  Files,
  LayoutTemplate,
  ScanSearch,
  Search,
  SquareKanban,
  Zap,
  MessagesSquare,
  Sparkles,
  Map,
  Linkedin,
  Briefcase,
  LifeBuoy,
  Settings,
  Bell,
  Menu,
  Crown,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Command,
  Home,
  Plus,
} from "lucide-react";

const NAV = [
  {
    group: "Workspace",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/documents", label: "Documents", icon: Files },
      { href: "/templates", label: "Templates", icon: LayoutTemplate },
      { href: "/checker", label: "ATS Checker", icon: ScanSearch },
    ],
  },
  {
    group: "Job Search",
    items: [
      { href: "/jobs", label: "Find Jobs", icon: Search },
      { href: "/tracker", label: "Job Tracker", icon: SquareKanban },
      { href: "/auto-apply", label: "Auto Apply", icon: Zap },
      { href: "/interviews", label: "Interviews", icon: MessagesSquare },
    ],
  },
  {
    group: "AI Studio",
    items: [
      { href: "/ai", label: "Sage AI", icon: Sparkles },
      { href: "/ai/career-map", label: "Career Map", icon: Map },
      { href: "/ai/linkedin", label: "LinkedIn Coach", icon: Linkedin },
    ],
  },
  {
    group: "Resources",
    items: [
      { href: "/tools", label: "Career Tools", icon: Briefcase },
      { href: "/help", label: "Help Center", icon: LifeBuoy },
    ],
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
  "/auto-apply": "Auto Apply",
  "/interviews": "Interviews",
  "/ai": "Sage AI",
  "/ai/career-map": "Career Map",
  "/ai/linkedin": "LinkedIn Coach",
  "/tools": "Career Tools",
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

function NavLinks({
  collapsed,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const path = usePathname();
  return (
    <nav
      aria-label="Workspace navigation"
      className="flex-1 space-y-5 overflow-y-auto px-3 py-1 scrollbar-thin"
    >
      {NAV.map((g) => (
        <div key={g.group}>
          {!collapsed && (
            <div className="mb-1.5 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#7C887F]">
              {g.group}
            </div>
          )}
          <div className="space-y-0.5">
            {g.items.map((it) => {
              const active = path === it.href;
              const link = (
                <Link
                  href={it.href}
                  onClick={onNavigate}
                  data-active={active ? "true" : "false"}
                  className={cn(
                    "fnv-ws-nav-item flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px]",
                    collapsed && "justify-center px-0"
                  )}
                >
                  <it.icon
                    className={cn(
                      "h-[17px] w-[17px] shrink-0 transition-colors",
                      active ? "text-[#2E4636]" : "text-[#6A786D]"
                    )}
                  />
                  {!collapsed && <span className="truncate">{it.label}</span>}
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

function UserBlock({ collapsed }: { collapsed?: boolean }) {
  const { user } = useStore();
  const initials = useMemo(() => getInitials(user.name), [user.name]);
  return (
    <div className={cn("px-3 pb-3 pt-2", collapsed && "flex justify-center px-2")}>
      <div
        className={cn(
          "flex items-center gap-2.5 rounded-2xl border border-white/85 bg-white/60 p-2 shadow-[0_2px_10px_-6px_rgba(29,42,34,0.16)]",
          collapsed && "h-10 w-10 justify-center p-0"
        )}
      >
        <Avatar className="h-8 w-8 shrink-0 border border-[#E2DACB]">
          <AvatarFallback className="bg-[#F6DFCF] text-[11.5px] font-semibold text-[#5E3A2A]">
            {initials}
          </AvatarFallback>
        </Avatar>
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold leading-tight text-[#1D2A22]">
              {user.name || "Farnavi Member"}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-[#7A847C]">
              {user.target || "Set your target role"}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function UpgradeCard() {
  return (
    <div className="px-3 pb-3 pt-2">
      <div className="fnv-ws-upgrade rounded-2xl p-3.5">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-[#1D2A22]">
          <span className="grid h-6 w-6 place-items-center rounded-lg bg-[#2E4636]/10 text-[#2E4636]">
            <Crown className="h-3.5 w-3.5" />
          </span>
          <span>Upgrade to Pro</span>
        </div>
        <p className="mt-1.5 text-[11.5px] leading-[1.45] text-[#4A5A4F]">
          Unlimited resumes, all 8 locked series, AI tailoring &amp; clean DOCX/PDF export.
        </p>
        <Button
          asChild
          size="sm"
          className="mt-3 h-8 w-full rounded-full bg-[#2E4636] text-[12px] font-semibold text-white hover:bg-[#22352A]"
        >
          <Link href="/pricing">See plans</Link>
        </Button>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { user, docs, authenticated, signOut } = useStore();
  const isEditorRoute = path.startsWith("/editor");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [cmd, setCmd] = useState(false);
  const initials = useMemo(() => getInitials(user.name), [user.name]);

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

  return (
    <TooltipProvider delayDuration={200}>
      <div className="fnv-ds fnv-ws-shell flex min-h-screen overflow-x-clip">
        {/* Desktop Craft-style Warm Linen Sidebar */}
        <aside
          className={cn(
            "fnv-ws-sidebar sticky top-0 hidden h-screen shrink-0 flex-col transition-[width] duration-200 ease-out md:flex",
            collapsed ? "w-[72px]" : "w-[254px]"
          )}
        >
          <div
            className={cn(
              "flex h-14 items-center px-4",
              collapsed ? "justify-center px-2" : "justify-between"
            )}
          >
            <Link
              href="/dashboard"
              className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#56705A] rounded-lg"
            >
              <FarnaviLogo collapsed={collapsed} size="md" />
            </Link>
            {!collapsed && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-full text-[#56705A] hover:bg-white/70 hover:text-[#1D2A22]"
                onClick={() => setCollapsed(true)}
                aria-label="Collapse sidebar"
              >
                <PanelLeftClose className="h-4 w-4" />
              </Button>
            )}
          </div>

          {collapsed && (
            <div className="flex justify-center pb-1">
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 rounded-full text-[#56705A] hover:bg-white/70 hover:text-[#1D2A22]"
                onClick={() => setCollapsed(false)}
                aria-label="Expand sidebar"
              >
                <PanelLeftOpen className="h-4 w-4" />
              </Button>
            </div>
          )}

          <UserBlock collapsed={collapsed} />
          <NavLinks collapsed={collapsed} />

          {!collapsed ? (
            <UpgradeCard />
          ) : (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  asChild
                  variant="ghost"
                  size="icon"
                  className="mx-auto mb-2 rounded-full text-[#2E4636] hover:bg-white/70"
                >
                  <Link href="/pricing" aria-label="Upgrade to Pro">
                    <Crown className="h-4 w-4" />
                  </Link>
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">Upgrade to Pro</TooltipContent>
            </Tooltip>
          )}

          <div
            className={cn(
              "border-t border-[#2E4636]/[0.07] p-3",
              collapsed && "flex justify-center"
            )}
          >
            <Link
              href="/settings"
              data-active={path === "/settings" ? "true" : "false"}
              className={cn(
                "fnv-ws-nav-item flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13.5px]",
                collapsed && "h-9 w-9 justify-center px-0"
              )}
            >
              <Settings className="h-[17px] w-[17px] shrink-0 text-[#6A786D]" />
              {!collapsed && <span>Settings</span>}
            </Link>
          </div>
        </aside>

        {/* Elevated Craft-style Paper Canvas */}
        <div className="fnv-ws-canvas fnv-ws-canvas-frame flex min-w-0 flex-1 flex-col">
          {/* Frosted Translucent Topbar */}
          <header className="fnv-ws-topbar sticky top-0 z-40 flex h-14 items-center gap-2 px-3.5 sm:px-6">
            <Sheet open={mobileNav} onOpenChange={setMobileNav}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Open workspace menu"
                  className="h-9 w-9 rounded-full text-[#1D2A22] hover:bg-[#F2ECE1] md:hidden"
                >
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>
              <SheetContent
                side="left"
                className="fnv-ds w-[288px] border-r border-[#E6DFD2] bg-[#F5F1E8] p-0"
              >
                <SheetTitle className="px-4 pt-4">
                  <FarnaviLogo size="md" />
                </SheetTitle>
                <UserBlock />
                <div className="flex h-[calc(100%-132px)] flex-col">
                  <NavLinks onNavigate={() => setMobileNav(false)} />
                  <UpgradeCard />
                </div>
              </SheetContent>
            </Sheet>

            <div className="fnv-serif truncate text-[20px] font-normal tracking-[-0.02em] text-[#1D2A22] sm:text-[23px]">
              {title}
            </div>

            <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
              <Button
                variant="outline"
                size="sm"
                className="hidden h-9 gap-2 rounded-full border-[#E6DFD2] bg-[#F6F2EA]/85 px-3.5 text-[13px] font-normal text-[#5A675E] shadow-none hover:bg-[#EFE9DD] hover:text-[#1D2A22] md:inline-flex"
                onClick={() => setCmd(true)}
              >
                <Search className="h-3.5 w-3.5" />
                <span>Quick search…</span>
                <kbd className="ml-1 inline-flex items-center gap-0.5 rounded-md border border-[#E2DACB] bg-white/90 px-1.5 py-0.5 text-[10px] font-medium text-[#6C776F]">
                  <Command className="h-2.5 w-2.5" />K
                </kbd>
              </Button>

              <Button
                variant="ghost"
                size="icon"
                aria-label="Quick search"
                className="h-9 w-9 rounded-full text-[#4A5A4F] hover:bg-[#F2ECE1] md:hidden"
                onClick={() => setCmd(true)}
              >
                <Search className="h-[18px] w-[18px]" />
              </Button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Notifications"
                    className="relative h-9 w-9 rounded-full text-[#4A5A4F] hover:bg-[#F2ECE1]"
                  >
                    <Bell className="h-[18px] w-[18px]" />
                    <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#E39A7B] ring-2 ring-[#FFFDF8]" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-80 rounded-2xl border-[#E6DFD2] bg-[#FFFDF8] p-1.5 shadow-[0_20px_48px_-20px_rgba(29,42,34,0.28)]"
                >
                  <DropdownMenuLabel className="px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#7A847C]">
                    Notifications
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator className="bg-[#EFE8DB]" />
                  <DropdownMenuItem className="flex flex-col items-start gap-0.5 rounded-xl px-2.5 py-2">
                    <span className="text-sm font-medium text-[#1D2A22]">
                      3 new jobs match “Product Designer”
                    </span>
                    <span className="text-xs text-[#7A847C]">Job alert · 2h ago</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem className="flex flex-col items-start gap-0.5 rounded-xl px-2.5 py-2">
                    <span className="text-sm font-medium text-[#1D2A22]">
                      Interview with Nova Labs tomorrow
                    </span>
                    <span className="text-xs text-[#7A847C]">Reminder · 5h ago</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem className="flex flex-col items-start gap-0.5 rounded-xl px-2.5 py-2">
                    <span className="text-sm font-medium text-[#1D2A22]">
                      Your weekly career digest is ready
                    </span>
                    <span className="text-xs text-[#7A847C]">Digest · 1d ago</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>

              <Button
                asChild
                size="sm"
                className="hidden h-9 rounded-full bg-[#2E4636] px-4 text-[13px] font-semibold text-white hover:bg-[#22352A] md:inline-flex"
              >
                <Link href="/pricing">
                  <Crown className="mr-1.5 h-3.5 w-3.5" />
                  Upgrade
                </Link>
              </Button>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-9 w-9 rounded-full hover:bg-[#F2ECE1]"
                    aria-label="Account menu"
                  >
                    <Avatar className="h-8 w-8 border border-[#E2DACB]">
                      <AvatarFallback className="bg-[#F6DFCF] text-[11.5px] font-semibold text-[#5E3A2A]">
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="w-56 rounded-2xl border-[#E6DFD2] bg-[#FFFDF8] p-1.5 shadow-[0_20px_48px_-20px_rgba(29,42,34,0.28)]"
                >
                  <DropdownMenuLabel className="px-2.5 py-2">
                    <div className="truncate text-sm font-semibold text-[#1D2A22]">
                      {user.name}
                    </div>
                    <div className="truncate text-xs font-normal text-[#7A847C]">
                      {user.email}
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator className="bg-[#EFE8DB]" />
                  <DropdownMenuItem
                    className="rounded-xl px-2.5 py-2"
                    onClick={() => router.push("/settings")}
                  >
                    Profile &amp; Settings
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="rounded-xl px-2.5 py-2"
                    onClick={() => router.push("/pricing")}
                  >
                    <span>Plans</span>
                    <Badge
                      variant="secondary"
                      className="ml-auto rounded-full bg-[#E8EFE4] text-[11px] text-[#2E4636]"
                    >
                      {user.plan}
                    </Badge>
                  </DropdownMenuItem>
                  <DropdownMenuSeparator className="bg-[#EFE8DB]" />
                  <DropdownMenuItem
                    className="rounded-xl px-2.5 py-2 text-[#A9573F] focus:text-[#A9573F]"
                    onClick={() => (authenticated ? signOut() : router.push("/login"))}
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    Log out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          <main
            className={cn(
              "mx-auto w-full min-w-0 flex-1",
              isEditorRoute
                ? "max-w-[1600px] px-3 pb-20 pt-4 md:px-6 md:pb-8"
                : "max-w-[1200px] px-4 pb-24 pt-6 md:px-8 md:pb-10"
            )}
          >
            {children}
          </main>
        </div>

        {/* Mobile Frosted Glass Bottom Navigation */}
        <nav
          aria-label="Mobile workspace navigation"
          className="fnv-ws-mobile-bar fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 px-1.5 py-1.5 md:hidden"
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
                  "flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium transition-colors",
                  active ? "bg-[#E8EFE4] text-[#2E4636] font-semibold" : "text-[#6D7970]"
                )}
              >
                <it.icon className="h-[18px] w-[18px]" />
                <span>{it.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileNav(true)}
            className="flex flex-col items-center justify-center gap-0.5 rounded-xl py-1.5 text-[10px] font-medium text-[#6D7970]"
          >
            <Plus className="h-[18px] w-[18px]" />
            <span>More</span>
          </button>
        </nav>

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
                  <it.icon className="mr-2 h-4 w-4 text-[#56705A]" />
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
                  <Files className="mr-2 h-4 w-4 text-[#56705A]" />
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