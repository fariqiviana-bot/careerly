"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useStore, type TrackItem } from "@/lib/store";
import { STATUS, STATUS_ORDER, type TrackStatus } from "@/lib/catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  PageCanvas,
  PageHeader,
  ResponsiveModal,
  StatusBadge,
  Field,
  DangerConfirm,
} from "@/components/shared";
import { JobClipperDrawer, type ClippedJobPayload } from "@/components/studio/job-clipper-drawer";
import {
  Plus,
  MoreHorizontal,
  SquareKanban,
  Table as TableIcon,
  Download,
  Link2,
  BookmarkPlus,
  Target,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { CAPTURE_TAILOR_HANDOFF_KEY, cleanCapturedJobText, normalizeCapturedUrl } from "@/lib/jobs/capture-cleaner";

function formatTrackDate(raw?: string): string {
  if (!raw) return "Recently";
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? raw : d.toLocaleDateString();
}

/* Sage shades only for active stages + dusty rose #A34E62 for Rejected */
const STAGE_DOT_COLOR: Record<TrackStatus, string> = {
  recommended: "#17432F",
  shortlist: "#22704C",
  auto: "#3B8260",
  applied: "#6B9B83",
  interviewing: "#2E7D57",
  offer: "#17432F",
  rejected: "#A34E62",
};

export default function Tracker() {
  const router = useRouter();
  const { tracker, addTrack, moveTrack, updateTrack, removeTrack, docs, addInterview } = useStore();

  const handleTailorFromTracker = (t: TrackItem) => {
    try {
      const normalizedUrl = normalizeCapturedUrl(t.url || "");
      window.sessionStorage.setItem(
        CAPTURE_TAILOR_HANDOFF_KEY,
        JSON.stringify({
          title: t.title || "",
          company: t.company || "",
          jd: cleanCapturedJobText(t.notes || ""),
          ...(normalizedUrl ? { url: normalizedUrl } : {}),
          capturedAt: new Date().toISOString(),
        })
      );
    } catch {
      // Ignore storage quota issues
    }
    const linked =
      (t.resumeId && docs.find((d) => d.id === t.resumeId)) ||
      docs.find((d) => !d.type || d.type === "resume" || d.type === "tailored");
    if (linked?.id) {
      router.push(`/editor/${encodeURIComponent(linked.id)}?tab=tailor&from=capture`);
    } else {
      router.push("/documents?from=capture");
    }
  };
  const [view, setView] = useState<"board" | "table">("board");
  const [add, setAdd] = useState(false);
  const [clipperOpen, setClipperOpen] = useState(false);
  const [form, setForm] = useState({ title: "", company: "", url: "", location: "", salary: "", notes: "" });
  const [sel, setSel] = useState<TrackItem | null>(null);
  const [confirmMove, setConfirmMove] = useState<{ id: string; to: TrackStatus } | null>(null);
  const [del, setDel] = useState<string | null>(null);

  const current = sel ? tracker.find((t) => t.id === sel.id) ?? null : null;

  const handleClippedJob = (payload: ClippedJobPayload) => {
    const { job, sourceUrl } = payload;
    const notesParts = [
      job.summary,
      job.requiredSkills.length > 0 ? `Required skills: ${job.requiredSkills.join(", ")}` : "",
      job.preferredSkills.length > 0 ? `Preferred skills: ${job.preferredSkills.join(", ")}` : "",
    ].filter(Boolean);

    addTrack({
      title: job.title || "Untitled Role",
      company: job.company || "Target Company",
      url: sourceUrl || "",
      status: "shortlist",
      location: job.location || "",
      salary: "",
      notes: notesParts.join("\n\n"),
    });
    toast.success(`Added "${job.title || "Job"}" to Shortlist`);
  };

  const exportCsv = () => {
    const rows = [
      ["Title", "Company", "Status", "Location", "Salary", "Date"],
      ...tracker.map((t) => [
        t.title,
        t.company,
        (STATUS[t.status] ?? STATUS.shortlist).label,
        t.location || "",
        t.salary || "",
        formatTrackDate(t.date),
      ]),
    ];
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(
        [rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n")],
        { type: "text/csv" }
      )
    );
    a.download = "job-tracker.csv";
    a.click();
    toast.success("CSV exported");
  };

  const stats = [
    {
      label: "Applications sent",
      value: tracker.filter((t) => ["applied", "interviewing", "offer"].includes(t.status)).length,
      hint: "Active pipeline",
    },
    {
      label: "In interviewing",
      value: tracker.filter((t) => t.status === "interviewing").length,
      hint: "Active now",
    },
    {
      label: "Shortlisted",
      value: tracker.filter((t) => t.status === "shortlist").length,
      hint: "Ready to apply",
    },
    {
      label: "Offers",
      value: tracker.filter((t) => t.status === "offer").length,
      hint: "All time",
    },
  ];

  const Card = ({ t }: { t: TrackItem }) => (
    <div className="rounded-[12px] bg-white p-3 ring-1 ring-[#E7E7E6] transition-all hover:ring-[#D3D6D2] hover:shadow-[0_6px_16px_-10px_rgba(14,16,15,0.18)]">
      <div className="flex items-start justify-between gap-2">
        <button type="button" className="min-w-0 flex-1 cursor-pointer text-left" onClick={() => setSel(t)}>
          <div className="truncate text-[13.5px] font-semibold text-[#0E100F]">{t.title}</div>
          <div className="mt-0.5 truncate text-[12px] text-[#4A4F4C]">
            {t.company}
            {t.location ? ` · ${t.location}` : ""}
          </div>
          <div className="mt-1.5 text-[11.5px] tabular-nums text-[#878C89]">
            {formatTrackDate(t.date)}
            {t.salary ? ` · ${t.salary}` : ""}
          </div>
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0 rounded-[8px] text-[#4A4F4C] hover:bg-[#F1F2F0] hover:text-[#0E100F]"
              aria-label="Job actions"
            >
              <MoreHorizontal strokeWidth={1.5} className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onClick={() => setSel(t)}>Open</DropdownMenuItem>
            {STATUS_ORDER.filter((s) => s !== t.status).map((s) => (
              <DropdownMenuItem key={s} onClick={() => setConfirmMove({ id: t.id, to: s })}>
                Move to {STATUS[s].label}
              </DropdownMenuItem>
            ))}
            <DropdownMenuItem
              className="text-[#A34E62] focus:bg-[#F8EFF1] focus:text-[#A34E62]"
              onClick={() => setDel(t.id)}
            >
              Remove
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="mt-2.5 flex items-center justify-end border-t border-[#F1F2F0] pt-2">
        <button
          type="button"
          data-testid="tracker-tailor-btn"
          onClick={(e) => {
            e.stopPropagation();
            handleTailorFromTracker(t);
          }}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-[7px] px-2 py-1 text-[11.5px] font-medium text-[#17432F] transition-colors hover:bg-[#F2F8F5]"
        >
          <Target strokeWidth={1.6} className="h-3.5 w-3.5" />
          Tailor Resume
        </button>
      </div>
    </div>
  );

  return (
    <PageCanvas>
      <PageHeader
        title="Job tracker"
        count={tracker.length}
        sub="Clip ATS links, attach tailored resumes, and track every stage."
        actions={
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            {/* Segmented Board / Table toggle */}
            <div
              role="group"
              aria-label="Tracker view"
              className="inline-flex h-9 items-center rounded-[10px] bg-[#F4F4F5] p-0.5"
            >
              <button
                type="button"
                onClick={() => setView("board")}
                aria-label="Board view"
                aria-pressed={view === "board"}
                className={cn(
                  "inline-flex h-8 w-8 items-center justify-center rounded-[8px] transition-colors",
                  view === "board"
                    ? "bg-white text-[#0E100F] shadow-[0_1px_2px_rgba(14,16,15,0.08)]"
                    : "text-[#878C89] hover:text-[#0E100F]"
                )}
              >
                <SquareKanban strokeWidth={1.5} className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setView("table")}
                aria-label="Table view"
                aria-pressed={view === "table"}
                className={cn(
                  "inline-flex h-8 w-8 items-center justify-center rounded-[8px] transition-colors",
                  view === "table"
                    ? "bg-white text-[#0E100F] shadow-[0_1px_2px_rgba(14,16,15,0.08)]"
                    : "text-[#878C89] hover:text-[#0E100F]"
                )}
              >
                <TableIcon strokeWidth={1.5} className="h-4 w-4" />
              </button>
            </div>

            {/* Secondary toolbar actions */}
            <Button variant="outline" className="h-9" onClick={exportCsv}>
              <Download strokeWidth={1.5} className="h-4 w-4" />
              CSV
            </Button>
            <Button variant="outline" className="h-9" asChild>
              <Link href="/capture" data-testid="tracker-quick-capture-btn">
                <BookmarkPlus strokeWidth={1.5} className="h-4 w-4" />
                1-Click Job Capture
              </Link>
            </Button>
            <Button variant="outline" className="h-9" onClick={() => setClipperOpen(true)}>
              <Link2 strokeWidth={1.5} className="h-4 w-4" />
              Clip / Paste JD
            </Button>

            {/* Primary CTA */}
            <Button className="h-9" onClick={() => setAdd(true)}>
              <Plus strokeWidth={1.5} className="h-4 w-4" />
              Add job
            </Button>
          </div>
        }
      />

      {/* 4 Stat Tiles in One Row (Fraunces numbers, #F7F8F6) */}
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map((st) => (
          <div
            key={st.label}
            className="rounded-[14px] bg-[#F7F8F6] px-4 py-3.5 ring-1 ring-[#EFEFEE]"
          >
            <div className="text-[12px] font-medium text-[#878C89]">{st.label}</div>
            <div className="v5-num mt-1.5 text-[28px] leading-none font-normal text-[#0E100F]">
              {st.value}
            </div>
            <div className="mt-1.5 text-[11.5px] text-[#878C89]">{st.hint}</div>
          </div>
        ))}
      </div>

      {view === "board" ? (
        <div className="flex max-w-full gap-3.5 overflow-x-auto pb-4 scrollbar-thin">
          {STATUS_ORDER.map((s) => {
            const items = tracker.filter((t) => t.status === s);
            return (
              <div
                key={s}
                className="w-[264px] shrink-0 rounded-[14px] bg-[#F7F8F6] p-3 ring-1 ring-[#EFEFEE]"
              >
                <div className="mb-3 flex items-center gap-2 px-1">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ backgroundColor: STAGE_DOT_COLOR[s] }}
                  />
                  <span className="truncate text-[13px] font-semibold text-[#0E100F]">
                    {STATUS[s].label}
                  </span>
                  <span className="ml-auto inline-flex shrink-0 items-center rounded-[6px] bg-white px-2 py-0.5 text-[11.5px] font-medium tabular-nums text-[#878C89] ring-1 ring-[#EFEFEE]">
                    {items.length}
                  </span>
                </div>
                <div className="space-y-2.5">
                  {items.map((t) => (
                    <Card key={t.id} t={t} />
                  ))}
                  {items.length === 0 && (
                    <div className="rounded-[12px] border border-dashed border-[#D3D6D2] bg-white/60 p-4 text-center text-[12px] text-[#878C89]">
                      Nothing here yet
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="max-w-full overflow-x-auto rounded-[14px] bg-white ring-1 ring-[#EFEFEE] scrollbar-thin">
          <table className="w-full min-w-[680px] text-[13px]">
            <thead>
              <tr className="border-b border-[#EFEFEE] bg-[#F7F8F6] text-left text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#878C89]">
                {["Position", "Company", "Status", "Location", "Salary", "Date added"].map((h) => (
                  <th key={h} className="px-4 py-3 font-semibold">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFEFEE]">
              {tracker.map((t) => (
                <tr
                  key={t.id}
                  className="cursor-pointer transition-colors hover:bg-[#F7F8F6]"
                  onClick={() => setSel(t)}
                >
                  <td className="px-4 py-3 font-semibold text-[#0E100F]">{t.title}</td>
                  <td className="px-4 py-3 text-[#4A4F4C]">{t.company}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={t.status} />
                  </td>
                  <td className="px-4 py-3 text-[#4A4F4C]">{t.location}</td>
                  <td className="px-4 py-3 tabular-nums text-[#4A4F4C]">{t.salary}</td>
                  <td className="px-4 py-3 tabular-nums text-[#878C89]">{formatTrackDate(t.date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add job manually */}
      <ResponsiveModal
        open={add}
        onOpenChange={setAdd}
        title="Add job details"
        footer={
          <Button
            className="h-9"
            disabled={!form.title || !form.company}
            onClick={() => {
              addTrack({ ...form, status: "shortlist" });
              setAdd(false);
              setForm({ title: "", company: "", url: "", location: "", salary: "", notes: "" });
              toast.success("Job added to Shortlist");
            }}
          >
            Add job
          </Button>
        }
      >
        <div className="space-y-4">
          <Field label="Job title" required>
            <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </Field>
          <Field label="Company" required>
            <Input value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Location">
              <Input
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="Berlin / Remote"
              />
            </Field>
            <Field label="Compensation">
              <Input
                value={form.salary}
                onChange={(e) => setForm({ ...form, salary: e.target.value })}
                placeholder="$130k - $150k"
              />
            </Field>
          </div>
          <Field label="URL">
            <Input
              value={form.url}
              onChange={(e) => setForm({ ...form, url: e.target.value })}
              placeholder="https://…"
            />
          </Field>
          <Field label="Notes">
            <Textarea
              rows={3}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className="rounded-[10px] border-[#E7E7E6] bg-white text-[13px]"
            />
          </Field>
        </div>
      </ResponsiveModal>

      {/* Job detail */}
      <ResponsiveModal
        open={!!current}
        onOpenChange={(b) => !b && setSel(null)}
        title={current?.title ?? ""}
        description={current ? `${current.company}${current.location ? ` · ${current.location}` : ""}` : ""}
        wide
      >
        {current && (
          <Tabs defaultValue="overview">
            <div className="border-b border-[#EFEFEE]">
              <TabsList className="v5-tabs-underline flex w-full justify-start overflow-x-auto scrollbar-thin">
                {["overview", "documents", "notes", "interview"].map((t) => (
                  <TabsTrigger key={t} value={t} className="v5-tab-trigger shrink-0 capitalize">
                    {t === "interview" ? "Interview prep" : t}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
            <TabsContent value="overview" className="mt-4 space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-[13px] text-[#4A4F4C]">Status</span>
                <StatusBadge status={current.status} />
              </div>
              <Field label="Move to status">
                <Select
                  value={current.status}
                  onValueChange={(v) => setConfirmMove({ id: current.id, to: v as TrackStatus })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STATUS_ORDER.map((s) => (
                      <SelectItem key={s} value={s}>
                        {STATUS[s].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              <Field label="Job URL">
                <Input
                  value={current.url}
                  onChange={(e) => updateTrack(current.id, { url: e.target.value })}
                />
              </Field>
              <div className="pt-1">
                <Button
                  type="button"
                  className="h-9 bg-[#17432F] text-white hover:bg-[#22704C]"
                  onClick={() => handleTailorFromTracker(current)}
                >
                  <Target strokeWidth={1.6} className="h-4 w-4" />
                  Tailor Resume in Studio
                </Button>
              </div>
            </TabsContent>
            <TabsContent value="documents" className="mt-4 space-y-3">
              {(["Resume", "Cover letter"] as const).map((k) => (
                <Field key={k} label={k}>
                  <Select
                    value={k === "Resume" ? current.resumeId || "" : current.coverId || ""}
                    onValueChange={(v) =>
                      updateTrack(current.id, k === "Resume" ? { resumeId: v } : { coverId: v })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={`Attach a ${k.toLowerCase()}`} />
                    </SelectTrigger>
                    <SelectContent>
                      {docs
                        .filter((d) =>
                          k === "Resume"
                            ? d.type === "resume" || d.type === "tailored"
                            : d.type === "cover"
                        )
                        .map((d) => (
                          <SelectItem key={d.id} value={d.id}>
                            {d.title}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </Field>
              ))}
            </TabsContent>
            <TabsContent value="notes" className="mt-4">
              <Textarea
                rows={7}
                value={current.notes}
                onChange={(e) => updateTrack(current.id, { notes: e.target.value })}
                placeholder="Add your notes, recruiter contact, or key requirements…"
                className="rounded-[10px] border-[#E7E7E6] bg-white text-[13px]"
              />
            </TabsContent>
            <TabsContent value="interview" className="mt-4">
              <Button
                className="h-9"
                onClick={() => {
                  addInterview({
                    title: current.title,
                    company: current.company,
                    seniority: "Mid",
                    mode: "Personalized",
                  });
                  toast.success("Interview prep session created");
                  setSel(null);
                }}
              >
                Prepare for this interview
              </Button>
            </TabsContent>
          </Tabs>
        )}
      </ResponsiveModal>

      <JobClipperDrawer defaultTab="url"
        open={clipperOpen}
        onOpenChange={setClipperOpen}
        onApplyJob={handleClippedJob}
        primaryActionLabel="Save to Job Tracker"
      />

      <DangerConfirm
        open={!!confirmMove}
        onOpenChange={(b) => !b && setConfirmMove(null)}
        title="Change status?"
        desc={
          confirmMove
            ? `Move this job to “${STATUS[confirmMove.to].label}”? You can undo by moving it back.`
            : ""
        }
        onConfirm={() => {
          if (confirmMove) {
            moveTrack(confirmMove.id, confirmMove.to);
            toast.success(`Moved to ${STATUS[confirmMove.to].label}`);
          }
        }}
      />
      <DangerConfirm
        open={!!del}
        onOpenChange={(b) => !b && setDel(null)}
        title="Remove job?"
        desc="This removes the job from your tracker."
        onConfirm={() => {
          if (del) {
            removeTrack(del);
            toast.success("Removed");
          }
        }}
      />
    </PageCanvas>
  );
}