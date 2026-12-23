"use client";
import React, { useState } from "react";
import { toast } from "sonner";
import { useStore } from "@/lib/store";
import { QUESTIONS } from "@/lib/catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { PageCanvas, PageHeader, EmptyState, ResponsiveModal, Field, ScoreRing } from "@/components/shared";
import { Plus, MessagesSquare, Sparkles, Mic, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";

export default function Interviews() {
  const { interviews, addInterview, docs } = useStore();
  const [create, setCreate] = useState(false);
  const [form, setForm] = useState({ title: "", company: "", seniority: "Mid", mode: "Basic", resume: "" });
  const [practice, setPractice] = useState<string | null>(null);
  const [idx, setIdx] = useState(0);
  const [answer, setAnswer] = useState("");
  const [answeredCount, setAnsweredCount] = useState(0);
  const [done, setDone] = useState(false);

  const active = interviews.find((i) => i.id === practice);

  if (active) {
    const progressPct = Math.round(((idx + 1) / QUESTIONS.length) * 100);
    return (
      <PageCanvas>
        <PageHeader
          title={active.title}
          sub={[active.company, active.mode, active.seniority].filter(Boolean).join(" · ")}
          actions={
            <Button
              variant="outline"
              className="h-9"
              onClick={() => {
                setPractice(null);
                setIdx(0);
                setAnsweredCount(0);
                setDone(false);
              }}
            >
              Exit practice
            </Button>
          }
        />

        {done ? (
          <div className="flex flex-col items-center gap-4 rounded-[16px] bg-[#F7F8F6] p-10 text-center ring-1 ring-[#EFEFEE]">
            <ScoreRing value={Math.round((answeredCount / QUESTIONS.length) * 100)} size={120} label="completed" ringColor="#22704C" />
            <h2 className="text-[20px] font-semibold tracking-[-0.015em] text-[#0E100F]">
              Practice session finished
            </h2>
            <p className="max-w-sm text-[13.5px] leading-relaxed text-[#4A4F4C]">
              {answeredCount === 0
                ? `You skipped all ${QUESTIONS.length} questions. Write detailed STAR answers to practice effectively.`
                : `You answered ${answeredCount} of ${QUESTIONS.length} practice questions. Review each answer for a clear Situation, Task, Action, and measurable Result.`}
            </p>
            <Button
              className="mt-1 h-9 bg-[#17432F] text-white hover:bg-[#113525]"
              onClick={() => {
                setPractice(null);
                setDone(false);
                setAnsweredCount(0);
                setIdx(0);
              }}
            >
              Back to interviews
            </Button>
          </div>
        ) : (
          <div className="rounded-[16px] bg-[#F7F8F6] p-5 ring-1 ring-[#EFEFEE] sm:p-6">
            <div className="mb-5">
              <div className="mb-2 flex items-center justify-between text-[12px] text-[#878C89]">
                <span className="tabular-nums">
                  Question {idx + 1} of {QUESTIONS.length}
                </span>
                <span className="font-medium tabular-nums text-[#4A4F4C]">{progressPct}%</span>
              </div>
              <div className="h-[4px] w-full overflow-hidden rounded-full bg-[#E7E7E6]">
                <div
                  className="h-full rounded-full bg-[#22704C] transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            <h2 className="text-[20px] font-semibold leading-snug tracking-[-0.015em] text-[#0E100F]">
              {QUESTIONS[idx].q}
            </h2>

            <Accordion type="single" collapsible className="mt-3">
              <AccordionItem value="tip" className="border-b border-[#EFEFEE]">
                <AccordionTrigger className="py-2.5 text-[13px] font-medium text-[#22704C] hover:no-underline">
                  <span className="flex items-center gap-1.5">
                    <Sparkles strokeWidth={1.5} className="h-3.5 w-3.5" />
                    STAR hint
                  </span>
                </AccordionTrigger>
                <AccordionContent className="text-[13px] leading-relaxed text-[#4A4F4C]">
                  {QUESTIONS[idx].tip}
                </AccordionContent>
              </AccordionItem>
            </Accordion>

            <Textarea
              rows={5}
              className="mt-4 rounded-[10px] border-[#E7E7E6] bg-white text-[13.5px] text-[#0E100F] placeholder:text-[#878C89]"
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Draft your answer…"
            />

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <Button
                variant="outline"
                className="h-9"
                onClick={() => toast.success("Recording… (demo)")}
              >
                <Mic strokeWidth={1.5} className="h-4 w-4" />
                Practice aloud
              </Button>
              <Button
                className="h-9 bg-[#17432F] text-white hover:bg-[#113525]"
                onClick={() => {
                  if (answer.trim().length >= 15) setAnsweredCount((c) => c + 1);
                  setAnswer("");
                  if (idx === QUESTIONS.length - 1) setDone(true);
                  else setIdx(idx + 1);
                }}
              >
                {idx === QUESTIONS.length - 1 ? "Finish" : "Next"}
                <ArrowRight strokeWidth={1.5} className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}
      </PageCanvas>
    );
  }

  return (
    <PageCanvas>
      <PageHeader
        title="Interviews"
        count={interviews.length}
        sub="AI-generated questions tailored to the role — practice with STAR hints."
        actions={
          <Button
            className="h-9 bg-[#17432F] text-white hover:bg-[#113525]"
            onClick={() => setCreate(true)}
          >
            <Plus strokeWidth={1.5} className="h-4 w-4" />
            New interview
          </Button>
        }
      />

      {interviews.length === 0 ? (
        <EmptyState
          icon={<MessagesSquare strokeWidth={1.5} className="h-6 w-6" />}
          title="No interviews yet"
          sub="Create one from a job title — or from your tracker — and start practicing."
          action={
            <Button
              className="h-9 bg-[#17432F] text-white hover:bg-[#113525]"
              onClick={() => setCreate(true)}
            >
              <Plus strokeWidth={1.5} className="h-4 w-4" />
              New interview
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {interviews.map((i) => (
            <div
              key={i.id}
              className="flex flex-col justify-between rounded-[16px] bg-white p-5 ring-1 ring-[#E7E7E6] transition-all hover:ring-[#D3D6D2] hover:shadow-[0_10px_24px_-16px_rgba(14,16,15,0.2)]"
            >
              <div>
                <span
                  className={cn(
                    "inline-flex items-center rounded-[6px] px-2 py-0.5 text-[11px] font-medium",
                    i.mode === "Personalized"
                      ? "bg-[#EDF4EF] text-[#22704C]"
                      : "bg-[#F4F4F5] text-[#4A4F4C]"
                  )}
                >
                  {i.mode}
                </span>
                <div className="mt-3 text-[15px] font-semibold tracking-[-0.01em] text-[#0E100F]">
                  {i.title}
                </div>
                <div className="mt-1 text-[13px] text-[#878C89]">
                  {[i.company, i.seniority].filter(Boolean).join(" · ")}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setPractice(i.id)}
                className="mt-5 inline-flex h-9 w-full cursor-pointer items-center justify-center gap-1.5 rounded-[10px] bg-[#17432F] px-3 text-[13px] font-semibold text-white transition-colors hover:bg-[#113525]"
              >
                <Sparkles strokeWidth={1.5} className="h-3.5 w-3.5" />
                Start practicing
              </button>
            </div>
          ))}
        </div>
      )}

      <ResponsiveModal
        open={create}
        onOpenChange={setCreate}
        title="New interview"
        description="Basic mode is instant; Personalized uses the job ad and your resume."
        footer={
          <Button
            className="h-9 bg-[#17432F] text-white hover:bg-[#113525]"
            disabled={!form.title.trim()}
            onClick={() => {
              addInterview(form);
              setCreate(false);
              toast.success("Questions generated with AI");
              setForm({ title: "", company: "", seniority: "Mid", mode: "Basic", resume: "" });
            }}
          >
            Generate with AI
          </Button>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-0.5 rounded-[10px] bg-[#F4F4F5] p-0.5">
            {(["Basic", "Personalized"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setForm({ ...form, mode: m })}
                className={cn(
                  "rounded-[8px] py-1.5 text-[12.5px] font-medium transition-colors",
                  form.mode === m
                    ? "bg-white text-[#0E100F] shadow-[0_1px_2px_rgba(14,16,15,0.08)]"
                    : "text-[#4A4F4C] hover:text-[#0E100F]"
                )}
              >
                {m}
              </button>
            ))}
          </div>

          <Field label="Job title" required>
            <Input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Job title from the job ad"
            />
          </Field>
          <Field label="Company">
            <Input
              value={form.company}
              onChange={(e) => setForm({ ...form, company: e.target.value })}
            />
          </Field>
          <Field label="Seniority">
            <RadioGroup
              value={form.seniority}
              onValueChange={(v) => setForm({ ...form, seniority: v })}
              className="flex gap-4"
            >
              {["Junior", "Mid", "Senior"].map((s) => (
                <label key={s} className="flex cursor-pointer items-center gap-2 text-[13px] text-[#0E100F]">
                  <RadioGroupItem value={s} />
                  {s}
                </label>
              ))}
            </RadioGroup>
          </Field>
          {form.mode === "Personalized" && (
            <Field label="Resume">
              <Select value={form.resume} onValueChange={(v) => setForm({ ...form, resume: v })}>
                <SelectTrigger>
                  <SelectValue placeholder="Pick a resume" />
                </SelectTrigger>
                <SelectContent>
                  {docs
                    .filter((d) => d.type === "resume" || d.type === "tailored")
                    .map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.title}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </Field>
          )}
        </div>
      </ResponsiveModal>
    </PageCanvas>
  );
}