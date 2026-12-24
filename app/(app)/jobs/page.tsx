"use client";
import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useStore, type Job } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { PageCanvas, PageHeader, ResponsiveModal, Field } from "@/components/shared";
import {
  Search,
  Heart,
  Sparkles,
  Star,
  Zap,
  MapPin,
  SlidersHorizontal,
  ExternalLink,
  Briefcase,
  RotateCcw,
} from "lucide-react";
import { cn } from "@/lib/utils";

function RiskBadge({ risk }: { risk: Job["risk"] }) {
  const isLow = risk === "Low";
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-[6px] px-2 py-0.5 text-[11px] font-medium",
        isLow
          ? "bg-[#EDF4EF] text-[#22704C]"
          : "bg-[#F8EFF1] text-[#A34E62]"
      )}
    >
      {risk} ghost-job risk
    </span>
  );
}

function parseMaxSalaryK(sal: string): number {
  const nums = sal.match(/\d+/g)?.map(Number) ?? [0];
  const max = Math.max(...nums);
  return sal.includes("/ hr") ? max * 2 : max;
}

export default function Jobs() {
  const router = useRouter();
  const { jobs, savedJobs, toggleSaveJob, addTrack, credits, autoConfigured } = useStore();
  const [q, setQ] = useState("");
  const [loc, setLoc] = useState("");
  const [mode, setMode] = useState("any");
  const [salary, setSalary] = useState([0]);
  const [alerts, setAlerts] = useState(true);
  const [sel, setSel] = useState<Job | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [feedback, setFeedback] = useState("");

  const hasActiveFilters = Boolean(q.trim() || loc.trim() || mode !== "any" || salary[0] > 0);

  const list = useMemo(
    () =>
      jobs.filter(
        (j) =>
          (j.title + " " + j.company + " " + j.tags.join(" "))
            .toLowerCase()
            .includes(q.toLowerCase()) &&
          (j.location || "").toLowerCase().includes(loc.toLowerCase()) &&
          (mode === "any" || j.mode === mode) &&
          parseMaxSalaryK(j.salary) >= salary[0]
      ),
    [jobs, q, loc, mode, salary]
  );

  const save = (j: Job) => {
    const alreadySaved = savedJobs.includes(j.id);
    toggleSaveJob(j.id);
    toast.success(alreadySaved ? "Removed from saved" : "Saved to tracker");
    if (!alreadySaved) {
      addTrack({
        title: j.title,
        company: j.company,
        url: `https://example.com/${j.id}`,
        status: "shortlist",
        location: j.location,
        salary: j.salary,
        notes: "",
      });
    }
  };

  const autoApply = (j: Job) => {
    if (!autoConfigured) {
      toast.info("Set up Auto Apply first");
      router.push("/auto-apply");
      return;
    }
    if (credits <= 0) {
      toast.error("Out of credits — upgrade for 20 applies/day");
      return;
    }
    addTrack({
      title: j.title,
      company: j.company,
      url: `https://example.com/${j.id}`,
      status: "auto",
      location: j.location,
      salary: j.salary,
      notes: "",
    });
    toast.success("Added to Auto Apply queue");
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (list.length > 0 && (!sel || !list.some((j) => j.id === sel.id))) {
      setSel(list[0]);
    }
    toast.success(`${list.length} matching ${list.length === 1 ? "role" : "roles"} found`);
  };

  const Detail = ({ j }: { j: Job }) => (
    <div className="space-y-4">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[11px] bg-[#EDF4EF] text-[15px] font-semibold text-[#17432F]">
          {j.company[0]}
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-[20px] font-semibold leading-tight tracking-[-0.015em] text-[#0E100F]">
            {j.title}
          </h2>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-[#4A4F4C]">
            <span className="font-medium text-[#0E100F]">{j.company}</span>
            <span className="inline-flex items-center gap-1 text-[#878C89]">
              <MapPin strokeWidth={1.5} className="h-3.5 w-3.5" />
              {j.location}
            </span>
            <span className="text-[#878C89]">· {j.mode} · {j.posted}</span>
          </div>
        </div>
        <RiskBadge risk={j.risk} />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {j.tags.map((t) => (
          <span
            key={t}
            className="inline-flex items-center rounded-[6px] bg-white px-2 py-0.5 text-[11.5px] font-medium text-[#4A4F4C] ring-1 ring-[#E7E7E6]"
          >
            {t}
          </span>
        ))}
        <span className="inline-flex items-center rounded-[6px] bg-[#EDF4EF] px-2.5 py-0.5 text-[11.5px] font-semibold tabular-nums text-[#17432F]">
          {j.salary}
        </span>
      </div>

      <div className="rounded-[12px] bg-[#EDF4EF] p-4 ring-1 ring-[#C3D8CA]/60">
        <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#17432F]">
          <Sparkles strokeWidth={1.5} className="h-4 w-4 text-[#22704C]" />
          AI Job Summary
        </div>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[#4A4F4C]">{j.summary}</p>
      </div>

      <div className="rounded-[12px] bg-white p-4 ring-1 ring-[#EFEFEE]">
        <div className="flex items-center gap-2 text-[13px] font-semibold text-[#0E100F]">
          <Star strokeWidth={1.5} className="h-4 w-4 fill-[#22704C] text-[#22704C]" />
          <span className="tabular-nums">{j.rating}</span>
          <span className="font-normal text-[#4A4F4C]">· {j.reviews} company reviews</span>
        </div>
        <p className="mt-1 text-[12px] text-[#878C89]">
          {j.applicants.toLocaleString()} applicants · salary is our estimate · posted {j.posted}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button className="h-9" onClick={() => toast.success("Opening application (demo)")}>
          <ExternalLink strokeWidth={1.5} className="h-4 w-4" />
          Apply now
        </Button>
        <Button variant="outline" className="h-9" onClick={() => autoApply(j)}>
          <Zap strokeWidth={1.5} className="h-4 w-4" />
          Auto Apply
        </Button>
        <Button
          variant="outline"
          size="icon"
          className="h-9 w-9"
          onClick={() => save(j)}
          aria-label={savedJobs.includes(j.id) ? "Remove saved job" : "Save job"}
        >
          <Heart
            strokeWidth={1.5}
            className={cn(
              "h-4 w-4",
              savedJobs.includes(j.id) ? "fill-[#22704C] text-[#22704C]" : "text-[#4A4F4C]"
            )}
          />
        </Button>
      </div>
    </div>
  );

  return (
    <PageCanvas>
      <PageHeader
        title="Find jobs"
        count={list.length}
        sub="Sample role directory (preview) — save roles to your Job Tracker or capture real live postings via /capture."
        actions={
          <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] text-[#4A4F4C]">
            <span>Email alerts</span>
            <Switch
              checked={alerts}
              onCheckedChange={(b) => {
                setAlerts(b);
                toast.success(b ? "Job alert created" : "Alert paused");
              }}
            />
          </label>
        }
      />

      {/* Search Row (keyword + location + primary Search) & Grey Suggestion Chips */}
      <div className="mb-5 rounded-[14px] bg-[#F7F8F6] p-4 ring-1 ring-[#EFEFEE]">
        <form onSubmit={handleSearchSubmit} className="grid gap-2.5 md:grid-cols-[minmax(0,1fr)_220px_auto]">
          <div className="relative">
            <Search
              strokeWidth={1.5}
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#878C89]"
            />
            <Input
              className="pl-9"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Role, skill, or company (e.g. Product Designer)"
            />
          </div>
          <div className="relative">
            <MapPin
              strokeWidth={1.5}
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#878C89]"
            />
            <Input
              className="pl-9"
              value={loc}
              onChange={(e) => setLoc(e.target.value)}
              placeholder="City, state, or remote"
            />
          </div>
          <Button type="submit" className="h-9 px-4">
            <Search strokeWidth={1.5} className="h-4 w-4" />
            Search
          </Button>
        </form>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {[
            {
              l: "Product Designer",
              fn: () => {
                setQ("Product Designer");
                setLoc("");
                setMode("any");
                setSalary([0]);
              },
            },
            {
              l: "Remote with Figma",
              fn: () => {
                setQ("Figma");
                setLoc("");
                setMode("Remote");
                setSalary([0]);
              },
            },
            {
              l: "Roles paying $80k+",
              fn: () => {
                setQ("");
                setLoc("");
                setMode("any");
                setSalary([80]);
              },
            },
          ].map((s) => (
            <button
              key={s.l}
              type="button"
              onClick={s.fn}
              className="inline-flex h-7 items-center rounded-[8px] bg-[#EAEAEC] px-2.5 text-[12px] font-medium text-[#4A4F4C] transition-colors hover:bg-[#DFE1DF] hover:text-[#0E100F]"
            >
              {s.l}
            </button>
          ))}

          <div className="ml-auto flex items-center gap-1.5">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() => {
                  setQ("");
                  setLoc("");
                  setMode("any");
                  setSalary([0]);
                }}
                className="inline-flex h-7 items-center gap-1 rounded-[8px] px-2 text-[12px] font-medium text-[#878C89] transition-colors hover:bg-white hover:text-[#0E100F]"
              >
                <RotateCcw strokeWidth={1.5} className="h-3.5 w-3.5" />
                Reset
              </button>
            )}
            <button
              type="button"
              onClick={() => setFiltersOpen(true)}
              className="inline-flex h-7 items-center gap-1.5 rounded-[8px] bg-white px-2.5 text-[12px] font-medium text-[#0E100F] ring-1 ring-[#E7E7E6] transition-colors hover:bg-[#F1F2F0]"
            >
              <SlidersHorizontal strokeWidth={1.5} className="h-3.5 w-3.5" />
              All filters
            </button>
          </div>
        </div>
      </div>

      {/* Two Columns: Job List (Left) + #F7F8F6 Detail Panel (Right) */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)]">
        {/* Left Column: Job List */}
        <div className="min-w-0 space-y-4">
          <div className="flex items-center justify-between px-0.5 text-[12.5px] text-[#878C89]">
            <span className="tabular-nums">
              {list.length} {list.length === 1 ? "job" : "jobs"} found
            </span>
          </div>

          <div className="divide-y divide-[#EFEFEE] overflow-hidden rounded-[14px] bg-white ring-1 ring-[#EFEFEE]">
            {list.length === 0 ? (
              <div className="px-4 py-10 text-center text-[13px] text-[#878C89]">
                No roles match your filters. Try adjusting your keyword or location.
              </div>
            ) : (
              list.map((j) => {
                const active = sel?.id === j.id;
                const isSaved = savedJobs.includes(j.id);
                return (
                  <button
                    key={j.id}
                    type="button"
                    onClick={() => setSel(j)}
                    className={cn(
                      "w-full cursor-pointer px-4 py-3.5 text-left transition-colors",
                      active ? "bg-[#EDF4EF]/65" : "bg-white hover:bg-[#F7F8F6]"
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={cn(
                          "flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] text-[13px] font-semibold",
                          active
                            ? "bg-[#17432F] text-white"
                            : "bg-[#EDF4EF] text-[#17432F]"
                        )}
                      >
                        {j.company[0]}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-semibold text-[#0E100F]">
                          {j.title}
                        </div>
                        <div className="mt-0.5 truncate text-[12px] text-[#878C89]">
                          {j.company} · {j.location}
                        </div>
                      </div>
                      <Heart
                        strokeWidth={1.5}
                        className={cn(
                          "mt-0.5 h-4 w-4 shrink-0",
                          isSaved ? "fill-[#22704C] text-[#22704C]" : "text-[#C9CEC9]"
                        )}
                      />
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-2 pl-12 text-[12px]">
                      <span className="font-medium tabular-nums text-[#0E100F]">{j.salary}</span>
                      <span className="text-[#878C89]">· {j.mode}</span>
                      <span className="ml-auto">
                        <RiskBadge risk={j.risk} />
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="rounded-[14px] bg-[#F7F8F6] p-4 ring-1 ring-[#EFEFEE]">
            <div className="text-[13px] font-semibold text-[#0E100F]">How are the results?</div>
            <div className="mt-2 flex gap-2">
              <Input
                value={feedback}
                onChange={(e) => setFeedback(e.target.value)}
                placeholder="Help us improve your search…"
              />
              <Button
                size="sm"
                variant="outline"
                className="h-9 shrink-0"
                onClick={() => {
                  setFeedback("");
                  toast.success("Feedback sent — thank you!");
                }}
              >
                Submit
              </Button>
            </div>
          </div>
        </div>

        {/* Right Column: Detail Panel (#F7F8F6, radius 16px) */}
        <div className="hidden min-w-0 lg:block">
          <div className="sticky top-[74px] rounded-[16px] bg-[#F7F8F6] p-6 ring-1 ring-[#EFEFEE]">
            {sel ? (
              <Detail j={sel} />
            ) : (
              <div className="flex min-h-[280px] flex-col items-center justify-center gap-2.5 text-center">
                <Briefcase strokeWidth={1.5} className="h-6 w-6 text-[#878C89]" />
                <p className="text-[13.5px] text-[#878C89]">
                  Select a job to see details, AI summary, and reviews.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile detail modal */}
      <div className="lg:hidden">
        <ResponsiveModal
          open={!!sel}
          onOpenChange={(b) => !b && setSel(null)}
          title={sel?.title ?? ""}
          wide
        >
          {sel && <Detail j={sel} />}
        </ResponsiveModal>
      </div>

      {/* All filters modal */}
      <ResponsiveModal
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        title="All filters"
        footer={<Button onClick={() => setFiltersOpen(false)}>Show results</Button>}
      >
        <div className="space-y-4">
          <Field label="Workplace type">
            <Select value={mode} onValueChange={setMode}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any</SelectItem>
                <SelectItem value="Remote">Remote</SelectItem>
                <SelectItem value="Hybrid">Hybrid</SelectItem>
                <SelectItem value="On-site">On-site</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field label={`Minimum salary — $${salary[0]}k`}>
            <Slider value={salary} max={150} step={10} onValueChange={setSalary} />
          </Field>
          <Field label="Date posted">
            <Select defaultValue="any">
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="any">Any time</SelectItem>
                <SelectItem value="30">Past 30 days</SelectItem>
                <SelectItem value="7">Past week</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Separator />
          <div className="text-[12px] text-[#878C89]">
            Auto Apply credits: <strong className="text-[#0E100F]">{credits}</strong> · Pro gets 20/day.
          </div>
        </div>
      </ResponsiveModal>
    </PageCanvas>
  );
}