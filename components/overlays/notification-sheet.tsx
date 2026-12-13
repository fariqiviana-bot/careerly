"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Briefcase,
  CalendarDays,
  Check,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type { Doc, Interview, TrackItem } from "@/lib/store";

type NotifCategory = "sage" | "jobs";
type NotifGroup = "Now" | "Today" | "Earlier this week";
type NotifSource = "Sage" | "Deadline" | "Job tracker" | "Checks";

export interface AppNotification {
  id: string;
  category: NotifCategory;
  source: NotifSource;
  subject: string;
  timeLabel: string;
  group: NotifGroup;
  tone: "heather" | "gold" | "mist" | "sage";
  message: string;
  primaryAction?: { label: string; href?: string; sagePrompt?: string };
  secondaryAction?: { label: string; dismiss?: boolean };
}

interface NotificationSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  docs: Doc[];
  tracker: TrackItem[];
  interviews: Interview[];
  onUnreadCountChange: (count: number) => void;
  onAskSage: (prompt?: string) => void;
}

const READ_STORAGE_KEY = "farnavi.notif.read.v1";
const DISMISS_STORAGE_KEY = "farnavi.notif.dismissed.v1";
const MUTE_STORAGE_KEY = "farnavi.notif.muted.v1";

function cleanTitle(t: string): string {
  return (t || "Resume").replace(/^Series\s+\d+\s*[—\-·]\s*/i, "");
}

export function NotificationSheet({
  open,
  onOpenChange,
  docs,
  tracker,
  interviews,
  onUnreadCountChange,
  onAskSage,
}: NotificationSheetProps) {
  const router = useRouter();
  const triggerRef = useRef<HTMLElement | null>(null);
  const swipeRef = useRef<{ id: string; x: number } | null>(null);

  const [tab, setTab] = useState<"all" | "jobs" | "sage">("all");
  const [readIds, setReadIds] = useState<string[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const [mutedSources, setMutedSources] = useState<NotifSource[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [expandedStacks, setExpandedStacks] = useState<Record<string, boolean>>({});
  const [swipeDx, setSwipeDx] = useState<{ id: string; dx: number } | null>(null);

  useEffect(() => {
    try {
      const r = localStorage.getItem(READ_STORAGE_KEY);
      if (r) setReadIds(JSON.parse(r));
      const d = localStorage.getItem(DISMISS_STORAGE_KEY);
      if (d) setDismissedIds(JSON.parse(d));
      const m = localStorage.getItem(MUTE_STORAGE_KEY);
      if (m) setMutedSources(JSON.parse(m));
    } catch {}
  }, []);

  useEffect(() => {
    if (open) {
      triggerRef.current = document.activeElement as HTMLElement | null;
      const onKey = (e: KeyboardEvent) => {
        if (e.key === "Escape") {
          e.preventDefault();
          onOpenChange(false);
        }
      };
      window.addEventListener("keydown", onKey);
      return () => window.removeEventListener("keydown", onKey);
    } else if (triggerRef.current && typeof triggerRef.current.focus === "function") {
      triggerRef.current.focus();
      triggerRef.current = null;
    }
  }, [open, onOpenChange]);

  // Derive real notifications from user's docs, tracker, and interviews
  const allNotifications = useMemo<AppNotification[]>(() => {
    const list: AppNotification[] = [];

    const primaryDoc = docs.find((d) => d.type === "resume") || docs[0];
    if (primaryDoc) {
      const score = Number.isFinite(Number(primaryDoc.score)) ? Number(primaryDoc.score) : 75;
      const passed = Math.round((Math.min(100, Math.max(0, score)) / 100) * 28);
      const issues = Math.max(0, 28 - passed);
      if (issues > 0) {
        list.push({
          id: `sage-check-${primaryDoc.id}`,
          category: "sage",
          source: "Sage",
          subject: cleanTitle(primaryDoc.title),
          timeLabel: "now",
          group: "Now",
          tone: "heather",
          message: `Check finished: ${passed} of 28 pass. ${issues} ${issues === 1 ? "line needs" : "lines need"} a number or a result.`,
          primaryAction: {
            label: `Fix ${issues} ${issues === 1 ? "issue" : "issues"}`,
            href: `/editor/${primaryDoc.id}?tab=review`,
          },
          secondaryAction: { label: "Later", dismiss: false },
        });
      } else {
        list.push({
          id: `checks-pass-${primaryDoc.id}`,
          category: "sage",
          source: "Checks",
          subject: cleanTitle(primaryDoc.title),
          timeLabel: "Earlier",
          group: "Earlier this week",
          tone: "sage",
          message: "All 28 checks pass.",
        });
      }
    }

    // Secondary passing doc
    const otherDoc = docs.find((d) => d.id !== primaryDoc?.id && d.type === "resume");
    if (otherDoc) {
      const s = Number.isFinite(Number(otherDoc.score)) ? Number(otherDoc.score) : 80;
      const passed = Math.round((Math.min(100, Math.max(0, s)) / 100) * 28);
      list.push({
        id: `checks-other-${otherDoc.id}`,
        category: "sage",
        source: "Checks",
        subject: cleanTitle(otherDoc.title),
        timeLabel: "Thu",
        group: "Earlier this week",
        tone: "sage",
        message:
          passed >= 28
            ? "All 28 checks pass."
            : `${passed} of 28 checks pass. Open in Studio to review.`,
      });
    }

    // Deadline for saved / ready-to-apply role
    const pending = tracker.find((t) => t.status === "auto" || t.status === "shortlist");
    if (pending) {
      list.push({
        id: `deadline-${pending.id}`,
        category: "jobs",
        source: "Deadline",
        subject: pending.company,
        timeLabel: "09:00",
        group: "Today",
        tone: "gold",
        message: `${pending.title} is in ${pending.status === "auto" ? "Ready to apply" : "Saved"}. Tailor your resume before applying.`,
        primaryAction: {
          label: "Tailor and apply",
          href: primaryDoc ? `/editor/${primaryDoc.id}?tab=tailor` : "/tracker",
        },
        secondaryAction: { label: "Dismiss", dismiss: true },
      });
    }

    // Job tracker updates (multiple items from Job tracker automatically stack!)
    const interviewing = tracker.filter((t) => t.status === "interviewing" || t.status === "offer");
    interviewing.forEach((t, idx) => {
      list.push({
        id: `tracker-iv-${t.id}`,
        category: "jobs",
        source: "Job tracker",
        subject: t.company,
        timeLabel: idx === 0 ? "11:40" : "10:15",
        group: "Today",
        tone: "mist",
        message: `${t.company} moved you to Interviewing for ${t.title}. Prepare with Sage?`,
        primaryAction: { label: "Prepare", href: "/interviews" },
        secondaryAction: { label: "Dismiss", dismiss: true },
      });
    });

    const applied = tracker.filter((t) => t.status === "applied");
    applied.slice(0, 2).forEach((t) => {
      list.push({
        id: `tracker-app-${t.id}`,
        category: "jobs",
        source: "Job tracker",
        subject: t.company,
        timeLabel: "09:30",
        group: "Today",
        tone: "mist",
        message: `Application sent to ${t.company} (${t.title}). Follow-up reminder scheduled.`,
        primaryAction: {
          label: "Draft follow-up",
          sagePrompt: `Draft a short follow-up email for my ${t.title} application at ${t.company}.`,
        },
      });
    });

    if (interviews.length > 0 && interviewing.length === 0) {
      const iv = interviews[0];
      list.push({
        id: `iv-prep-${iv.id}`,
        category: "jobs",
        source: "Job tracker",
        subject: iv.company,
        timeLabel: "11:40",
        group: "Today",
        tone: "mist",
        message: `Upcoming interview with ${iv.company} (${iv.title}). Prepare your answers with Sage.`,
        primaryAction: { label: "Prepare", href: "/interviews" },
      });
    }

    return list;
  }, [docs, tracker, interviews]);

  const activeNotifs = useMemo(() => {
    const dis = new Set(dismissedIds);
    const muted = new Set(mutedSources);
    return allNotifications.filter(
      (n) => !dis.has(n.id) && !muted.has(n.source)
    );
  }, [allNotifications, dismissedIds, mutedSources]);

  const unreadCount = useMemo(() => {
    const rd = new Set(readIds);
    return activeNotifs.filter((n) => !rd.has(n.id)).length;
  }, [activeNotifs, readIds]);

  useEffect(() => {
    onUnreadCountChange(unreadCount);
  }, [unreadCount, onUnreadCountChange]);

  const markRead = useCallback((id: string) => {
    setReadIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      try {
        localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const dismiss = useCallback((id: string) => {
    setDismissedIds((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id];
      try {
        localStorage.setItem(DISMISS_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const markAllRead = useCallback(() => {
    const allIds = activeNotifs.map((n) => n.id);
    setReadIds(allIds);
    try {
      localStorage.setItem(READ_STORAGE_KEY, JSON.stringify(allIds));
    } catch {}
  }, [activeNotifs]);

  const toggleMute = useCallback((source: NotifSource) => {
    setMutedSources((prev) => {
      const next = prev.includes(source)
        ? prev.filter((s) => s !== source)
        : [...prev, source];
      try {
        localStorage.setItem(MUTE_STORAGE_KEY, JSON.stringify(next));
      } catch {}
      return next;
    });
  }, []);

  const visibleNotifs = useMemo(() => {
    if (tab === "all") return activeNotifs;
    return activeNotifs.filter((n) => n.category === tab);
  }, [activeNotifs, tab]);

  if (!open) return null;

  const groupsOrder: NotifGroup[] = ["Now", "Today", "Earlier this week"];
  const readSet = new Set(readIds);

  const renderIcon = (source: NotifSource) => {
    if (source === "Sage") return <Sparkles className="h-3.5 w-3.5" strokeWidth={1.7} />;
    if (source === "Deadline") return <CalendarDays className="h-3.5 w-3.5" strokeWidth={1.7} />;
    if (source === "Job tracker") return <Briefcase className="h-3.5 w-3.5" strokeWidth={1.7} />;
    return <Check className="h-3.5 w-3.5" strokeWidth={2} />;
  };

  const renderCard = (n: AppNotification, stackedLabel?: string) => {
    const isRead = readSet.has(n.id);
    const dx = swipeDx?.id === n.id ? swipeDx.dx : 0;

    return (
      <div
        key={n.id}
        className="app-nc-card"
        data-read={isRead ? "true" : "false"}
        style={dx !== 0 ? { transform: `translateX(${dx}px)` } : undefined}
        onTouchStart={(e) => {
          const x = e.touches[0]?.clientX;
          if (x !== undefined) swipeRef.current = { id: n.id, x };
        }}
        onTouchMove={(e) => {
          const st = swipeRef.current;
          const x = e.touches[0]?.clientX;
          if (!st || st.id !== n.id || x === undefined) return;
          setSwipeDx({ id: n.id, dx: Math.max(-100, Math.min(100, x - st.x)) });
        }}
        onTouchEnd={() => {
          if (swipeDx?.id === n.id) {
            if (swipeDx.dx < -54) dismiss(n.id);
            else if (swipeDx.dx > 54) markRead(n.id);
          }
          swipeRef.current = null;
          setSwipeDx(null);
        }}
      >
        <div className="app-nc-r1">
          <span className="app-nc-tile" data-tone={n.tone} aria-hidden="true">
            {renderIcon(n.source)}
          </span>
          <b>{n.source}</b>
          <span>·</span>
          <span className="truncate">{stackedLabel || n.subject}</span>
          <em>{n.timeLabel}</em>
        </div>
        <p className="app-nc-msg">{n.message}</p>
        {(n.primaryAction || n.secondaryAction) && (
          <div className="app-nc-acts">
            {n.primaryAction && (
              <button
                type="button"
                className="app-nc-act app-focus"
                data-primary="true"
                onClick={() => {
                  markRead(n.id);
                  onOpenChange(false);
                  if (n.primaryAction?.sagePrompt) {
                    onAskSage(n.primaryAction.sagePrompt);
                  } else if (n.primaryAction?.href) {
                    router.push(n.primaryAction.href);
                  }
                }}
              >
                {n.primaryAction.label}
              </button>
            )}
            {n.secondaryAction && (
              <button
                type="button"
                className="app-nc-act app-focus"
                onClick={() => {
                  if (n.secondaryAction?.dismiss) dismiss(n.id);
                  else markRead(n.id);
                }}
              >
                {n.secondaryAction.label}
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className="app-ov-dim app-ov-dim-nc"
      role="dialog"
      aria-modal="true"
      aria-label="Notifications"
      onClick={() => onOpenChange(false)}
    >
      <div className="app-nc" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="app-nc-head">
          <h3 className="app-serif">Notifications</h3>
          <div className="app-nc-seg" role="tablist" aria-label="Filter notifications">
            {(["all", "jobs", "sage"] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                data-active={tab === t ? "true" : "false"}
                className="app-nc-seg-btn app-focus"
                onClick={() => setTab(t)}
              >
                {t === "all" ? "All" : t === "jobs" ? "Jobs" : "Sage"}
              </button>
            ))}
          </div>
        </div>

        {/* Inline Mute-per-type settings */}
        {settingsOpen ? (
          <div className="app-nc-settings">
            <div className="app-nc-settings-head">
              <span>Mute notification types</span>
              <button
                type="button"
                className="app-nc-foot-btn app-focus"
                onClick={() => setSettingsOpen(false)}
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.7} />
                <span>Done</span>
              </button>
            </div>
            {(["Sage", "Deadline", "Job tracker", "Checks"] as NotifSource[]).map(
              (src) => {
                const isMuted = mutedSources.includes(src);
                return (
                  <button
                    key={src}
                    type="button"
                    className="app-nc-mute-row app-focus"
                    onClick={() => toggleMute(src)}
                  >
                    <span>{src}</span>
                    <span className="app-nc-mute-state" data-muted={isMuted ? "true" : "false"}>
                      {isMuted ? (
                        <>
                          <VolumeX className="h-3.5 w-3.5" strokeWidth={1.7} />
                          Muted
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-3.5 w-3.5" strokeWidth={1.7} />
                          On
                        </>
                      )}
                    </span>
                  </button>
                );
              }
            )}
          </div>
        ) : visibleNotifs.length === 0 ? (
          <div className="app-nc-empty">
            <div>You&apos;re all caught up.</div>
            <span>Checks, deadlines and job tracker updates appear here.</span>
          </div>
        ) : (
          <div className="app-nc-scroll">
            {groupsOrder.map((grp) => {
              const items = visibleNotifs.filter((n) => n.group === grp);
              if (items.length === 0) return null;

              // Stack items that share the same source within a group
              const bySource: { source: NotifSource; items: AppNotification[] }[] = [];
              for (const item of items) {
                const existing = bySource.find((b) => b.source === item.source);
                if (existing) existing.items.push(item);
                else bySource.push({ source: item.source, items: [item] });
              }

              return (
                <div key={grp} className="app-nc-group">
                  <div className="app-nc-dl">{grp}</div>
                  {bySource.map((bucket) => {
                    const stackKey = `${grp}::${bucket.source}`;
                    const isStacked =
                      bucket.items.length > 1 && !expandedStacks[stackKey];
                    if (isStacked) {
                      const top = bucket.items[0];
                      const restCount = bucket.items.length - 1;
                      return (
                        <div key={stackKey}>
                          <div className="app-nc-stack">
                            {renderCard(top, `${bucket.items.length} updates`)}
                          </div>
                          <button
                            type="button"
                            className="app-nc-more app-focus"
                            onClick={() =>
                              setExpandedStacks((prev) => ({
                                ...prev,
                                [stackKey]: true,
                              }))
                            }
                          >
                            +{restCount} more from {bucket.source}
                          </button>
                        </div>
                      );
                    }
                    return bucket.items.map((item) => renderCard(item));
                  })}
                </div>
              );
            })}
          </div>
        )}

        {/* Footer */}
        <div className="app-nc-foot">
          <button
            type="button"
            className="app-nc-foot-btn app-focus"
            onClick={() => setSettingsOpen((v) => !v)}
          >
            Notification settings
          </button>
          <button
            type="button"
            className="app-nc-foot-btn app-focus"
            onClick={markAllRead}
          >
            Mark all read
          </button>
        </div>
      </div>
    </div>
  );
}