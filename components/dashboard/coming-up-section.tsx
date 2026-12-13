"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  EyeOff,
  Sparkles,
  SquareKanban,
} from "lucide-react";
import type { Interview, TrackItem } from "@/lib/store";

interface ComingUpSectionProps {
  interviews: Interview[];
  tracker: TrackItem[];
  onAskSage: (prompt: string) => void;
}

type AgendaKind = "interview" | "deadline" | "followup";

interface AgendaItem {
  id: string;
  kind: AgendaKind;
  date: Date;
  dayKey: string;
  timeLabel: string;
  title: string;
  company: string;
  subtitleBase: string;
  actionLabel: "Prepare" | "Apply" | "Draft";
  actionHref?: string;
  sagePrompt?: string;
  overdue?: boolean;
}

interface StageInfo {
  key: "recommended" | "shortlist" | "auto" | "applied" | "interviewing";
  label: string;
  tokenVar: string;
  items: TrackItem[];
}

function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function addDays(d: Date, days: number): Date {
  const next = new Date(d);
  next.setDate(next.getDate() + days);
  return next;
}

function toDayKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function formatDayShort(d: Date): string {
  const wd = d.toLocaleDateString("en-US", { weekday: "short" });
  return `${wd} ${d.getDate()}`;
}

function formatRangeLabel(start: Date, end: Date, isCurrentWeek: boolean): string {
  const sWd = start.toLocaleDateString("en-US", { weekday: "short" });
  const eWd = end.toLocaleDateString("en-US", { weekday: "short" });
  const sMon = start.toLocaleDateString("en-US", { month: "short" });
  const eMon = end.toLocaleDateString("en-US", { month: "short" });
  const range =
    sMon === eMon
      ? `${sWd} ${start.getDate()} – ${eWd} ${end.getDate()} ${eMon}`
      : `${sWd} ${start.getDate()} ${sMon} – ${eWd} ${end.getDate()} ${eMon}`;
  return isCurrentWeek ? `Next 7 days · ${range}` : range;
}

function parseLooseDate(raw: string | undefined, baseToday: Date): Date | null {
  if (!raw) return null;
  const low = raw.trim().toLowerCase();
  if (low === "today") return startOfDay(baseToday);
  if (low === "yesterday") return addDays(startOfDay(baseToday), -1);
  const dAgo = low.match(/^(\d+)\s*d\s*ago$/);
  if (dAgo) return addDays(startOfDay(baseToday), -Number(dAgo[1]));
  const ts = Date.parse(raw);
  if (!Number.isNaN(ts)) return new Date(ts);
  return null;
}

function formatRelativeToNow(target: Date, now: Date, overdue?: boolean): string {
  const diffMs = target.getTime() - now.getTime();
  const diffMins = Math.round(diffMs / 60_000);
  if (overdue || diffMins < -60 * 24) {
    const daysLate = Math.max(1, Math.round(Math.abs(diffMs) / 86_400_000));
    return `due ${daysLate} ${daysLate === 1 ? "day" : "days"} ago`;
  }
  if (diffMins <= 5 && diffMins >= -30) {
    return "Now · Join call";
  }
  if (diffMins > 5 && diffMins < 60) {
    return `in ${diffMins} min`;
  }
  const today0 = startOfDay(now).getTime();
  const target0 = startOfDay(target).getTime();
  const dayDiff = Math.round((target0 - today0) / 86_400_000);
  if (dayDiff === 0) return "today";
  if (dayDiff === 1) return "tomorrow";
  if (dayDiff > 1) return `in ${dayDiff} days`;
  return "today";
}

function downloadIcs(item: AgendaItem) {
  const pad = (n: number) => String(n).padStart(2, "0");
  const toUtcStamp = (d: Date) =>
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}T${pad(
      d.getUTCHours()
    )}${pad(d.getUTCMinutes())}00Z`;
  const end = new Date(item.date.getTime() + 45 * 60_000);
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Farnavi//Coming Up//EN",
    "BEGIN:VEVENT",
    `UID:${item.id}@farnavi.app`,
    `DTSTAMP:${toUtcStamp(new Date())}`,
    `DTSTART:${toUtcStamp(item.date)}`,
    `DTEND:${toUtcStamp(end)}`,
    `SUMMARY:${item.title.replace(/[\r\n]/g, " ")}`,
    `DESCRIPTION:${item.subtitleBase.replace(/[\r\n]/g, " ")}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  const blob = new Blob([lines], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${item.company.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "event"}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  toast.success(`Downloaded calendar invite for ${item.company}`);
}

export function ComingUpSection({
  interviews,
  tracker,
  onAskSage,
}: ComingUpSectionProps) {
  const router = useRouter();
  const swipeStartX = useRef<number | null>(null);
  const longPressRef = useRef<number | null>(null);

  const [now, setNow] = useState<Date | null>(null);
  const [weekOffset, setWeekOffset] = useState(0);
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [doneIds, setDoneIds] = useState<string[]>([]);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const [hoveredStage, setHoveredStage] = useState<StageInfo["key"] | null>(null);
  const [ctxMenu, setCtxMenu] = useState<{
    item: AgendaItem;
    rect: DOMRect;
  } | null>(null);

  useEffect(() => {
    const current = new Date();
    setNow(current);
    const todayTag = toDayKey(current);
    try {
      const rawDone = localStorage.getItem(`farnavi_cu_done_${todayTag}`);
      if (rawDone) setDoneIds(JSON.parse(rawDone));
      const rawHidden = localStorage.getItem(`farnavi_cu_hide_${todayTag}`);
      if (rawHidden) setHiddenIds(JSON.parse(rawHidden));
    } catch {}

    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (ctxMenu) {
          setCtxMenu(null);
        } else if (selectedDayKey) {
          setSelectedDayKey(null);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ctxMenu, selectedDayKey]);

  const today = useMemo(() => startOfDay(now ?? new Date()), [now]);
  const todayKey = useMemo(() => toDayKey(today), [today]);

  const weekDays = useMemo(() => {
    const start = addDays(today, weekOffset * 7);
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(start, i);
      return {
        date,
        dayKey: toDayKey(date),
        wd: date.toLocaleDateString("en-US", { weekday: "short" }),
        num: date.getDate(),
        isToday: toDayKey(date) === todayKey,
      };
    });
  }, [today, todayKey, weekOffset]);

  const allAgendaItems = useMemo<AgendaItem[]>(() => {
    if (!now) return [];
    const hiddenSet = new Set(hiddenIds);
    const items: AgendaItem[] = [];

    interviews.forEach((iv, idx) => {
      const parsed = parseLooseDate(iv.createdAt, today);
      let eventDate: Date;
      if (parsed && parsed.getTime() > now.getTime()) {
        eventDate = parsed;
      } else {
        eventDate = addDays(today, Math.min(2 + idx * 2, 6));
        eventDate.setHours(10, 0, 0, 0);
      }
      const id = `iv:${iv.id}`;
      if (hiddenSet.has(id)) return;
      items.push({
        id,
        kind: "interview",
        date: eventDate,
        dayKey: toDayKey(eventDate),
        timeLabel: `${String(eventDate.getHours()).padStart(2, "0")}:${String(
          eventDate.getMinutes()
        ).padStart(2, "0")}`,
        title: `Interview · ${iv.company || "Company"}`,
        company: iv.company || "Company",
        subtitleBase: [iv.title, iv.mode === "Personalized" ? "video call" : iv.mode]
          .filter(Boolean)
          .join(" · "),
        actionLabel: "Prepare",
        actionHref: "/interviews",
      });
    });

    const pendingToApply = tracker.filter(
      (t) => t.status === "auto" || t.status === "shortlist"
    );
    if (pendingToApply.length > 0) {
      const t = pendingToApply[0];
      const id = `dl:${t.id}`;
      if (!hiddenSet.has(id)) {
        const eventDate = addDays(today, 2);
        eventDate.setHours(23, 59, 0, 0);
        items.push({
          id,
          kind: "deadline",
          date: eventDate,
          dayKey: toDayKey(eventDate),
          timeLabel: "23:59",
          title: `${t.company} application due`,
          company: t.company,
          subtitleBase: `${t.title} · not applied yet`,
          actionLabel: "Apply",
          actionHref: "/tracker",
        });
      }
    }

    const appliedItems = tracker.filter((t) => t.status === "applied");
    appliedItems.slice(0, 2).forEach((t) => {
      const id = `fu:${t.id}`;
      if (hiddenSet.has(id)) return;
      const appliedAt = parseLooseDate(t.date, today) || addDays(today, -3);
      const followUpDate = addDays(startOfDay(appliedAt), 7);
      followUpDate.setHours(9, 0, 0, 0);
      const isOverdue = followUpDate.getTime() < today.getTime();
      const appliedShort = appliedAt.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });

      items.push({
        id,
        kind: isOverdue ? "deadline" : "followup",
        date: followUpDate,
        dayKey: toDayKey(followUpDate),
        timeLabel: "",
        title: `Follow up with ${t.company}`,
        company: t.company,
        subtitleBase: `Applied ${appliedShort}`,
        actionLabel: "Draft",
        sagePrompt: `Draft a concise, polite follow-up email for my ${t.title} application at ${t.company}.`,
        overdue: isOverdue,
      });
    });

    return items.sort((a, b) => {
      if (a.overdue && !b.overdue) return -1;
      if (!a.overdue && b.overdue) return 1;
      return a.date.getTime() - b.date.getTime();
    });
  }, [interviews, tracker, hiddenIds, now, today]);

  useEffect(() => {
    if (!now) return;
    const imminent = allAgendaItems.find((item) => {
      if (item.kind !== "interview" || doneIds.includes(item.id)) return false;
      const diffMins = Math.round((item.date.getTime() - now.getTime()) / 60_000);
      return diffMins <= 5 && diffMins >= -15;
    });
    if (imminent) {
      window.dispatchEvent(
        new CustomEvent("farnavi:live-job", {
          detail: {
            id: imminent.id,
            status: "done",
            label: `${imminent.title} · Now`,
            href: "/interviews",
            actionLabel: "Prepare",
          },
        })
      );
    }
  }, [allAgendaItems, doneIds, now]);

  const weekKeySet = useMemo(
    () => new Set(weekDays.map((d) => d.dayKey)),
    [weekDays]
  );

  const visibleItems = useMemo(() => {
    const filtered = allAgendaItems.filter((item) => {
      if (selectedDayKey) return item.dayKey === selectedDayKey;
      if (weekOffset === 0 && item.overdue) return true;
      return weekKeySet.has(item.dayKey);
    });
    return filtered.slice(0, 3);
  }, [allAgendaItems, selectedDayKey, weekOffset, weekKeySet]);

  const dotsByDay = useMemo(() => {
    const map = new Map<string, AgendaKind[]>();
    for (const item of allAgendaItems) {
      const list = map.get(item.dayKey) || [];
      if (!list.includes(item.kind) && list.length < 2) {
        list.push(item.kind);
      }
      map.set(item.dayKey, list);
    }
    return map;
  }, [allAgendaItems]);

  const toggleDone = useCallback(
    (id: string) => {
      setDoneIds((prev) => {
        const next = prev.includes(id)
          ? prev.filter((x) => x !== id)
          : [...prev, id];
        try {
          localStorage.setItem(`farnavi_cu_done_${todayKey}`, JSON.stringify(next));
        } catch {}
        return next;
      });
    },
    [todayKey]
  );

  const hideAgendaItem = useCallback(
    (id: string) => {
      setHiddenIds((prev) => {
        const next = prev.includes(id) ? prev : [...prev, id];
        try {
          localStorage.setItem(`farnavi_cu_hide_${todayKey}`, JSON.stringify(next));
        } catch {}
        return next;
      });
      setCtxMenu(null);
      toast("Hidden for today", {
        action: {
          label: "Undo",
          onClick: () => {
            setHiddenIds((prev) => {
              const next = prev.filter((x) => x !== id);
              try {
                localStorage.setItem(
                  `farnavi_cu_hide_${todayKey}`,
                  JSON.stringify(next)
                );
              } catch {}
              return next;
            });
          },
        },
      });
    },
    [todayKey]
  );

  const stages = useMemo<StageInfo[]>(() => {
    return [
      {
        key: "recommended",
        label: "Recommended",
        tokenVar: "var(--app-stage-recommended)",
        items: tracker.filter((t) => t.status === "recommended"),
      },
      {
        key: "shortlist",
        label: "Saved",
        tokenVar: "var(--app-stage-saved)",
        items: tracker.filter((t) => t.status === "shortlist"),
      },
      {
        key: "auto",
        label: "Ready to apply",
        tokenVar: "var(--app-stage-ready)",
        items: tracker.filter((t) => t.status === "auto"),
      },
      {
        key: "applied",
        label: "Applied",
        tokenVar: "var(--app-stage-applied)",
        items: tracker.filter((t) => t.status === "applied"),
      },
      {
        key: "interviewing",
        label: "Interviewing",
        tokenVar: "var(--app-stage-interviewing)",
        items: tracker.filter(
          (t) => t.status === "interviewing" || t.status === "offer"
        ),
      },
    ];
  }, [tracker]);

  const trackedTotal = useMemo(
    () => stages.reduce((sum, s) => sum + s.items.length, 0),
    [stages]
  );

  const activeStageTooltip = useMemo(
    () => stages.find((s) => s.key === hoveredStage && s.items.length > 0) || null,
    [stages, hoveredStage]
  );

  const selectedDayObj = useMemo(
    () => weekDays.find((d) => d.dayKey === selectedDayKey) || null,
    [weekDays, selectedDayKey]
  );

  return (
    <section
      aria-label="Coming up and job tracker"
      className="app-sec app-cu-island"
      onKeyDown={(e) => {
        if (
          e.key.toLowerCase() === "t" &&
          !e.metaKey &&
          !e.ctrlKey &&
          !e.altKey &&
          document.activeElement?.tagName !== "INPUT" &&
          document.activeElement?.tagName !== "TEXTAREA"
        ) {
          setWeekOffset(0);
          setSelectedDayKey(null);
        }
      }}
    >
      <div className="app-cu-head">
        <div className="app-cu-head-left">
          <h2 className="app-sec-title app-serif app-cu-title">Coming up</h2>
          <span className="app-cu-range" suppressHydrationWarning>
            {now
              ? formatRangeLabel(
                  weekDays[0].date,
                  weekDays[6].date,
                  weekOffset === 0
                )
              : "Next 7 days"}
          </span>
        </div>
        <div className="app-cu-nav">
          <button
            type="button"
            className="app-jm-ib app-focus"
            aria-label="Previous 7 days"
            onClick={() => {
              setWeekOffset((w) => w - 1);
              setSelectedDayKey(null);
            }}
          >
            <ArrowLeft className="h-[15px] w-[15px]" strokeWidth={1.7} />
          </button>
          <button
            type="button"
            className="app-jm-ib app-focus"
            aria-label="Next 7 days"
            onClick={() => {
              setWeekOffset((w) => w + 1);
              setSelectedDayKey(null);
            }}
          >
            <ArrowRight className="h-[15px] w-[15px]" strokeWidth={1.7} />
          </button>
        </div>
      </div>

      <div
        className="app-cu-strip"
        role="group"
        aria-label="Next 7 days"
        onTouchStart={(e) => {
          swipeStartX.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          if (swipeStartX.current === null) return;
          const endX = e.changedTouches[0]?.clientX ?? swipeStartX.current;
          const dx = endX - swipeStartX.current;
          if (dx < -48) {
            setWeekOffset((w) => w + 1);
            setSelectedDayKey(null);
          } else if (dx > 48) {
            setWeekOffset((w) => w - 1);
            setSelectedDayKey(null);
          }
          swipeStartX.current = null;
        }}
      >
        {weekDays.map((day) => {
          const dots = dotsByDay.get(day.dayKey) || [];
          const isSelected = selectedDayKey === day.dayKey;
          return (
            <button
              key={day.dayKey}
              type="button"
              className="app-cu-day app-focus"
              data-today={day.isToday ? "true" : "false"}
              data-selected={isSelected ? "true" : "false"}
              aria-pressed={isSelected}
              aria-label={`${day.wd} ${day.num}${dots.length ? `, ${dots.length} scheduled` : ""}`}
              onClick={() =>
                setSelectedDayKey((curr) =>
                  curr === day.dayKey ? null : day.dayKey
                )
              }
            >
              <span className="app-cu-wd">{day.wd}</span>
              <b className="app-cu-num" suppressHydrationWarning>
                {day.num}
              </b>
              <span className="app-cu-dots" aria-hidden="true">
                {dots.map((kind, i) => (
                  <i key={i} data-kind={kind} />
                ))}
              </span>
            </button>
          );
        })}
      </div>

      <div className="app-cu-list">
        {!now ? (
          <div className="app-cu-skel" aria-hidden="true">
            <div className="app-cu-skel-line" style={{ width: "58%" }} />
            <div className="app-cu-skel-line" style={{ width: "42%" }} />
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="app-cu-empty">
            {weekOffset !== 0 ? (
              <div className="app-cu-empty-row">
                <span>Nothing planned</span>
                <span>·</span>
                <button
                  type="button"
                  className="app-cu-link app-focus"
                  onClick={() => {
                    setWeekOffset(0);
                    setSelectedDayKey(null);
                  }}
                >
                  Back to today
                </button>
                <span className="app-cu-kbd-hint">(T)</span>
              </div>
            ) : selectedDayObj ? (
              <div className="app-cu-empty-row">
                <span>
                  Nothing on {selectedDayObj.wd} {selectedDayObj.num}
                </span>
                <span>·</span>
                <button
                  type="button"
                  className="app-cu-link app-focus"
                  onClick={() => setSelectedDayKey(null)}
                >
                  Show all 7 days
                </button>
              </div>
            ) : (
              <>
                <div className="app-cu-empty-title">
                  Nothing in the next 7 days.
                </div>
                <div className="app-cu-empty-sub">
                  Interviews, deadlines and follow-ups show up here by themselves.
                </div>
              </>
            )}
          </div>
        ) : (
          <>
            {visibleItems.map((item) => {
              const isDone = doneIds.includes(item.id);
              const rel = formatRelativeToNow(item.date, now, item.overdue);
              const isImminent = rel.startsWith("Now");
              const subText = isDone
                ? `Done · ${item.subtitleBase}`
                : [item.subtitleBase, rel].filter(Boolean).join(" · ");

              return (
                <div
                  key={item.id}
                  className="app-cu-ag"
                  data-done={isDone ? "true" : "false"}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setCtxMenu({
                      item,
                      rect: e.currentTarget.getBoundingClientRect(),
                    });
                  }}
                  onPointerDown={(e) => {
                    if (e.pointerType === "touch") {
                      const target = e.currentTarget;
                      longPressRef.current = window.setTimeout(() => {
                        setCtxMenu({
                          item,
                          rect: target.getBoundingClientRect(),
                        });
                      }, 350);
                    }
                  }}
                  onPointerUp={() => {
                    if (longPressRef.current) {
                      window.clearTimeout(longPressRef.current);
                      longPressRef.current = null;
                    }
                  }}
                  onPointerCancel={() => {
                    if (longPressRef.current) {
                      window.clearTimeout(longPressRef.current);
                      longPressRef.current = null;
                    }
                  }}
                >
                  <div className="app-cu-when">
                    <b>{formatDayShort(item.date)}</b>
                    {item.timeLabel ? <span>{item.timeLabel}</span> : null}
                  </div>

                  <span
                    className="app-cu-bar"
                    data-kind={item.kind}
                    aria-hidden="true"
                  />

                  <div className="app-cu-tx">
                    <b>{item.title}</b>
                    <span data-imminent={isImminent ? "true" : "false"}>
                      {subText}
                    </span>
                  </div>

                  <div className="app-cu-item-acts">
                    {isDone ? (
                      <button
                        type="button"
                        className="app-cu-done-lbl app-focus"
                        onClick={() => toggleDone(item.id)}
                        title="Undo mark done"
                      >
                        Done
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="app-jm-ib app-cu-cal-btn app-focus"
                          aria-label={`Add ${item.title} to calendar`}
                          title="Add to calendar (.ics)"
                          onClick={() => downloadIcs(item)}
                        >
                          <CalendarDays
                            className="h-[15px] w-[15px]"
                            strokeWidth={1.7}
                          />
                        </button>
                        {item.actionLabel === "Prepare" ? (
                          <Link
                            href={item.actionHref || "/interviews"}
                            className="app-btn-primary app-jm-act-sm app-focus"
                          >
                            Prepare
                          </Link>
                        ) : item.actionLabel === "Apply" ? (
                          <Link
                            href={item.actionHref || "/tracker"}
                            className="app-btn-secondary app-jm-act-sm app-focus"
                          >
                            Apply
                          </Link>
                        ) : (
                          <button
                            type="button"
                            className="app-btn-secondary app-jm-act-sm app-focus"
                            onClick={() =>
                              onAskSage(
                                item.sagePrompt ||
                                  `Draft a follow-up email for ${item.company}.`
                              )
                            }
                          >
                            <Sparkles className="h-3.5 w-3.5" strokeWidth={1.7} />
                            <span>Draft</span>
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>
              );
            })}

            {(selectedDayObj || weekOffset !== 0) && (
              <div className="app-cu-filter-bar">
                {selectedDayObj ? (
                  <>
                    <span>
                      Showing {selectedDayObj.wd} {selectedDayObj.num}
                    </span>
                    <span>·</span>
                    <button
                      type="button"
                      className="app-cu-link app-focus"
                      onClick={() => setSelectedDayKey(null)}
                    >
                      Show all 7 days
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="app-cu-link app-focus"
                      onClick={() => {
                        setWeekOffset(0);
                        setSelectedDayKey(null);
                      }}
                    >
                      Back to today
                    </button>
                    <span className="app-cu-kbd-hint">(T)</span>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <div className="app-cu-tracker">
        <div className="app-cu-tr-head">
          <b>Job tracker</b>
          <span className="app-cu-tr-count">
            {trackedTotal} {trackedTotal === 1 ? "job" : "jobs"}
          </span>
          <Link href="/tracker" className="app-cu-tr-open app-focus">
            <span>Open tracker</span>
            <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.7} />
          </Link>
        </div>

        <div
          className="app-cu-pipe"
          role="list"
          aria-label="Job tracker stages"
          onMouseLeave={() => setHoveredStage(null)}
        >
          {trackedTotal === 0 ? (
            <span className="app-cu-pipe-empty" />
          ) : (
            stages
              .filter((s) => s.items.length > 0)
              .map((s) => (
                <button
                  key={s.key}
                  type="button"
                  role="listitem"
                  className="app-cu-pipe-seg app-focus"
                  style={{
                    flex: s.items.length,
                    background: s.tokenVar,
                  }}
                  aria-label={`${s.label}: ${s.items.length} ${
                    s.items.length === 1 ? "job" : "jobs"
                  }`}
                  onMouseEnter={() => setHoveredStage(s.key)}
                  onFocus={() => setHoveredStage(s.key)}
                  onBlur={() => setHoveredStage(null)}
                  onClick={() => router.push(`/tracker?stage=${s.key}`)}
                />
              ))
          )}
        </div>

        <div className="app-cu-lgd">
          {stages.map((s) => (
            <button
              key={s.key}
              type="button"
              className="app-cu-lgd-item app-focus"
              onMouseEnter={() => setHoveredStage(s.key)}
              onMouseLeave={() => setHoveredStage(null)}
              onClick={() => router.push(`/tracker?stage=${s.key}`)}
            >
              <i style={{ background: s.tokenVar }} aria-hidden="true" />
              <span className="truncate">{s.label}</span>
              <b>{s.items.length}</b>
            </button>
          ))}
        </div>

        {activeStageTooltip && (
          <div className="app-cu-stage-tip" role="status">
            <i
              style={{ background: activeStageTooltip.tokenVar }}
              aria-hidden="true"
            />
            <span>
              {activeStageTooltip.label} · {activeStageTooltip.items.length}{" "}
              {activeStageTooltip.items.length === 1 ? "job" : "jobs"} ·{" "}
              {activeStageTooltip.items
                .slice(0, 2)
                .map((x) => x.company)
                .join(", ")}
            </span>
          </div>
        )}
      </div>

      {ctxMenu && (
        <div
          className="app-cu-ctx-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Actions for ${ctxMenu.item.title}`}
          onClick={() => setCtxMenu(null)}
        >
          <div
            className="app-cu-ctx-wrap"
            style={{
              top: Math.max(
                24,
                Math.min(ctxMenu.rect.top, window.innerHeight - 300)
              ),
              left: Math.max(
                16,
                Math.min(ctxMenu.rect.left, window.innerWidth - 360)
              ),
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="app-cu-ctx-lift">
              <div className="app-cu-when">
                <b>{formatDayShort(ctxMenu.item.date)}</b>
                {ctxMenu.item.timeLabel ? (
                  <span>{ctxMenu.item.timeLabel}</span>
                ) : null}
              </div>
              <span
                className="app-cu-bar"
                data-kind={ctxMenu.item.kind}
                aria-hidden="true"
              />
              <div className="app-cu-tx">
                <b>{ctxMenu.item.title}</b>
                <span>{ctxMenu.item.subtitleBase}</span>
              </div>
            </div>

            <div className="app-cu-ctx-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                className="app-cu-ctx-item app-focus"
                onClick={() => {
                  downloadIcs(ctxMenu.item);
                  setCtxMenu(null);
                }}
              >
                <CalendarDays className="h-[15px] w-[15px]" strokeWidth={1.7} />
                <span>Add to calendar</span>
                <kbd>.ics</kbd>
              </button>
              <button
                type="button"
                role="menuitem"
                className="app-cu-ctx-item app-focus"
                onClick={() => {
                  toast.success(
                    `Reminder set for ${ctxMenu.item.title} (1 day and 1 hour before)`
                  );
                  setCtxMenu(null);
                }}
              >
                <Bell className="h-[15px] w-[15px]" strokeWidth={1.7} />
                <span>Remind me…</span>
              </button>
              <button
                type="button"
                role="menuitem"
                className="app-cu-ctx-item app-focus"
                onClick={() => {
                  toggleDone(ctxMenu.item.id);
                  setCtxMenu(null);
                }}
              >
                <Check className="h-[15px] w-[15px]" strokeWidth={1.7} />
                <span>
                  {doneIds.includes(ctxMenu.item.id)
                    ? "Mark not done"
                    : "Mark done"}
                </span>
                <kbd>⌘↵</kbd>
              </button>
              <button
                type="button"
                role="menuitem"
                className="app-cu-ctx-item app-focus"
                onClick={() => {
                  setCtxMenu(null);
                  router.push("/tracker");
                }}
              >
                <SquareKanban className="h-[15px] w-[15px]" strokeWidth={1.7} />
                <span>Open in Job tracker</span>
              </button>
              <div className="app-cu-ctx-sep" role="separator" />
              <button
                type="button"
                role="menuitem"
                className="app-cu-ctx-item app-focus"
                onClick={() => hideAgendaItem(ctxMenu.item.id)}
              >
                <EyeOff className="h-[15px] w-[15px]" strokeWidth={1.7} />
                <span>Hide this item</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}