"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { cn } from "@/lib/utils";
import { useStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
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
import { CreateResumeModal } from "@/components/studio/create-resume-modal";
import {
  House,
  FileText,
  LayoutTemplate,
  ScanSearch,
  Search,
  SquareKanban,
  Send,
  MessagesSquare,
  Sparkles,
  Linkedin,
  CircleDollarSign,
  CircleHelp,
  Settings,
  Bell,
  Menu,
  Crown,
  LogOut,
  PanelLeft,
  Leaf,
  Plus,
  ExternalLink,
  Pin,
  PinOff,
  Check,
  AlertTriangle,
  XCircle,
  X,
  ChevronDown,
  Mail,
  Upload,
  type LucideIcon,
} from "lucide-react";

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  countKey?: "docs" | "tracker";
  kbd?: string;
};

type LiveJobState = {
  id: string;
  status: "running" | "done" | "need" | "error";
  title: string;
  progressLabel?: string;
  percent?: number;
  actionHref?: string;
  actionLabel?: string;
  steps?: Array<{ label: string; done: boolean }>;
};

const SIDEBAR_COLLAPSE_KEY = "farnavi.app.sidebarCollapsed";
const SIDEBAR_PINNED_KEY = "farnavi.app.pinnedNav";
const FREE_DOC_LIMIT = 3;

/**
 * Keep ALL existing product sections intact (Templates, ATS Checker, Apply Assistant,
 * LinkedIn Coach, Salary Insights) organized in the Main / Jobs / AI groups.
 */
const NAV_GROUPS: { group: string; items: NavItem[] }[] = [
  {
    group: "Main",
    items: [
      { href: "/dashboard", label: "Home", icon: House },
      { href: "/documents", label: "Documents", icon: FileText, countKey: "docs" },
      { href: "/templates", label: "Templates", icon: LayoutTemplate },
      { href: "/checker", label: "ATS Checker", icon: ScanSearch },
    ],
  },
  {
    group: "Jobs",
    items: [
      { href: "/jobs", label: "Find jobs", icon: Search },
      { href: "/tracker", label: "Job tracker", icon: SquareKanban, countKey: "tracker" },
      { href: "/auto-apply", label: "Apply Assistant", icon: Send },
      { href: "/interviews", label: "Interviews", icon: MessagesSquare },
    ],
  },
  {
    group: "AI",
    items: [
      { href: "/ai", label: "Sage", icon: Sparkles, kbd: "\u2318J" },
      { href: "/ai/linkedin", label: "LinkedIn Coach", icon: Linkedin },
      { href: "/tools", label: "Salary Insights", icon: CircleDollarSign },
    ],
  },
];

const ALL_NAV_ITEMS: NavItem[] = [
  ...NAV_GROUPS.flatMap((g) => g.items),
  { href: "/pricing", label: "Plans & Pricing", icon: Crown },
  { href: "/settings", label: "Settings", icon: Settings },
  { href: "/help", label: "Help", icon: CircleHelp },
];

const TITLES: Record<string, string> = {
  "/": "Home",
  "/dashboard": "Home",
  "/documents": "Documents",
  "/templates": "Templates",
  "/checker": "ATS Checker",
  "/jobs": "Find jobs",
  "/tracker": "Job tracker",
  "/auto-apply": "Apply Assistant",
  "/interviews": "Interviews",
  "/ai": "Sage",
  "/ai/career-map": "Career Map",
  "/ai/linkedin": "LinkedIn Coach",
  "/tools": "Salary Insights",
  "/pricing": "Plans & Pricing",
  "/settings": "Settings",
  "/help": "Help",
};

function getInitials(name?: string | null): string {
  const clean = (name || "").trim();
  if (!clean) return "FN";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function formatPlanLabel(plan?: string | null): string {
  const raw = (plan || "Free").trim();
  if (!raw) return "Free plan";
  if (/plan$/i.test(raw)) return raw;
  return `${raw.charAt(0).toUpperCase()}${raw.slice(1).toLowerCase()} plan`;
}

function SidebarBrand({
  collapsed,
  onToggleCollapse,
  showCollapseBtn = true,
}: {
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  showCollapseBtn?: boolean;
}) {
  if (collapsed) {
    return (
      <div className="mb-2.5 flex justify-center">
        <Tooltip delayDuration={350}>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="app-brand-mark app-focus group relative cursor-pointer transition-transform hover:scale-[1.04]"
            >
              <Leaf
                strokeWidth={1.7}
                className="h-[15px] w-[15px] transition-opacity duration-150 group-hover:opacity-0"
              />
              <PanelLeft
                strokeWidth={1.7}
                className="absolute h-[15px] w-[15px] opacity-0 transition-opacity duration-150 group-hover:opacity-100"
              />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={10} className="app-rail-tooltip flex items-center gap-2">
            <span>Expand sidebar</span>
            <span className="app-mono opacity-75">{"\u2318\\"}</span>
          </TooltipContent>
        </Tooltip>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5 px-1.5 pb-3">
      <Link
        href="/dashboard"
        aria-label="Farnavi Home"
        className="app-focus inline-flex items-center gap-2.5 rounded-[10px]"
      >
        <span className="app-brand-mark">
          <Leaf strokeWidth={1.7} className="h-[15px] w-[15px]" />
        </span>
        <span className="app-brand-wordmark">Farnavi</span>
      </Link>

      {showCollapseBtn && onToggleCollapse && (
        <Tooltip delayDuration={350}>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Collapse sidebar"
              className="app-focus ml-auto grid h-7 w-7 cursor-pointer place-items-center rounded-[8px] text-[var(--app-ink-3)] transition-colors hover:bg-[var(--app-fill-2)] hover:text-[var(--app-ink)]"
            >
              <PanelLeft strokeWidth={1.7} className="h-[15px] w-[15px]" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={8} className="app-rail-tooltip flex items-center gap-2">
            <span>Collapse sidebar</span>
            <span className="app-mono opacity-75">{"\u2318\\"}</span>
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}

function NavLinks({
  collapsed,
  counts,
  pinnedHrefs,
  onNavigate,
  onContextMenuItem,
}: {
  collapsed?: boolean;
  counts: { docs: number; tracker: number };
  pinnedHrefs: string[];
  onNavigate?: () => void;
  onContextMenuItem?: (e: React.MouseEvent, item: NavItem) => void;
}) {
  const path = usePathname();
  const navRef = useRef<HTMLElement | null>(null);

  const handleNavKeyDown = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const links = Array.from(
      navRef.current?.querySelectorAll<HTMLAnchorElement>('a[data-nav-link="true"]') ?? []
    );
    if (links.length === 0) return;
    const idx = links.indexOf(document.activeElement as HTMLAnchorElement);
    if (idx < 0) return;
    e.preventDefault();
    const nextIdx =
      e.key === "ArrowDown"
        ? (idx + 1) % links.length
        : (idx - 1 + links.length) % links.length;
    links[nextIdx]?.focus();
  };

  const pinnedItems = useMemo(
    () =>
      pinnedHrefs
        .map((href) => ALL_NAV_ITEMS.find((i) => i.href === href))
        .filter((x): x is NavItem => Boolean(x)),
    [pinnedHrefs]
  );

  const renderLink = (it: NavItem) => {
    const active = path === it.href || (it.href === "/dashboard" && path === "/");
    const badgeCount = it.countKey ? counts[it.countKey] : 0;
    const isPinned = pinnedHrefs.includes(it.href);

    if (collapsed) {
      return (
        <Tooltip key={it.href} delayDuration={350}>
          <TooltipTrigger asChild>
            <Link
              href={it.href}
              data-nav-link="true"
              data-active={active ? "true" : "false"}
              data-collapsed="true"
              aria-label={badgeCount > 0 ? `${it.label} (${badgeCount})` : it.label}
              onClick={onNavigate}
              onContextMenu={(e) => onContextMenuItem?.(e, it)}
              className="app-nav-item app-focus"
            >
              <it.icon strokeWidth={1.7} className="h-[17px] w-[17px] shrink-0" />
              {badgeCount > 0 && !active && (
                <span className="app-nav-dot" aria-hidden="true" />
              )}
            </Link>
          </TooltipTrigger>
          <TooltipContent
            side="right"
            sideOffset={10}
            className="app-rail-tooltip flex items-center gap-2"
          >
            <span>{it.label}</span>
            {badgeCount > 0 && <span className="app-tnum opacity-70">{badgeCount}</span>}
            {!badgeCount && it.kbd && <span className="app-mono opacity-70">{it.kbd}</span>}
          </TooltipContent>
        </Tooltip>
      );
    }

    return (
      <Link
        key={it.href}
        href={it.href}
        data-nav-link="true"
        data-active={active ? "true" : "false"}
        data-collapsed="false"
        onClick={onNavigate}
        onContextMenu={(e) => onContextMenuItem?.(e, it)}
        className="app-nav-item app-focus"
      >
        <span className="app-nav-icon-slot">
          <it.icon strokeWidth={1.7} className="h-4 w-4" />
        </span>
        <span className="truncate">{it.label}</span>
        {isPinned && (
          <Pin
            strokeWidth={1.7}
            aria-hidden="true"
            className="h-3 w-3 shrink-0 text-[var(--app-ink-3)] opacity-70"
          />
        )}
        {badgeCount > 0 && <span className="app-nav-count">{badgeCount}</span>}
        {!badgeCount && it.kbd && <span className="app-nav-kbd">{it.kbd}</span>}
      </Link>
    );
  };

  return (
    <nav
      ref={navRef}
      onKeyDown={handleNavKeyDown}
      aria-label="Workspace navigation"
      className={cn(
        "app-nav-scroll scrollbar-thin",
        collapsed && "flex flex-col items-center gap-1"
      )}
    >
      {pinnedItems.length > 0 && !collapsed && (
        <div className="mb-2">
          <div className="app-nav-group-label">Pinned</div>
          <div className="space-y-0.5">{pinnedItems.map((it) => renderLink(it))}</div>
        </div>
      )}

      {collapsed ? (
        <div className="flex w-full flex-col items-center gap-1">
          {NAV_GROUPS.map((g, gIdx) => (
            <React.Fragment key={g.group}>
              {gIdx > 0 && (
                <div
                  className="my-1 h-px w-5 shrink-0 bg-[var(--app-hair)]"
                  aria-hidden="true"
                />
              )}
              {g.items.map((it) => renderLink(it))}
            </React.Fragment>
          ))}
        </div>
      ) : (
        <div className="space-y-2">
          {NAV_GROUPS.map((g, gIdx) => (
            <div key={g.group}>
              <div className={cn("app-nav-group-label", gIdx === 0 && "pt-0")}>
                {g.group}
              </div>
              <div className="space-y-0.5">{g.items.map((it) => renderLink(it))}</div>
            </div>
          ))}
        </div>
      )}
    </nav>
  );
}

function SidebarFooter({
  collapsed,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const path = usePathname();
  const router = useRouter();
  const { user, authenticated, signOut } = useStore();
  const initials = useMemo(() => getInitials(user.name), [user.name]);
  const planLabel = useMemo(() => formatPlanLabel(user.plan), [user.plan]);
  const helpActive = path === "/help";

  const accountMenuContent = (
    <DropdownMenuContent
      align={collapsed ? "end" : "start"}
      side={collapsed ? "right" : "top"}
      sideOffset={collapsed ? 10 : 6}
      className="app-glass-strong w-56 rounded-[14px] border-0 p-1.5"
    >
      <DropdownMenuLabel className="px-2.5 py-2">
        <div className="truncate text-[13px] font-semibold text-[var(--app-ink)]">
          {user.name || "Farnavi Member"}
        </div>
        <div className="truncate text-[11.5px] font-normal text-[var(--app-ink-3)]">
          {user.email}
        </div>
      </DropdownMenuLabel>
      <DropdownMenuSeparator className="bg-[var(--app-hair)]" />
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
        <span className="ml-auto rounded-[6px] bg-[var(--app-sage-100)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--app-forest)]">
          {user.plan || "Free"}
        </span>
      </DropdownMenuItem>
      <DropdownMenuSeparator className="bg-[var(--app-hair)]" />
      <DropdownMenuItem
        className="rounded-[8px] px-2.5 py-1.5 text-[13px] text-[var(--app-stop-ink)] focus:text-[var(--app-stop-ink)]"
        onClick={() => (authenticated ? signOut() : router.push("/login"))}
      >
        <LogOut strokeWidth={1.7} className="mr-2 h-4 w-4" />
        Log out
      </DropdownMenuItem>
    </DropdownMenuContent>
  );

  if (collapsed) {
    return (
      <div className="mt-auto flex shrink-0 flex-col items-center gap-1.5 pt-2">
        <Tooltip delayDuration={350}>
          <TooltipTrigger asChild>
            <Link
              href="/help"
              onClick={onNavigate}
              data-active={helpActive ? "true" : "false"}
              data-collapsed="true"
              aria-label="Help"
              className="app-nav-item app-focus"
            >
              <CircleHelp strokeWidth={1.7} className="h-[17px] w-[17px]" />
            </Link>
          </TooltipTrigger>
          <TooltipContent side="right" sideOffset={10} className="app-rail-tooltip">
            Help
          </TooltipContent>
        </Tooltip>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Account menu"
              className="app-focus grid h-10 w-[42px] cursor-pointer place-items-center rounded-[10px] transition-colors hover:bg-[var(--app-fill-2)]"
            >
              <span className="app-user-avatar" data-size="sm">
                {initials}
              </span>
            </button>
          </DropdownMenuTrigger>
          {accountMenuContent}
        </DropdownMenu>
      </div>
    );
  }

  return (
    <div className="mt-auto shrink-0 pt-2">
      {/* Help link */}
      <Link
        href="/help"
        onClick={onNavigate}
        data-active={helpActive ? "true" : "false"}
        data-collapsed="false"
        className="app-nav-item app-focus"
      >
        <span className="app-nav-icon-slot">
          <CircleHelp strokeWidth={1.7} className="h-4 w-4" />
        </span>
        <span className="truncate">Help</span>
      </Link>

      {/* Go Pro card */}
      <div className="app-pro-card">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--app-ink)]">
          <Crown strokeWidth={1.7} className="h-[15px] w-[15px] text-[var(--app-design)]" />
          <span>Go Pro</span>
        </div>
        <p className="mt-1 mb-2.5 text-[12px] leading-snug text-[var(--app-ink-2)]">
          8 more templates and unlimited checks
        </p>
        <Button asChild variant="app-secondary" size="sm" className="h-[30px] w-full justify-center">
          <Link href="/pricing" onClick={onNavigate}>
            See plans
          </Link>
        </Button>
      </div>

      {/* User row */}
      <div className="flex items-center gap-2.5 px-1.5 pt-1">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="app-focus flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-[10px] py-1 text-left"
            >
              <span className="app-user-avatar">{initials}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[13px] font-medium leading-tight text-[var(--app-ink)]">
                  {user.name || "Farnavi Member"}
                </div>
                <div className="mt-0.5 truncate text-[11.5px] leading-tight text-[var(--app-ink-3)]">
                  {planLabel}
                </div>
              </div>
            </button>
          </DropdownMenuTrigger>
          {accountMenuContent}
        </DropdownMenu>

        <Link
          href="/settings"
          onClick={onNavigate}
          aria-label="Settings"
          className="app-focus grid h-8 w-8 shrink-0 place-items-center rounded-[9px] text-[var(--app-ink-3)] transition-colors hover:bg-[var(--app-fill-2)] hover:text-[var(--app-ink)]"
        >
          <Settings strokeWidth={1.7} className="h-[15px] w-[15px]" />
        </Link>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { docs, tracker, user } = useStore();
  const isEditorRoute = path.startsWith("/editor");

  const [collapsed, setCollapsed] = useState(false);
  const [pinnedHrefs, setPinnedHrefs] = useState<string[]>([]);
  const [mobileNav, setMobileNav] = useState(false);
  const [cmd, setCmd] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [createInitialMode, setCreateInitialMode] = useState<"hub" | "upload">("hub");
  const [notifOpen, setNotifOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [liveJob, setLiveJob] = useState<LiveJobState | null>(null);
  const [liveSheetOpen, setLiveSheetOpen] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; item: NavItem } | null>(null);

  // Restore sidebar collapsed + pinned state per device
  useEffect(() => {
    try {
      if (window.localStorage.getItem(SIDEBAR_COLLAPSE_KEY) === "true") {
        setCollapsed(true);
      }
      const rawPinned = window.localStorage.getItem(SIDEBAR_PINNED_KEY);
      if (rawPinned) {
        const parsed = JSON.parse(rawPinned);
        if (Array.isArray(parsed)) {
          setPinnedHrefs(parsed.filter((x): x is string => typeof x === "string"));
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSE_KEY, next ? "true" : "false");
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  const togglePinNav = useCallback((href: string) => {
    setPinnedHrefs((prev) => {
      const next = prev.includes(href) ? prev.filter((h) => h !== href) : [...prev, href];
      try {
        window.localStorage.setItem(SIDEBAR_PINNED_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);

  // Scroll shadow elevation for top bar
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Global keyboard shortcuts: Cmd/Ctrl+K (search), Cmd/Ctrl+\ (collapse), Cmd/Ctrl+J (Sage), Alt+N (notifications), Esc
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const key = e.key.toLowerCase();

      if (mod && key === "k") {
        e.preventDefault();
        setCmd((v) => !v);
        return;
      }
      if (mod && e.key === "\\") {
        e.preventDefault();
        toggleCollapsed();
        return;
      }
      if (mod && key === "j") {
        e.preventDefault();
        const ev = new CustomEvent("farnavi:ask-sage", { cancelable: true });
        const notCancelled = window.dispatchEvent(ev);
        if (notCancelled && path !== "/ai") {
          router.push("/ai");
        }
        return;
      }
      if (e.altKey && !mod && key === "n") {
        e.preventDefault();
        setNotifOpen((prev) => {
          const next = !prev;
          if (next) setUnreadCount(0);
          return next;
        });
        return;
      }
      if (e.key === "Escape") {
        setCtxMenu(null);
        setLiveSheetOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [path, router, toggleCollapsed]);

  // Background live pill & notification count listeners
  useEffect(() => {
    let hideTimer: ReturnType<typeof setTimeout> | null = null;
    const onLiveJob = (e: Event) => {
      const detail = (e as CustomEvent<LiveJobState | null>).detail;
      if (hideTimer) clearTimeout(hideTimer);
      setLiveJob(detail);
      if (detail?.status === "done") {
        hideTimer = setTimeout(() => {
          setLiveJob(null);
          setLiveSheetOpen(false);
        }, 4000);
      }
    };
    const onNotifCount = (e: Event) => {
      const count = Number((e as CustomEvent<number>).detail);
      if (Number.isFinite(count) && count >= 0) {
        setUnreadCount(Math.floor(count));
      }
    };
    window.addEventListener("farnavi:live-job", onLiveJob);
    window.addEventListener("farnavi:notifications-unread", onNotifCount);
    return () => {
      window.removeEventListener("farnavi:live-job", onLiveJob);
      window.removeEventListener("farnavi:notifications-unread", onNotifCount);
      if (hideTimer) clearTimeout(hideTimer);
    };
  }, []);

  const title = TITLES[path] ?? (isEditorRoute ? "Resume Studio" : "Farnavi");
  const activeDocsCount = useMemo(
    () => docs.filter((d) => !(d as { deletedAt?: string | null }).deletedAt).length,
    [docs]
  );
  const counts = useMemo(
    () => ({ docs: activeDocsCount, tracker: tracker.length }),
    [activeDocsCount, tracker.length]
  );
  const isFreePlan = (user.plan || "free").trim().toLowerCase() === "free";
  const atDocLimit = isFreePlan && activeDocsCount >= FREE_DOC_LIMIT;

  // Studio Editor route retains its full-bleed Studio atmosphere shell untouched
  if (isEditorRoute) {
    return (
      <TooltipProvider delayDuration={200}>
        <div className="v5-studio-atmosphere min-h-screen overflow-x-clip p-[12px]">
          {children}
        </div>
      </TooltipProvider>
    );
  }

  return (
    <TooltipProvider delayDuration={200}>
      <div className="relative z-[1] flex min-h-screen overflow-x-clip pb-[72px] md:pb-0">
        {/* DESKTOP EDGE-TO-EDGE FULL-HEIGHT GLASS SIDEBAR (244px / 64px) */}
        <aside
          data-collapsed={collapsed ? "true" : "false"}
          className="app-sidebar hidden flex-col md:flex"
        >
          <SidebarBrand collapsed={collapsed} onToggleCollapse={toggleCollapsed} />

          <NavLinks
            collapsed={collapsed}
            counts={counts}
            pinnedHrefs={pinnedHrefs}
            onContextMenuItem={(e, item) => {
              e.preventDefault();
              setCtxMenu({ x: e.clientX, y: e.clientY, item });
            }}
          />

          <SidebarFooter collapsed={collapsed} />
        </aside>

        {/* MAIN COLUMN (12px outer padding, 14px vertical rhythm; capped 1480px & centered > 1600px) */}
        <div className="flex min-w-0 flex-1 justify-center">
          <div className="app-main-col flex flex-col gap-[var(--app-gap)]">
          {/* FLOATING GLASS TOP BAR (54px, radius 16px) */}
          <header
            data-scrolled={scrolled ? "true" : "false"}
            className="app-topbar flex shrink-0 items-center gap-2.5"
          >
            {/* Mobile-only Hamburger Trigger (strictly hidden on md+) */}
            <Sheet open={mobileNav} onOpenChange={setMobileNav}>
              <SheetTrigger asChild>
                <button
                  type="button"
                  aria-label="Open workspace menu"
                  className="app-icon-btn app-focus -ml-2 grid place-items-center cursor-pointer md:hidden"
                >
                  <Menu strokeWidth={1.7} className="h-[17px] w-[17px]" />
                </button>
              </SheetTrigger>
              <SheetContent
                side="left"
                className="fnv-ds app-v5 app-glass-strong flex w-[272px] flex-col border-r border-[var(--app-hair)] p-4"
              >
                <SheetTitle className="sr-only">Workspace navigation</SheetTitle>
                <SidebarBrand showCollapseBtn={false} />
                <NavLinks
                  counts={counts}
                  pinnedHrefs={pinnedHrefs}
                  onNavigate={() => setMobileNav(false)}
                />
                <SidebarFooter onNavigate={() => setMobileNav(false)} />
              </SheetContent>
            </Sheet>

            {/* Left: Breadcrumb */}
            <div className="truncate text-[13px] font-medium text-[var(--app-ink)]">
              {title}
            </div>

            {/* Center: Light Glass Live Pill (only visible while a background job runs) */}
            {liveJob && (
              <div className="relative mx-auto hidden lg:block">
                <button
                  type="button"
                  data-status={liveJob.status}
                  onClick={() => setLiveSheetOpen((v) => !v)}
                  aria-expanded={liveSheetOpen}
                  className="app-live-pill app-focus inline-flex cursor-pointer items-center gap-2.5"
                >
                  {liveJob.status === "running" && (
                    <span
                      className="app-live-ring"
                      style={
                        {
                          "--live-pct": `${Math.min(100, Math.max(0, liveJob.percent ?? 60))}%`,
                        } as React.CSSProperties
                      }
                    />
                  )}
                  {liveJob.status === "done" && (
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--app-ok-ink)] text-[var(--app-paper)]">
                      <Check strokeWidth={2.4} className="h-3 w-3" />
                    </span>
                  )}
                  {liveJob.status === "need" && (
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--app-need)] text-[var(--app-paper)]">
                      <AlertTriangle strokeWidth={2} className="h-3 w-3" />
                    </span>
                  )}
                  {liveJob.status === "error" && (
                    <span className="grid h-5 w-5 place-items-center rounded-full bg-[var(--app-stop)] text-[var(--app-paper)]">
                      <XCircle strokeWidth={2} className="h-3 w-3" />
                    </span>
                  )}
                  <span className="font-medium text-[var(--app-ink)]">{liveJob.title}</span>
                  {liveJob.progressLabel && (
                    <span className="app-tnum text-[var(--app-ink-3)]">
                      {liveJob.progressLabel}
                    </span>
                  )}
                  <span className="app-live-view-chip">
                    {liveJob.actionLabel || "View"}
                  </span>
                </button>

                {liveSheetOpen && (
                  <div className="app-glass-strong absolute left-1/2 top-[42px] z-50 w-[380px] -translate-x-1/2 rounded-[22px] p-4 text-[12.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--app-ink)]">
                        {liveJob.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => setLiveSheetOpen(false)}
                        aria-label="Close live status"
                        className="app-focus grid h-6 w-6 cursor-pointer place-items-center rounded-full text-[var(--app-ink-3)] hover:bg-[var(--app-fill-2)]"
                      >
                        <X strokeWidth={1.7} className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {typeof liveJob.percent === "number" && (
                      <div className="my-2.5 h-1 overflow-hidden rounded-full bg-[var(--app-fill-3)]">
                        <div
                          className="h-full rounded-full bg-[var(--app-forest)] transition-all"
                          style={{ width: `${Math.min(100, Math.max(0, liveJob.percent))}%` }}
                        />
                      </div>
                    )}
                    {liveJob.steps && liveJob.steps.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {liveJob.steps.map((st, idx) => (
                          <div
                            key={idx}
                            className="flex items-center gap-2 text-[var(--app-ink-2)]"
                          >
                            <span
                              className={cn(
                                "grid h-4 w-4 shrink-0 place-items-center rounded-full",
                                st.done
                                  ? "bg-[var(--app-ok-bg)] text-[var(--app-ok-ink)]"
                                  : "bg-[var(--app-fill-2)] text-[var(--app-ink-3)]"
                              )}
                            >
                              {st.done && <Check strokeWidth={2.2} className="h-2.5 w-2.5" />}
                            </span>
                            <span className="truncate">{st.label}</span>
                          </div>
                        ))}
                      </div>
                    )}
                    {liveJob.actionHref && (
                      <div className="mt-3 flex justify-end">
                        <Button
                          variant="app-secondary"
                          size="sm"
                          onClick={() => {
                            setLiveSheetOpen(false);
                            router.push(liveJob.actionHref!);
                          }}
                        >
                          {liveJob.actionLabel || "Open"}
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Right: Search 240x36 + Bell (nothing-new / count / open + ⌥N tooltip) + New document */}
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCmd(true)}
                aria-label="Search (Command K)"
                className="app-search-trigger app-focus hidden cursor-pointer items-center gap-2 md:inline-flex"
              >
                <Search strokeWidth={1.7} className="h-[15px] w-[15px] shrink-0" />
                <span className="truncate">Search</span>
                <kbd className="app-kbd-chip">{"\u2318K"}</kbd>
              </button>

              <button
                type="button"
                aria-label="Quick search"
                onClick={() => setCmd(true)}
                className="app-icon-btn app-focus grid place-items-center cursor-pointer md:hidden"
              >
                <Search strokeWidth={1.7} className="h-4 w-4" />
              </button>

              <DropdownMenu
                open={notifOpen}
                onOpenChange={(next) => {
                  setNotifOpen(next);
                  if (next) setUnreadCount(0);
                }}
              >
                <Tooltip delayDuration={400}>
                  <TooltipTrigger asChild>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        data-open={notifOpen ? "true" : "false"}
                        aria-label={
                          unreadCount > 0
                            ? `Notifications (${unreadCount} unread)`
                            : "Notifications"
                        }
                        className="app-icon-btn app-focus relative grid place-items-center cursor-pointer"
                      >
                        <Bell strokeWidth={1.7} className="h-4 w-4" />
                        {unreadCount > 0 && (
                          <span className="app-bell-count" aria-hidden="true">
                            {unreadCount > 9 ? "9+" : unreadCount}
                          </span>
                        )}
                      </button>
                    </DropdownMenuTrigger>
                  </TooltipTrigger>
                  <TooltipContent
                    side="bottom"
                    sideOffset={8}
                    className="app-rail-tooltip flex items-center gap-2"
                  >
                    <span>Notifications</span>
                    <span className="app-mono opacity-70">{"\u2325N"}</span>
                  </TooltipContent>
                </Tooltip>
                <DropdownMenuContent
                  align="end"
                  className="app-glass-strong w-80 rounded-[20px] border-0 p-3"
                >
                  <DropdownMenuLabel className="flex items-center justify-between px-1.5 py-1">
                    <span className="app-serif text-[18px] font-normal text-[var(--app-ink)]">
                      Notifications
                    </span>
                    <span className="app-mono text-[10px] text-[var(--app-ink-3)]">
                      {"\u2325N"}
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator className="my-1.5 bg-[var(--app-hair)]" />
                  <div className="px-2 py-5 text-center text-[12.5px] text-[var(--app-ink-3)]">
                    You&apos;re all caught up.
                  </div>
                </DropdownMenuContent>
              </DropdownMenu>

              {!((path ?? "") === "/documents" || (path ?? "").startsWith("/documents/")) &&
                (atDocLimit ? (
                  <Tooltip delayDuration={350}>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="app-secondary"
                        onClick={() => router.push("/pricing")}
                        className="h-9 shrink-0 gap-1.5 px-4 text-[var(--app-ink-2)]"
                      >
                        <Plus strokeWidth={1.7} className="h-[15px] w-[15px]" />
                        <span className="hidden sm:inline">
                          New document &middot; {FREE_DOC_LIMIT} of {FREE_DOC_LIMIT} used
                        </span>
                        <span className="sm:hidden">
                          {FREE_DOC_LIMIT} of {FREE_DOC_LIMIT} used
                        </span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent
                      side="bottom"
                      sideOffset={8}
                      className="app-rail-tooltip"
                    >
                      Free plan limit reached &middot; click to see plans
                    </TooltipContent>
                  </Tooltip>
                ) : (
                  <div className="app-split-btn inline-flex h-9 shrink-0 items-stretch">
                    <button
                      type="button"
                      onClick={() => {
                        setCreateInitialMode("hub");
                        setCreateOpen(true);
                      }}
                      className="app-split-main app-focus inline-flex cursor-pointer items-center gap-1.5 pl-3.5 pr-3 text-[13px] font-medium"
                    >
                      <Plus strokeWidth={1.7} className="h-[15px] w-[15px]" />
                      <span className="hidden sm:inline">New document</span>
                      <span className="sm:hidden">New</span>
                    </button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label="More document options"
                          className="app-split-arrow app-focus grid w-8 cursor-pointer place-items-center"
                        >
                          <ChevronDown strokeWidth={1.8} className="h-3.5 w-3.5" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent
                        align="end"
                        sideOffset={8}
                        className="app-glass-strong w-56 rounded-[14px] border-0 p-1.5"
                      >
                        <DropdownMenuItem
                          className="cursor-pointer rounded-[9px] px-2.5 py-2 text-[13px]"
                          onClick={() => {
                            setCreateInitialMode("hub");
                            setCreateOpen(true);
                          }}
                        >
                          <FileText strokeWidth={1.7} className="mr-2 h-4 w-4 text-[var(--app-forest)]" />
                          <span>Resume</span>
                        </DropdownMenuItem>
                        <DropdownMenuItem
                          className="cursor-pointer rounded-[9px] px-2.5 py-2 text-[13px]"
                          onClick={() => router.push("/documents?tab=cover")}
                        >
                          <Mail strokeWidth={1.7} className="mr-2 h-4 w-4 text-[var(--app-ink-2)]" />
                          <span>Cover letter</span>
                        </DropdownMenuItem>
                        <DropdownMenuSeparator className="bg-[var(--app-hair)]" />
                        <DropdownMenuItem
                          className="cursor-pointer rounded-[9px] px-2.5 py-2 text-[13px]"
                          onClick={() => {
                            setCreateInitialMode("upload");
                            setCreateOpen(true);
                          }}
                        >
                          <Upload strokeWidth={1.7} className="mr-2 h-4 w-4 text-[var(--app-ink-2)]" />
                          <span>Import a PDF or LinkedIn</span>
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                ))}
            </div>
          </header>

          <main className="w-full min-w-0 flex-1">
            {children}
          </main>
          </div>
        </div>

        {/* SIDEBAR ITEM RIGHT-CLICK GLASS MENU */}
        {ctxMenu && (
          <>
            <div
              className="fixed inset-0 z-50"
              onClick={() => setCtxMenu(null)}
              onContextMenu={(e) => {
                e.preventDefault();
                setCtxMenu(null);
              }}
            />
            <div
              role="menu"
              style={{ left: ctxMenu.x, top: ctxMenu.y }}
              className="app-glass-strong app-ctx-menu fixed z-[60]"
            >
              <button
                type="button"
                role="menuitem"
                className="app-ctx-item cursor-pointer"
                onClick={() => {
                  window.open(ctxMenu.item.href, "_blank", "noopener,noreferrer");
                  setCtxMenu(null);
                }}
              >
                <ExternalLink strokeWidth={1.7} className="h-4 w-4 text-[var(--app-ink-2)]" />
                <span>Open in new tab</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="app-ctx-item cursor-pointer"
                onClick={() => {
                  togglePinNav(ctxMenu.item.href);
                  setCtxMenu(null);
                }}
              >
                {pinnedHrefs.includes(ctxMenu.item.href) ? (
                  <>
                    <PinOff strokeWidth={1.7} className="h-4 w-4 text-[var(--app-ink-2)]" />
                    <span>Unpin from top</span>
                  </>
                ) : (
                  <>
                    <Pin strokeWidth={1.7} className="h-4 w-4 text-[var(--app-ink-2)]" />
                    <span>Pin to top</span>
                  </>
                )}
              </button>
            </div>
          </>
        )}

        {/* MOBILE BOTTOM NAVIGATION (Preserved for 390px Responsive Gate) */}
        <nav
          aria-label="Mobile workspace navigation"
          className="app-mobile-nav fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 px-1.5 py-1.5 md:hidden"
        >
          {[
            { href: "/dashboard", label: "Home", icon: House },
            { href: "/documents", label: "Docs", icon: FileText },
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
                  active
                    ? "bg-[var(--app-sage-100)] font-semibold text-[var(--app-forest)]"
                    : "text-[var(--app-ink-3)]"
                )}
              >
                <it.icon strokeWidth={1.7} className="h-[17px] w-[17px]" />
                <span>{it.label}</span>
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileNav(true)}
            className="flex flex-col items-center justify-center gap-0.5 rounded-[10px] py-1.5 text-[10px] font-medium text-[var(--app-ink-3)]"
          >
            <Menu strokeWidth={1.7} className="h-[17px] w-[17px]" />
            <span>More</span>
          </button>
        </nav>

        {/* GLOBAL NEW DOCUMENT MODAL */}
        <CreateResumeModal open={createOpen} onOpenChange={setCreateOpen} initialMode={createInitialMode} />

        {/* COMMAND PALETTE (Cmd/Ctrl + K) */}
        <CommandDialog open={cmd} onOpenChange={setCmd}>
          <CommandInput placeholder="Search pages, documents, actions..." />
          <CommandList>
            <CommandEmpty>No results.</CommandEmpty>
            <CommandGroup heading="Pages">
              {ALL_NAV_ITEMS.map((it) => (
                <CommandItem
                  key={it.href}
                  onSelect={() => {
                    router.push(it.href);
                    setCmd(false);
                  }}
                >
                  <it.icon
                    strokeWidth={1.7}
                    className="mr-2 h-4 w-4 text-[var(--app-forest)]"
                  />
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
                  <FileText
                    strokeWidth={1.7}
                    className="mr-2 h-4 w-4 text-[var(--app-forest)]"
                  />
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