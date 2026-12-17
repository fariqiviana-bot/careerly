"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState, useLayoutEffect } from "react";
import Link from "next/link";
import { FarnaviLogo, FarnaviMonogram } from "@/components/farnavi-logo";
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
import { CreateResumeModal } from "@/components/studio/create-resume-modal";
import { CommandPalette } from "@/components/overlays/command-palette";
import { NotificationSheet } from "@/components/overlays/notification-sheet";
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
  GripVertical,
  Eye,
  EyeOff,
  RotateCcw,
  User,
  CreditCard,
  ChevronRight,
  Loader2,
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
  actionLabel?: string;
  actionHref?: string;
  steps?: {
    label: string;
    done?: boolean;
    active?: boolean;
    countLabel?: string;
  }[];
  canStop?: boolean;
  retryEvent?: string;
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

const SIDEBAR_ORDER_KEY = "farnavi.sidebar.order";
const SIDEBAR_HIDDEN_KEY = "farnavi.sidebar.hidden";
const MONTHLY_CHECKS_KEY = "farnavi.checks.usedThisMonth";
const FREE_MONTHLY_CHECK_LIMIT = 3;

function getNextMonthResetLabel(): string {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  return next.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getTwoLevelBreadcrumb(
  path: string,
  docs: { id: string; title?: string }[],
  fallbackTitle: string
): { parent?: { label: string; href: string }; current: string } {
  if (!path || path === "/" || path === "/dashboard") {
    return { current: "Home" };
  }
  if (path === "/ai/linkedin") {
    return { parent: { label: "Sage", href: "/ai" }, current: "LinkedIn Coach" };
  }
  const docMatch = path.match(new RegExp("^/(?:documents|editor)/([^/?#]+)"));
  if (docMatch) {
    const found = docs.find((d) => d.id === docMatch[1]);
    const clean = (found?.title || "Document").replace(/\s*\(Copy\)$/i, "").trim();
    return { parent: { label: "Documents", href: "/documents" }, current: clean };
  }
  const segs = path.split("/").filter(Boolean);
  if (segs.length >= 2) {
    const parentHref = `/${segs[0]}`;
    const parentNav = ALL_NAV_ITEMS.find((i) => i.href === parentHref);
    if (parentNav) {
      const subLabel =
        fallbackTitle !== "Farnavi" && fallbackTitle !== parentNav.label
          ? fallbackTitle
          : segs[1]
              .replace(/[-_]+/g, " ")
              .replace(/\b\w/g, (c) => c.toUpperCase());
      return {
        parent: { label: parentNav.label, href: parentNav.href },
        current: subLabel,
      };
    }
  }
  return { current: fallbackTitle };
}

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
        <Tooltip delayDuration={400}>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label="Expand sidebar"
              className="app-brand-mark app-focus group relative cursor-pointer transition-transform hover:scale-[1.04]"
            >
              <FarnaviMonogram
                alt=""
                className="h-[26px] w-auto transition-opacity duration-150 group-hover:opacity-0"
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
        className="app-focus inline-flex items-center rounded-[10px] py-0.5 transition-opacity hover:opacity-90"
      >
        <FarnaviLogo variant="full" className="h-[52px]" />
      </Link>

      {showCollapseBtn && onToggleCollapse && (
        <Tooltip delayDuration={400}>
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
  newCounts,
  countsLoading,
  activityHrefs,
  pinnedHrefs,
  navOrder,
  hiddenHrefs,
  editMode,
  onReorderNav,
  onToggleHideNav,
  onResetSidebar,
  onDoneEditSidebar,
  onNavigate,
  onContextMenuItem,
}: {
  collapsed?: boolean;
  counts: { docs: number; tracker: number };
  newCounts?: Partial<Record<string, number>>;
  countsLoading?: boolean;
  activityHrefs?: string[];
  pinnedHrefs: string[];
  navOrder: string[];
  hiddenHrefs: string[];
  editMode?: boolean;
  onReorderNav?: (fromHref: string, toHref: string) => void;
  onToggleHideNav?: (href: string) => void;
  onResetSidebar?: () => void;
  onDoneEditSidebar?: () => void;
  onNavigate?: () => void;
  onContextMenuItem?: (e: React.MouseEvent, item: NavItem) => void;
}) {
  const path = usePathname();
  const navRef = useRef<HTMLElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [activePill, setActivePill] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);
  const [dragHref, setDragHref] = useState<string | null>(null);
  const [dropHref, setDropHref] = useState<string | null>(null);

  const defaultItems = useMemo(() => NAV_GROUPS.flatMap((g) => g.items), []);

  const orderedItems = useMemo(() => {
    if (navOrder.length === 0) return defaultItems;
    const byHref = new Map(defaultItems.map((i) => [i.href, i]));
    const result: NavItem[] = [];
    for (const h of navOrder) {
      const found = byHref.get(h);
      if (found) {
        result.push(found);
        byHref.delete(h);
      }
    }
    for (const rem of byHref.values()) result.push(rem);
    return result;
  }, [defaultItems, navOrder]);

  const hasCustomOrder = navOrder.length > 0;

  // Measure active nav link for 220ms spring sliding active tile (Gallery 1)
  useLayoutEffect(() => {
    if (editMode) {
      setActivePill(null);
      return;
    }
    const container = innerRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(
      'a[data-nav-link="true"][data-active="true"]'
    );
    if (!activeEl) {
      setActivePill(null);
      return;
    }
    const cRect = container.getBoundingClientRect();
    const aRect = activeEl.getBoundingClientRect();
    setActivePill({
      top: aRect.top - cRect.top,
      left: aRect.left - cRect.left,
      width: aRect.width,
      height: aRect.height,
    });
  }, [path, collapsed, editMode, navOrder, hiddenHrefs, pinnedHrefs]);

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
        .filter((href) => !hiddenHrefs.includes(href))
        .map((href) => ALL_NAV_ITEMS.find((i) => i.href === href))
        .filter((x): x is NavItem => Boolean(x)),
    [pinnedHrefs, hiddenHrefs]
  );

  const startLongPress = (e: React.TouchEvent, item: NavItem) => {
    if (!onContextMenuItem) return;
    const t = e.touches[0];
    if (!t) return;
    const x = t.clientX;
    const y = t.clientY;
    if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
    longPressTimerRef.current = setTimeout(() => {
      onContextMenuItem(
        {
          preventDefault: () => {},
          clientX: x,
          clientY: y,
        } as unknown as React.MouseEvent,
        item
      );
    }, 500);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const renderLink = (it: NavItem) => {
    const active = path === it.href || (it.href === "/dashboard" && path === "/");
    const totalCount = it.countKey ? counts[it.countKey] : 0;
    const newCount = newCounts?.[it.href] ?? 0;
    const hasActivity = Boolean(activityHrefs?.includes(it.href)) && !active;
    const isPinned = pinnedHrefs.includes(it.href);

    if (collapsed) {
      const tipCount = newCount > 0 ? newCount : totalCount;
      return (
        <Tooltip key={it.href} delayDuration={400}>
          <TooltipTrigger asChild>
            <Link
              href={it.href}
              data-nav-link="true"
              data-active={active ? "true" : "false"}
              data-collapsed="true"
              aria-label={tipCount > 0 ? `${it.label} (${tipCount})` : it.label}
              onClick={onNavigate}
              onContextMenu={(e) => onContextMenuItem?.(e, it)}
              onTouchStart={(e) => startLongPress(e, it)}
              onTouchEnd={cancelLongPress}
              onTouchMove={cancelLongPress}
              className="app-nav-item app-focus"
            >
              <it.icon strokeWidth={1.7} className="h-[17px] w-[17px] shrink-0" />
              {(hasActivity || newCount > 0 || (totalCount > 0 && !active)) && (
                <span
                  className="app-nav-dot"
                  data-kind={newCount > 0 ? "forest" : "heather"}
                  aria-hidden="true"
                />
              )}
            </Link>
          </TooltipTrigger>
          <TooltipContent
            side="right"
            sideOffset={10}
            className="app-rail-tooltip flex items-center gap-2"
          >
            <span>{it.label}</span>
            {tipCount > 0 && <span className="app-tnum opacity-70">{tipCount}</span>}
            {!tipCount && it.kbd && <span className="app-mono opacity-70">{it.kbd}</span>}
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
        onTouchStart={(e) => startLongPress(e, it)}
        onTouchEnd={cancelLongPress}
        onTouchMove={cancelLongPress}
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
        <span className="ml-auto flex shrink-0 items-center gap-1.5">
          {hasActivity && <span className="app-nav-activity-dot" aria-hidden="true" />}
          {countsLoading && it.countKey ? (
            <span className="app-nav-count-shimmer" aria-hidden="true" />
          ) : newCount > 0 ? (
            <span className="app-nav-pill app-tnum">{newCount}</span>
          ) : totalCount > 0 ? (
            <span className="app-nav-count">{totalCount}</span>
          ) : it.kbd ? (
            <span className="app-nav-kbd">{it.kbd}</span>
          ) : null}
        </span>
      </Link>
    );
  };

  // Telegram/Finder Edit Sidebar mode (reorder + hide, Home locked Always shown)
  if (editMode && !collapsed) {
    return (
      <nav
        ref={navRef}
        aria-label="Edit sidebar"
        className="app-nav-scroll scrollbar-thin flex flex-col"
      >
        <div className="mb-1.5 px-2 text-[11px] font-medium text-[var(--app-ink-3)]">
          Drag to reorder &middot; eye to hide
        </div>
        <div className="space-y-0.5">
          {orderedItems.map((it) => {
            const isHome = it.href === "/dashboard";
            const isHidden = !isHome && hiddenHrefs.includes(it.href);
            const isDragging = dragHref === it.href;
            const isDropTarget = dropHref === it.href && dragHref !== it.href;

            return (
              <React.Fragment key={it.href}>
                {isDropTarget && <div className="app-edit-slot" aria-hidden="true" />}
                <div
                  draggable={!isHome}
                  onDragStart={(e) => {
                    if (isHome) {
                      e.preventDefault();
                      return;
                    }
                    setDragHref(it.href);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => {
                    if (isHome) return;
                    e.preventDefault();
                    setDropHref(it.href);
                  }}
                  onDragLeave={() => {
                    if (dropHref === it.href) setDropHref(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragHref && !isHome && dragHref !== it.href) {
                      onReorderNav?.(dragHref, it.href);
                    }
                    setDragHref(null);
                    setDropHref(null);
                  }}
                  onDragEnd={() => {
                    setDragHref(null);
                    setDropHref(null);
                  }}
                  data-dragging={isDragging ? "true" : "false"}
                  data-hidden={isHidden ? "true" : "false"}
                  className="app-edit-row"
                >
                  <span
                    className={cn(
                      "grid h-6 w-5 shrink-0 place-items-center text-[var(--app-ink-3)]",
                      isHome ? "opacity-30" : "cursor-grab"
                    )}
                    aria-hidden="true"
                  >
                    <GripVertical strokeWidth={1.7} className="h-3.5 w-3.5" />
                  </span>
                  <it.icon strokeWidth={1.7} className="h-4 w-4 shrink-0 text-[var(--app-ink-2)]" />
                  <span className="truncate text-[13px] font-medium text-[var(--app-ink)]">
                    {it.label}
                  </span>
                  {isHome ? (
                    <span className="ml-auto text-[10.5px] text-[var(--app-ink-3)]">
                      Always shown
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onToggleHideNav?.(it.href)}
                      aria-label={isHidden ? `Show ${it.label}` : `Hide ${it.label}`}
                      className="app-focus ml-auto inline-flex h-7 items-center gap-1 rounded-[7px] px-1.5 text-[11px] text-[var(--app-ink-3)] hover:bg-[var(--app-fill-2)] hover:text-[var(--app-ink)] cursor-pointer"
                    >
                      {isHidden && <span>Hidden</span>}
                      {isHidden ? (
                        <EyeOff strokeWidth={1.7} className="h-3.5 w-3.5" />
                      ) : (
                        <Eye strokeWidth={1.7} className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </React.Fragment>
            );
          })}
        </div>

        <div className="mt-3 flex items-center gap-2 px-1 pt-2 border-t border-[var(--app-hair)]">
          <Button
            type="button"
            variant="app-secondary"
            size="sm"
            onClick={onResetSidebar}
            className="h-8 flex-1 justify-center gap-1.5 text-[12px]"
          >
            <RotateCcw strokeWidth={1.7} className="h-3.5 w-3.5" />
            <span>Reset</span>
          </Button>
          <Button
            type="button"
            variant="app-primary"
            size="sm"
            onClick={onDoneEditSidebar}
            className="h-8 flex-1 justify-center text-[12px]"
          >
            Done
          </Button>
        </div>
      </nav>
    );
  }

  const visibleGroups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((it) => it.href === "/dashboard" || !hiddenHrefs.includes(it.href)),
  })).filter((g) => g.items.length > 0);

  const visibleOrdered = orderedItems.filter(
    (it) => it.href === "/dashboard" || !hiddenHrefs.includes(it.href)
  );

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
      <div
        ref={innerRef}
        data-has-sliding-pill={activePill ? "true" : "false"}
        className={cn("relative", collapsed && "flex w-full flex-col items-center gap-1")}
      >
        {activePill && (
          <div
            className="app-nav-active-pill"
            aria-hidden="true"
            style={{
              transform: `translate3d(${activePill.left}px, ${activePill.top}px, 0)`,
              width: `${activePill.width}px`,
              height: `${activePill.height}px`,
            }}
          />
        )}

        {pinnedItems.length > 0 && !collapsed && (
          <div className="mb-2">
            <div className="app-nav-group-label">Pinned</div>
            <div className="space-y-0.5">{pinnedItems.map((it) => renderLink(it))}</div>
          </div>
        )}

        {collapsed ? (
          <div className="flex w-full flex-col items-center gap-1">
            {hasCustomOrder ? (
              visibleOrdered.map((it) => renderLink(it))
            ) : (
              visibleGroups.map((g, gIdx) => (
                <React.Fragment key={g.group}>
                  {gIdx > 0 && (
                    <div
                      className="my-1 h-px w-5 shrink-0 bg-[var(--app-hair)]"
                      aria-hidden="true"
                    />
                  )}
                  {g.items.map((it) => renderLink(it))}
                </React.Fragment>
              ))
            )}
          </div>
        ) : hasCustomOrder ? (
          <div className="space-y-0.5">{visibleOrdered.map((it) => renderLink(it))}</div>
        ) : (
          <div className="space-y-2">
            {visibleGroups.map((g, gIdx) => (
              <div key={g.group}>
                <div className={cn("app-nav-group-label", gIdx === 0 && "pt-0")}>
                  {g.group}
                </div>
                <div className="space-y-0.5">{g.items.map((it) => renderLink(it))}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </nav>
  );
}

function SidebarFooter({
  collapsed,
  monthlyChecksUsed = 0,
  onNavigate,
}: {
  collapsed?: boolean;
  monthlyChecksUsed?: number;
  onNavigate?: () => void;
}) {
  const path = usePathname();
  const router = useRouter();
  const { user, authenticated, signOut } = useStore();
  const initials = useMemo(() => getInitials(user.name), [user.name]);
  const planLabel = useMemo(() => formatPlanLabel(user.plan), [user.plan]);
  const isFreePlan = (user.plan || "free").trim().toLowerCase() === "free";
  const nearCheckLimit = isFreePlan && monthlyChecksUsed >= FREE_MONTHLY_CHECK_LIMIT - 1;
  const resetDateLabel = useMemo(() => getNextMonthResetLabel(), []);
  const helpActive = path === "/help";

  const accountMenuContent = (
    <DropdownMenuContent
      align={collapsed ? "end" : "start"}
      side={collapsed ? "right" : "top"}
      sideOffset={collapsed ? 10 : 6}
      className="app-glass-strong w-60 rounded-[16px] border-0 p-1.5"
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
        className="cursor-pointer rounded-[8px] px-2.5 py-1.5 text-[13px]"
        onClick={() => {
          onNavigate?.();
          router.push("/settings");
        }}
      >
        <User strokeWidth={1.7} className="mr-2 h-4 w-4 text-[var(--app-ink-2)]" />
        <span>Profile</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        className="cursor-pointer rounded-[8px] px-2.5 py-1.5 text-[13px]"
        onClick={() => {
          onNavigate?.();
          router.push("/settings");
        }}
      >
        <Settings strokeWidth={1.7} className="mr-2 h-4 w-4 text-[var(--app-ink-2)]" />
        <span>Settings</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        className="cursor-pointer rounded-[8px] px-2.5 py-1.5 text-[13px]"
        onClick={() => {
          onNavigate?.();
          router.push("/pricing");
        }}
      >
        <CreditCard strokeWidth={1.7} className="mr-2 h-4 w-4 text-[var(--app-ink-2)]" />
        <span>Plan and billing</span>
        <span className="ml-auto rounded-[6px] bg-[var(--app-sage-100)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--app-forest)]">
          {user.plan || "Free"}
        </span>
      </DropdownMenuItem>
      <DropdownMenuSeparator className="bg-[var(--app-hair)]" />
      <DropdownMenuItem
        className="cursor-pointer rounded-[8px] px-2.5 py-1.5 text-[13px]"
        onClick={() => {
          onNavigate?.();
          router.push("/help");
        }}
      >
        <CircleHelp strokeWidth={1.7} className="mr-2 h-4 w-4 text-[var(--app-ink-2)]" />
        <span>Help and feedback</span>
      </DropdownMenuItem>
      <DropdownMenuItem
        className="cursor-pointer rounded-[8px] px-2.5 py-1.5 text-[13px] text-[var(--app-stop-ink)] focus:text-[var(--app-stop-ink)]"
        onClick={() => (authenticated ? signOut() : router.push("/login"))}
      >
        <LogOut strokeWidth={1.7} className="mr-2 h-4 w-4" />
        <span>Sign out</span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  );

  if (collapsed) {
    return (
      <div className="mt-auto flex shrink-0 flex-col items-center gap-1.5 pt-2">
        <Tooltip delayDuration={400}>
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

      {/* Plan card: default Go Pro OR near-limit with denominator + progress bar + reset date (Gallery 1) */}
      {nearCheckLimit ? (
        <div className="app-pro-card">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--app-ink)]">
            <Crown strokeWidth={1.7} className="h-[15px] w-[15px] text-[var(--app-design)]" />
            <span>Free plan</span>
          </div>
          <p className="app-tnum mt-1 text-[12px] leading-snug text-[var(--app-ink-2)]">
            {Math.min(monthlyChecksUsed, FREE_MONTHLY_CHECK_LIMIT)} of {FREE_MONTHLY_CHECK_LIMIT} checks used this month
          </p>
          <div className="app-plan-bar" aria-hidden="true">
            <i
              style={{
                width: `${Math.min(100, Math.round((monthlyChecksUsed / FREE_MONTHLY_CHECK_LIMIT) * 100))}%`,
              }}
            />
          </div>
          <p className="mt-1 mb-2.5 text-[11px] text-[var(--app-ink-3)]">
            Resets {resetDateLabel}
          </p>
          <Button asChild variant="app-secondary" size="sm" className="h-[30px] w-full justify-center text-[12px]">
            <Link href="/pricing" onClick={onNavigate}>
              See plans &middot; unlimited checks
            </Link>
          </Button>
        </div>
      ) : (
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
      )}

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
  const { docs, tracker, jobs, interviews, user } = useStore();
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
  const [liveJobs, setLiveJobs] = useState<LiveJobState[]>([]);
  const [liveSheetOpen, setLiveSheetOpen] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number; item: NavItem } | null>(null);
  const [editSidebar, setEditSidebar] = useState(false);
  const [navOrder, setNavOrder] = useState<string[]>([]);
  const [hiddenHrefs, setHiddenHrefs] = useState<string[]>([]);
  const [newNavCounts, setNewNavCounts] = useState<Partial<Record<string, number>>>({});
  const [activityHrefs, setActivityHrefs] = useState<string[]>([]);
  const [mounted, setMounted] = useState(false);
  const [creatingDoc, setCreatingDoc] = useState(false);
  const [monthlyChecksUsed, setMonthlyChecksUsed] = useState(0);
  const userKey = user.email || "guest";

  // Restore sidebar collapsed + pinned + custom order/hidden per account
  useEffect(() => {
    setMounted(true);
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
      const rawOrder = window.localStorage.getItem(`${SIDEBAR_ORDER_KEY}.${userKey}`);
      if (rawOrder) {
        const parsed = JSON.parse(rawOrder);
        if (Array.isArray(parsed)) {
          setNavOrder(parsed.filter((x): x is string => typeof x === "string"));
        }
      }
      const rawHidden = window.localStorage.getItem(`${SIDEBAR_HIDDEN_KEY}.${userKey}`);
      if (rawHidden) {
        const parsed = JSON.parse(rawHidden);
        if (Array.isArray(parsed)) {
          setHiddenHrefs(
            parsed.filter((x): x is string => typeof x === "string" && x !== "/dashboard")
          );
        }
      }
      const rawChecks = window.localStorage.getItem(MONTHLY_CHECKS_KEY);
      if (rawChecks) {
        const n = Number(rawChecks);
        if (Number.isFinite(n) && n >= 0) setMonthlyChecksUsed(Math.floor(n));
      }
    } catch {
      // Ignore storage errors
    }
  }, [userKey]);

  // Clear unread forest pill / heather activity dot when user opens that page (Telegram rule)
  useEffect(() => {
    setNewNavCounts((prev) => {
      if (!prev[path]) return prev;
      const next = { ...prev };
      delete next[path];
      return next;
    });
    setActivityHrefs((prev) => (prev.includes(path) ? prev.filter((h) => h !== path) : prev));
  }, [path]);

  const reorderNav = useCallback(
    (fromHref: string, toHref: string) => {
      const base =
        navOrder.length > 0 ? [...navOrder] : NAV_GROUPS.flatMap((g) => g.items.map((i) => i.href));
      const fromIdx = base.indexOf(fromHref);
      const toIdx = base.indexOf(toHref);
      if (fromIdx < 0 || toIdx < 0 || fromIdx === toIdx) return;
      const [moved] = base.splice(fromIdx, 1);
      base.splice(toIdx, 0, moved);
      setNavOrder(base);
      try {
        window.localStorage.setItem(`${SIDEBAR_ORDER_KEY}.${userKey}`, JSON.stringify(base));
      } catch {
        // Ignore storage errors
      }
    },
    [navOrder, userKey]
  );

  const toggleHideNav = useCallback(
    (href: string) => {
      if (href === "/dashboard") return;
      setHiddenHrefs((prev) => {
        const next = prev.includes(href) ? prev.filter((h) => h !== href) : [...prev, href];
        try {
          window.localStorage.setItem(`${SIDEBAR_HIDDEN_KEY}.${userKey}`, JSON.stringify(next));
        } catch {
          // Ignore storage errors
        }
        return next;
      });
    },
    [userKey]
  );

  const resetSidebarCustomization = useCallback(() => {
    setNavOrder([]);
    setHiddenHrefs([]);
    try {
      window.localStorage.removeItem(`${SIDEBAR_ORDER_KEY}.${userKey}`);
      window.localStorage.removeItem(`${SIDEBAR_HIDDEN_KEY}.${userKey}`);
    } catch {
      // Ignore storage errors
    }
  }, [userKey]);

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

  // Network status in Live pill (Gallery 9 / Telegram: Waiting for network -> Connecting -> Updating)
  useEffect(() => {
    const setNetPill = (job: LiveJobState | null) => {
      setLiveJobs((prev) => {
        const rest = prev.filter((j) => j.id !== "farnavi-net-status");
        return job ? [job, ...rest] : rest;
      });
    };

    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let clearTimer: ReturnType<typeof setTimeout> | null = null;

    const handleOffline = () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (clearTimer) clearTimeout(clearTimer);
      setNetPill({
        id: "farnavi-net-status",
        status: "need",
        title: "Waiting for network?",
        progressLabel: "Edits saved on this device",
      });
      setLiveAnnouncement("Offline. Waiting for network.");
    };

    const handleOnline = () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (clearTimer) clearTimeout(clearTimer);
      setNetPill({
        id: "farnavi-net-status",
        status: "running",
        title: "Connecting?",
        percent: 45,
      });
      reconnectTimer = setTimeout(() => {
        setNetPill({
          id: "farnavi-net-status",
          status: "running",
          title: "Updating?",
          percent: 82,
        });
        clearTimer = setTimeout(() => {
          setNetPill(null);
          setLiveAnnouncement("Back online and synced.");
        }, 900);
      }, 650);
    };

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      handleOffline();
    }
    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (clearTimer) clearTimeout(clearTimer);
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, []);

  // Background live pill (single or multi-task), creating state, nav activity, & notification listeners
  useEffect(() => {
    const doneTimers = new Map<string, ReturnType<typeof setTimeout>>();

    const scheduleDoneCleanup = (job: LiveJobState) => {
      const prev = doneTimers.get(job.id);
      if (prev) clearTimeout(prev);
      if (job.status === "done") {
        doneTimers.set(
          job.id,
          setTimeout(() => {
            setLiveJobs((list) => list.filter((j) => j.id !== job.id));
            doneTimers.delete(job.id);
          }, 4000)
        );
      }
    };

    const announceIfTerminal = (job: LiveJobState) => {
      if (job.status === "done" || job.status === "need" || job.status === "error") {
        setLiveAnnouncement(
          `${job.title}${job.progressLabel ? `, ${job.progressLabel}` : ""}`
        );
      }
    };

    const onLiveJob = (e: Event) => {
      const detail = (e as CustomEvent<LiveJobState | LiveJobState[] | null>).detail;
      if (detail === null) {
        doneTimers.forEach((t) => clearTimeout(t));
        doneTimers.clear();
        setLiveJobs([]);
        setLiveSheetOpen(false);
        return;
      }
      if (Array.isArray(detail)) {
        setLiveJobs(detail);
        detail.forEach((j) => {
          scheduleDoneCleanup(j);
          announceIfTerminal(j);
        });
        return;
      }
      setLiveJobs((prev) => {
        const rest = prev.filter((j) => j.id !== detail.id);
        return [detail, ...rest];
      });
      scheduleDoneCleanup(detail);
      announceIfTerminal(detail);
    };

    const onNotifCount = (e: Event) => {
      const count = Number((e as CustomEvent<number>).detail);
      if (Number.isFinite(count) && count >= 0) {
        setUnreadCount(Math.floor(count));
      }
    };

    const onCreatingDoc = (e: Event) => {
      setCreatingDoc(Boolean((e as CustomEvent<boolean>).detail));
    };

    const onNavActivity = (e: Event) => {
      const detail = (e as CustomEvent<{ href: string; newCount?: number; dot?: boolean }>).detail;
      if (!detail?.href) return;
      if (typeof detail.newCount === "number") {
        setNewNavCounts((prev) => ({ ...prev, [detail.href]: Math.max(0, Math.floor(detail.newCount!)) }));
      }
      if (detail.dot) {
        setActivityHrefs((prev) => (prev.includes(detail.href) ? prev : [...prev, detail.href]));
      }
    };

    window.addEventListener("farnavi:live-job", onLiveJob);
    window.addEventListener("farnavi:notifications-unread", onNotifCount);
    window.addEventListener("farnavi:creating-doc", onCreatingDoc);
    window.addEventListener("farnavi:nav-activity", onNavActivity);
    return () => {
      window.removeEventListener("farnavi:live-job", onLiveJob);
      window.removeEventListener("farnavi:notifications-unread", onNotifCount);
      window.removeEventListener("farnavi:creating-doc", onCreatingDoc);
      window.removeEventListener("farnavi:nav-activity", onNavActivity);
      doneTimers.forEach((t) => clearTimeout(t));
    };
  }, []);

  const title = TITLES[path] ?? (isEditorRoute ? "Resume Studio" : "Farnavi");
  const breadcrumb = useMemo(
    () => getTwoLevelBreadcrumb(path, docs, title),
    [path, docs, title]
  );
  const liveJob = liveJobs[0] ?? null;
  const extraLiveCount = Math.max(0, liveJobs.length - 1);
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

  // Studio Editor route: full-bleed frame v20 host + Dynamic Island Live Pill overlay
  if (isEditorRoute) {
    return (
      <TooltipProvider delayDuration={200}>
        <div className="ed-route-host min-h-screen overflow-x-clip">
          <span className="sr-only" aria-live="polite" aria-atomic="true">
            {liveAnnouncement}
          </span>
          {liveJob && (
            <div className="fixed left-1/2 top-3 z-[65] -translate-x-1/2">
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
                {extraLiveCount > 0 && (
                  <span className="app-live-extra app-tnum">+{extraLiveCount}</span>
                )}
              </button>
            </div>
          )}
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
            newCounts={newNavCounts}
            countsLoading={!mounted}
            activityHrefs={activityHrefs}
            pinnedHrefs={pinnedHrefs}
            navOrder={navOrder}
            hiddenHrefs={hiddenHrefs}
            editMode={editSidebar}
            onReorderNav={reorderNav}
            onToggleHideNav={toggleHideNav}
            onResetSidebar={resetSidebarCustomization}
            onDoneEditSidebar={() => setEditSidebar(false)}
            onContextMenuItem={(e, item) => {
              e.preventDefault();
              setCtxMenu({ x: e.clientX, y: e.clientY, item });
            }}
          />

          <SidebarFooter collapsed={collapsed} monthlyChecksUsed={monthlyChecksUsed} />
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
                  newCounts={newNavCounts}
                  countsLoading={!mounted}
                  activityHrefs={activityHrefs}
                  pinnedHrefs={pinnedHrefs}
                  navOrder={navOrder}
                  hiddenHrefs={hiddenHrefs}
                  onNavigate={() => setMobileNav(false)}
                />
                <SidebarFooter
                  monthlyChecksUsed={monthlyChecksUsed}
                  onNavigate={() => setMobileNav(false)}
                />
              </SheetContent>
            </Sheet>

            {/* Left: Breadcrumb (max 2 levels: parent in ink-3, current in ink) */}
            <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-[13px]">
              {breadcrumb.parent ? (
                <>
                  <Link
                    href={breadcrumb.parent.href}
                    className="app-focus shrink-0 rounded-[6px] text-[var(--app-ink-3)] transition-colors hover:text-[var(--app-ink)]"
                  >
                    {breadcrumb.parent.label}
                  </Link>
                  <ChevronRight
                    strokeWidth={1.7}
                    className="h-3.5 w-3.5 shrink-0 text-[var(--app-ink-3)]"
                    aria-hidden="true"
                  />
                  <span className="truncate font-medium text-[var(--app-ink)]">
                    {breadcrumb.current}
                  </span>
                </>
              ) : (
                <span className="truncate font-medium text-[var(--app-ink)]">
                  {breadcrumb.current}
                </span>
              )}
            </nav>

            {/* Screen-reader polite announcement (Done, Needs you, Stopped only) */}
            <span className="sr-only" aria-live="polite" aria-atomic="true">
              {liveAnnouncement}
            </span>

            {/* Center: Light Glass Live Pill (hidden when nothing is running; +N for concurrent tasks) */}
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
                  {extraLiveCount > 0 && (
                    <span className="app-live-extra app-tnum">+{extraLiveCount}</span>
                  )}
                  <span
                    className={
                      liveJob.status === "need"
                        ? "app-live-view-chip app-live-view-forest"
                        : "app-live-view-chip"
                    }
                  >
                    {liveJob.actionLabel ||
                      (liveJob.status === "done"
                        ? "Open"
                        : liveJob.status === "need"
                          ? "Answer"
                          : liveJob.status === "error"
                            ? "Retry"
                            : "View")}
                  </span>
                </button>

                {liveSheetOpen && (
                  <div className="app-live-sheet app-glass-strong absolute left-1/2 top-[42px] z-50 w-[390px] -translate-x-1/2 rounded-[22px] p-4 text-[12.5px]">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[var(--app-hair)]">
                      <div className="flex min-w-0 items-center gap-2">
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
                        <span className="truncate font-semibold text-[var(--app-ink)]">
                          {liveJob.title}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        {liveJob.progressLabel && (
                          <span className="app-tnum text-[12px] text-[var(--app-ink-3)]">
                            {liveJob.progressLabel}
                          </span>
                        )}
                        <button
                          type="button"
                          onClick={() => setLiveSheetOpen(false)}
                          aria-label="Close live status"
                          className="app-focus grid h-6 w-6 cursor-pointer place-items-center rounded-full text-[var(--app-ink-3)] hover:bg-[var(--app-fill-2)]"
                        >
                          <X strokeWidth={1.7} className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {liveJob.steps && liveJob.steps.length > 0 && (
                      <div className="space-y-2 py-3">
                        {liveJob.steps.map((st, idx) => (
                          <div
                            key={idx}
                            className="flex items-center gap-2.5 text-[var(--app-ink-2)]"
                          >
                            <span
                              className={cn(
                                "grid h-4 w-4 shrink-0 place-items-center rounded-full",
                                st.done
                                  ? "bg-[var(--app-ok-ink)] text-[var(--app-paper)]"
                                  : st.active
                                    ? "border-2 border-[var(--app-forest)] bg-transparent"
                                    : "border border-[var(--app-hair-2)] bg-transparent"
                              )}
                            >
                              {st.done && <Check strokeWidth={2.4} className="h-2.5 w-2.5" />}
                            </span>
                            <span className="truncate">{st.label}</span>
                            {st.countLabel && (
                              <span className="app-tnum ml-auto text-[11.5px] text-[var(--app-ink-3)]">
                                {st.countLabel}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Extra concurrent tasks list (Gallery 2: +1 expanded view lists both) */}
                    {liveJobs.length > 1 && (
                      <div className="mt-2 space-y-1.5 border-t border-[var(--app-hair)] pt-2.5">
                        <div className="text-[11px] font-medium text-[var(--app-ink-3)]">
                          Also running
                        </div>
                        {liveJobs.slice(1).map((other) => (
                          <div
                            key={other.id}
                            className="flex items-center justify-between gap-2 rounded-[10px] bg-[var(--app-fill-1)] px-2.5 py-1.5"
                          >
                            <span className="truncate font-medium text-[var(--app-ink)]">
                              {other.title}
                            </span>
                            {other.progressLabel && (
                              <span className="app-tnum shrink-0 text-[11.5px] text-[var(--app-ink-3)]">
                                {other.progressLabel}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-[var(--app-hair)]">
                      {liveJob.status === "error" ? (
                        <Button
                          type="button"
                          variant="app-secondary"
                          size="sm"
                          onClick={() => {
                            if (liveJob.retryEvent) {
                              window.dispatchEvent(new CustomEvent(liveJob.retryEvent));
                            }
                            setLiveSheetOpen(false);
                          }}
                        >
                          Retry
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          variant="app-secondary"
                          size="sm"
                          onClick={() => {
                            window.dispatchEvent(
                              new CustomEvent("farnavi:live-job-stop", { detail: liveJob.id })
                            );
                            setLiveJobs((list) => list.filter((j) => j.id !== liveJob.id));
                            setLiveSheetOpen(false);
                          }}
                        >
                          Stop
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="app-primary"
                        size="sm"
                        onClick={() => {
                          setLiveSheetOpen(false);
                          if (liveJob.actionHref) router.push(liveJob.actionHref);
                        }}
                      >
                        {liveJob.status === "need"
                          ? "Answer"
                          : liveJob.actionLabel && liveJob.actionLabel !== "View"
                            ? liveJob.actionLabel
                            : "Open resume"}
                      </Button>
                    </div>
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

              <Link
                href="/pricing"
                data-testid="app-header-pricing-link"
                className={`app-focus hidden sm:inline-flex h-8 shrink-0 items-center rounded-full border px-3 text-[12.5px] font-medium transition-colors ${
                  (path ?? "") === "/pricing"
                    ? "border-[var(--app-forest)]/30 bg-[var(--app-sage-100)] text-[var(--app-forest)]"
                    : "border-[var(--app-line)] bg-[var(--app-surface)] text-[var(--app-ink-2)] hover:border-[var(--app-forest)]/30 hover:text-[var(--app-ink)]"
                }`}
              >
                Pricing
              </Link>

              <Tooltip delayDuration={400}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    data-open={notifOpen ? "true" : "false"}
                    aria-expanded={notifOpen}
                    aria-label={
                      unreadCount > 0
                        ? `Notifications (${unreadCount} unread)`
                        : "Notifications"
                    }
                    onClick={() => setNotifOpen((prev) => !prev)}
                    className="app-icon-btn app-focus relative grid place-items-center cursor-pointer"
                  >
                    <Bell strokeWidth={1.7} className="h-4 w-4" />
                    {unreadCount > 0 && (
                      <span className="app-bell-count" aria-hidden="true">
                        {unreadCount > 9 ? "9+" : unreadCount}
                      </span>
                    )}
                  </button>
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

              {!((path ?? "") === "/documents" || (path ?? "").startsWith("/documents/")) &&
                (atDocLimit ? (
                  <Tooltip delayDuration={400}>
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
                      disabled={creatingDoc}
                      onClick={() => {
                        if (creatingDoc) return;
                        setCreateInitialMode("hub");
                        setCreateOpen(true);
                      }}
                      className="app-split-main app-focus inline-flex cursor-pointer items-center gap-1.5 pl-3.5 pr-3 text-[13px] font-medium disabled:cursor-default disabled:opacity-80"
                    >
                      {creatingDoc ? (
                        <>
                          <Loader2 strokeWidth={1.8} className="h-[15px] w-[15px] animate-spin" />
                          <span className="hidden sm:inline">Creating...</span>
                          <span className="sm:hidden">Creating</span>
                        </>
                      ) : (
                        <>
                          <Plus strokeWidth={1.7} className="h-[15px] w-[15px]" />
                          <span className="hidden sm:inline">New document</span>
                          <span className="sm:hidden">New</span>
                        </>
                      )}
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
                          <span className="app-mono ml-auto text-[10.5px] text-[var(--app-ink-3)]">{"\u2318N"}</span>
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

        {/* SIDEBAR ITEM RIGHT-CLICK / LONG-PRESS GLASS MENU (Gallery 1) */}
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
              {ctxMenu.item.href === "/documents" && (
                <button
                  type="button"
                  role="menuitem"
                  className="app-ctx-item cursor-pointer"
                  onClick={() => {
                    setCtxMenu(null);
                    if (atDocLimit) {
                      router.push("/pricing");
                    } else {
                      setCreateInitialMode("hub");
                      setCreateOpen(true);
                    }
                  }}
                >
                  <Plus strokeWidth={1.7} className="h-4 w-4 text-[var(--app-forest)]" />
                  <span>New document</span>
                  <span className="app-mono ml-auto text-[10px] text-[var(--app-ink-3)]">{"\u2318N"}</span>
                </button>
              )}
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
              <div className="my-1 h-px bg-[var(--app-hair)]" role="separator" />
              {ctxMenu.item.href !== "/dashboard" && (
                <button
                  type="button"
                  role="menuitem"
                  className="app-ctx-item cursor-pointer"
                  onClick={() => {
                    toggleHideNav(ctxMenu.item.href);
                    setCtxMenu(null);
                  }}
                >
                  <EyeOff strokeWidth={1.7} className="h-4 w-4 text-[var(--app-ink-2)]" />
                  <span>Hide from sidebar</span>
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                className="app-ctx-item cursor-pointer"
                onClick={() => {
                  setCtxMenu(null);
                  setCollapsed(false);
                  setEditSidebar(true);
                }}
              >
                <GripVertical strokeWidth={1.7} className="h-4 w-4 text-[var(--app-ink-2)]" />
                <span>Edit sidebar...</span>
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

        {/* GALLERY 8 OVERLAYS: COMMAND PALETTE (Cmd/Ctrl + K) & NOTIFICATION SHEET (Alt + N) */}
        <CommandPalette
          open={cmd}
          onOpenChange={setCmd}
          navItems={ALL_NAV_ITEMS}
          hiddenHrefs={hiddenHrefs}
          docs={docs}
          tracker={tracker}
          jobs={jobs}
          atDocLimit={atDocLimit}
          onNewDocument={() => {
            setCreateInitialMode("hub");
            setCreateOpen(true);
          }}
          onAskSage={(prompt) => {
            const ev = new CustomEvent("farnavi:ask-sage", {
              cancelable: true,
              detail: prompt || null,
            });
            const notCancelled = window.dispatchEvent(ev);
            if (notCancelled) {
              router.push(prompt ? `/ai?q=${encodeURIComponent(prompt)}` : "/ai");
            }
          }}
        />

        <NotificationSheet
          open={notifOpen}
          onOpenChange={setNotifOpen}
          docs={docs}
          tracker={tracker}
          interviews={interviews}
          onUnreadCountChange={setUnreadCount}
          onAskSage={(prompt) => {
            const ev = new CustomEvent("farnavi:ask-sage", {
              cancelable: true,
              detail: prompt || null,
            });
            const notCancelled = window.dispatchEvent(ev);
            if (notCancelled) {
              router.push(prompt ? `/ai?q=${encodeURIComponent(prompt)}` : "/ai");
            }
          }}
        />
      </div>
    </TooltipProvider>
  );
}