"use client";
import React, { useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { useStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { PageCanvas, PageHeader, ResponsiveModal, Field } from "@/components/shared";
import { NumberTicker } from "@/components/magicui";
import { Zap, Check, ArrowRight, ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = ["Select your resume", "Screening questions", "Recommendations", "Notifications"];

export default function AutoApply() {
  const {
    docs,
    tracker,
    credits,
    setCredits,
    autoConfigured,
    setAutoConfigured,
    moveTrack,
    removeTrack,
    user,
  } = useStore();
  const [step, setStep] = useState(0);
  const [resumeId, setResumeId] = useState(docs.find((d) => d.type === "resume")?.id ?? "");
  const [form, setForm] = useState({ title: "", phone: "", location: "", summary: "" });
  const [roles, setRoles] = useState<string[]>(["Product Designer"]);
  const [remote, setRemote] = useState(true);
  const [notify, setNotify] = useState({ email: true, weekly: true });
  const [review, setReview] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const resumes = docs.filter((d) => d.type === "resume" || d.type === "tailored");
  const queue = tracker.filter((t) => t.status === "auto");
  const applied = tracker.filter((t) => ["applied", "interviewing", "offer"].includes(t.status)).length;
  const job = queue[0];

  const next = () => {
    if (step === 1) {
      const e = ["title", "phone", "location", "summary"].filter((k) => !(form as any)[k].trim());
      setErrors(e);
      if (e.length) {
        toast.error("Fill the required fields");
        return;
      }
    }
    if (step === 3) {
      setAutoConfigured(true);
      toast.success("Apply Assistant is ready");
      return;
    }
    setStep(step + 1);
  };

  if (!autoConfigured) {
    const progressPct = ((step + 1) / STEPS.length) * 100;
    return (
      <PageCanvas>
        <PageHeader
          title="Apply Assistant"
          sub="We prepare tailored applications. You review and submit."
        />

        {/* Thin Sage Progress Bar */}
        <div className="mb-5">
          <div className="mb-2 flex items-center justify-between text-[12px] text-[#878C89]">
            <span className="tabular-nums">
              Step {step + 1} of {STEPS.length}
            </span>
            <span className="font-medium text-[#4A4F4C]">{STEPS[step]}</span>
          </div>
          <div className="h-[4px] w-full overflow-hidden rounded-full bg-[#E7E7E6]">
            <div
              className="h-full rounded-full bg-[#22704C] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* Wizard Surface (#F7F8F6, radius 16px) */}
        <div className="rounded-[16px] bg-[#F7F8F6] p-5 ring-1 ring-[#EFEFEE] sm:p-6">
          <h2 className="text-[18px] font-semibold tracking-[-0.01em] text-[#0E100F]">
            {STEPS[step]}
          </h2>

          {step === 0 && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {resumes.map((d) => {
                const selected = resumeId === d.id;
                const scoreVal =
                  typeof d.score === "number" && Number.isFinite(d.score) && d.score > 0
                    ? Math.round(d.score)
                    : null;
                return (
                  <button
                    key={d.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setResumeId(d.id)}
                    className={cn(
                      "cursor-pointer rounded-[12px] bg-white p-4 text-left transition-all",
                      selected
                        ? "ring-[1.5px] ring-[#22704C] bg-[#EDF4EF]/40"
                        : "ring-1 ring-[#E7E7E6] hover:ring-[#D3D6D2]"
                    )}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="min-w-0 truncate text-[13.5px] font-semibold text-[#0E100F]">
                        {d.title}
                      </span>
                      {selected && (
                        <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#22704C] text-white">
                          <Check strokeWidth={2} className="h-3 w-3" />
                        </span>
                      )}
                    </div>
                    {scoreVal !== null && (
                      <div className="mt-1.5 flex items-center gap-1.5 text-[12px] tabular-nums text-[#4A4F4C]">
                        <span
                          className={cn(
                            "h-1.5 w-1.5 rounded-full",
                            scoreVal >= 70 ? "bg-[#22704C]" : "bg-[#A34E62]"
                          )}
                        />
                        <span>Score {scoreVal}%</span>
                        {scoreVal < 70 && (
                          <span className="text-[#A34E62]">· Needs work</span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {step === 1 && (
            <div className="mt-4 space-y-4">
              <p className="text-[13px] text-[#4A4F4C]">
                A few details we&apos;ll reuse on every application. Known:{" "}
                <strong className="font-semibold text-[#0E100F]">{user.name}</strong> · {user.email}
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Current job title" required>
                  <Input
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className={cn(errors.includes("title") && "ring-1 ring-[#A34E62]")}
                  />
                </Field>
                <Field label="Phone" required>
                  <Input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    className={cn(errors.includes("phone") && "ring-1 ring-[#A34E62]")}
                  />
                </Field>
                <Field label="Current location" required>
                  <Input
                    value={form.location}
                    onChange={(e) => setForm({ ...form, location: e.target.value })}
                    className={cn(errors.includes("location") && "ring-1 ring-[#A34E62]")}
                  />
                </Field>
                <Field label="LinkedIn URL">
                  <Input placeholder="linkedin.com/in/your-profile" />
                </Field>
              </div>
              <Field label="Experience summary" required hint={`${form.summary.length}/500`}>
                <Textarea
                  rows={4}
                  maxLength={500}
                  value={form.summary}
                  onChange={(e) => setForm({ ...form, summary: e.target.value })}
                  className={cn(
                    "rounded-[10px] border-[#E7E7E6] bg-white text-[13px]",
                    errors.includes("summary") && "border-[#A34E62]"
                  )}
                />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Authorized to work in">
                  <Input placeholder="Countries (up to 6)" />
                </Field>
                <Field label="Require sponsorship?">
                  <Input placeholder="No / Yes" />
                </Field>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="mt-4 space-y-4">
              <Field label="Target roles">
                <div className="flex flex-wrap gap-2">
                  {[
                    "Software Engineer",
                    "Product Manager",
                    "Data Scientist",
                    "UX Designer",
                    "Product Designer",
                    "Marketing Manager",
                  ].map((r) => {
                    const active = roles.includes(r);
                    return (
                      <button
                        key={r}
                        type="button"
                        onClick={() =>
                          setRoles(active ? roles.filter((x) => x !== r) : [...roles, r])
                        }
                        className={cn(
                          "inline-flex h-8 items-center gap-1.5 rounded-[10px] px-3 text-[12.5px] font-medium transition-colors",
                          active
                            ? "bg-[#17432F] text-white"
                            : "bg-white text-[#4A4F4C] ring-1 ring-[#E7E7E6] hover:bg-[#F1F2F0] hover:text-[#0E100F]"
                        )}
                      >
                        {active && <Check strokeWidth={2} className="h-3.5 w-3.5" />}
                        {r}
                      </button>
                    );
                  })}
                </div>
              </Field>
              <label className="flex cursor-pointer items-center justify-between rounded-[12px] bg-white px-4 py-3 text-[13px] font-medium text-[#0E100F] ring-1 ring-[#E7E7E6]">
                <span>Remote only</span>
                <Switch checked={remote} onCheckedChange={setRemote} />
              </label>
            </div>
          )}

          {step === 3 && (
            <div className="mt-4 space-y-2.5">
              <label className="flex cursor-pointer items-center justify-between rounded-[12px] bg-white px-4 py-3 text-[13px] font-medium text-[#0E100F] ring-1 ring-[#E7E7E6]">
                <span>Email · {user.email}</span>
                <Switch
                  checked={notify.email}
                  onCheckedChange={(b) => setNotify({ ...notify, email: b })}
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between rounded-[12px] bg-white px-4 py-3 text-[13px] font-medium text-[#0E100F] ring-1 ring-[#E7E7E6]">
                <span>Weekly digest</span>
                <Switch
                  checked={notify.weekly}
                  onCheckedChange={(b) => setNotify({ ...notify, weekly: b })}
                />
              </label>
              <p className="pt-1 text-[12px] text-[#878C89]">
                You can turn these off anytime in Settings · Preferences.
              </p>
            </div>
          )}

          <div className="mt-6 flex items-center justify-between border-t border-[#EFEFEE] pt-4">
            <Button
              variant="outline"
              className="h-9"
              disabled={step === 0}
              onClick={() => setStep(step - 1)}
            >
              <ArrowLeft strokeWidth={1.5} className="h-4 w-4" />
              Back
            </Button>
            <Button className="h-9 bg-[#17432F] text-white hover:bg-[#113525]" onClick={next}>
              {step === 3 ? "Complete" : "Next"}
              <ArrowRight strokeWidth={1.5} className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </PageCanvas>
    );
  }

  const stats = [
    { label: "In queue", value: queue.length, hint: "Awaiting your review" },
    { label: "Submitted", value: applied, hint: "Approved by you" },
    { label: "Credits left", value: credits, hint: "Available balance" },
    { label: "Tracked roles", value: tracker.length, hint: "Saved in your Job Tracker" },
  ];

  return (
    <PageCanvas>
      <PageHeader
        title="Apply Assistant"
        sub="We prepare tailored applications. You review and submit."
        actions={
          <span className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-[#F7F8F6] px-3 text-[12.5px] font-semibold tabular-nums text-[#0E100F] ring-1 ring-[#EFEFEE]">
            <Zap strokeWidth={1.5} className="h-3.5 w-3.5 text-[#22704C]" />
            {credits} {credits === 1 ? "credit" : "credits"}
          </span>
        }
      />

      {/* 4 Stat Tiles (Fraunces numerals, #F7F8F6) */}
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map((st) => (
          <div
            key={st.label}
            className="rounded-[14px] bg-[#F7F8F6] px-4 py-3.5 ring-1 ring-[#EFEFEE]"
          >
            <div className="text-[12px] font-medium text-[#878C89]">{st.label}</div>
            <div className="v5-num mt-1.5 text-[28px] leading-none font-normal text-[#0E100F]">
              <NumberTicker value={st.value} />
            </div>
            <div className="mt-1.5 text-[11.5px] text-[#878C89]">{st.hint}</div>
          </div>
        ))}
      </div>

      {/* Next Applications Ready Panel */}
      <div className="rounded-[16px] bg-[#F7F8F6] p-5 ring-1 ring-[#EFEFEE] sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[#0E100F]">
              Your next applications are ready
            </h2>
            <p className="mt-1 text-[13px] text-[#4A4F4C]">
              {queue.length
                ? `${queue[0].title} at ${queue[0].company} is ready for your review.`
                : "Queue is empty — explore jobs to prepare tailored applications."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              className="h-9 bg-[#17432F] text-white hover:bg-[#113525]"
              disabled={!queue.length}
              onClick={() => setReview(true)}
            >
              Review application
            </Button>
            <Button asChild variant="outline" className="h-9">
              <Link href="/jobs">Explore jobs</Link>
            </Button>
          </div>
        </div>
      </div>

      <ResponsiveModal
        open={review && !!job}
        onOpenChange={setReview}
        title={job ? `${job.title} at ${job.company}` : ""}
        description="Review everything below before you submit."
        wide
        footer={
          job && (
            <>
              <button
                type="button"
                onClick={() => {
                  removeTrack(job.id);
                  setReview(false);
                  toast.success("Application discarded");
                }}
                className="inline-flex h-9 items-center justify-center rounded-[10px] px-3 text-[13px] font-semibold text-[#A34E62] transition-colors hover:bg-[#F8EFF1]"
              >
                Discard &amp; remove
              </button>
              <Button
                className="h-9 bg-[#17432F] text-white hover:bg-[#113525]"
                onClick={() => {
                  if (credits <= 0) {
                    toast.error("Out of credits");
                    return;
                  }
                  moveTrack(job.id, "applied");
                  setCredits(credits - 1);
                  setReview(false);
                  toast.success(`Marked ${job.company} as applied in your tracker (submit directly on the employer portal)`);
                }}
              >
                Mark as Applied in Tracker
              </Button>
            </>
          )
        }
      >
        {job && (
          <Tabs defaultValue="questions">
            <div className="border-b border-[#EFEFEE]">
              <TabsList className="v5-tabs-underline flex w-full justify-start overflow-x-auto scrollbar-thin">
                {["questions", "resume", "cover letter", "notes"].map((t) => (
                  <TabsTrigger key={t} value={t} className="v5-tab-trigger shrink-0 capitalize">
                    {t}
                  </TabsTrigger>
                ))}
              </TabsList>
            </div>
            <TabsContent value="questions" className="mt-4">
              <div className="divide-y divide-[#EFEFEE] rounded-[12px] bg-[#F7F8F6] px-4 ring-1 ring-[#EFEFEE]">
                {[
                  ["Full name", user.name],
                  ["Email", user.email],
                  ["Phone", "From your active resume"],
                  ["Location", "From your active resume"],
                  ["Sponsorship", "No"],
                ].map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between gap-3 py-3 text-[13px]">
                    <span className="text-[#878C89]">{k}</span>
                    <span className="font-medium text-[#0E100F]">{v}</span>
                  </div>
                ))}
              </div>
            </TabsContent>
            <TabsContent value="resume" className="mt-4">
              <div className="rounded-[12px] bg-[#EDF4EF] p-4 text-[13px] ring-1 ring-[#C3D8CA]">
                <span className="mb-2 inline-flex items-center rounded-[6px] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#22704C]">
                  Tailored
                </span>
                <div className="font-semibold text-[#0E100F]">
                  Resume_{job.company.replace(/\s+/g, "_")}.pdf
                </div>
                <div className="mt-0.5 text-[12px] text-[#4A4F4C]">
                  Tailored to this job posting · ATS 82
                </div>
              </div>
            </TabsContent>
            <TabsContent value="cover letter" className="mt-4">
              <div className="rounded-[12px] bg-[#EDF4EF] p-4 text-[13px] ring-1 ring-[#C3D8CA]">
                <span className="mb-2 inline-flex items-center rounded-[6px] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#22704C]">
                  Tailored
                </span>
                <div className="font-semibold text-[#0E100F]">
                  Cover_Letter_{job.company.replace(/\s+/g, "_")}.pdf
                </div>
                <div className="mt-0.5 text-[12px] text-[#4A4F4C]">
                  Generated from your resume and the job description
                </div>
              </div>
            </TabsContent>
            <TabsContent value="notes" className="mt-4">
              <Textarea
                rows={4}
                placeholder="Anything we should note before submitting?"
                className="rounded-[10px] border-[#E7E7E6] bg-white text-[13px]"
              />
            </TabsContent>
          </Tabs>
        )}
      </ResponsiveModal>
    </PageCanvas>
  );
}