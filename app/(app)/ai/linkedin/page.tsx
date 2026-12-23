"use client";
import React, { useState } from "react";
import { toast } from "sonner";
import { LINKEDIN_STEPS } from "@/lib/catalog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { PageCanvas, PageHeader, Field } from "@/components/shared";
import { Linkedin, CheckCircle2, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";

export default function LinkedInCoach() {
  const [url, setUrl] = useState("");
  const [auditedUrl, setAuditedUrl] = useState<string | null>(null);
  const [done, setDone] = useState<boolean[]>(() => LINKEDIN_STEPS.map(() => false));

  const audited = Boolean(auditedUrl);
  const completedCount = done.filter(Boolean).length;
  const pct = Math.round((completedCount / LINKEDIN_STEPS.length) * 100);
  const canAudit = url.trim().toLowerCase().includes("linkedin.com");

  const handleAudit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAudit) {
      toast.error("Enter a valid linkedin.com profile URL");
      return;
    }
    setAuditedUrl(url.trim());
    setDone(LINKEDIN_STEPS.map(() => false));
    toast.success("Profile audit ready — check off each step as you optimize");
  };

  return (
    <PageCanvas>
      <PageHeader
        title="LinkedIn Coach"
        sub="A 15-step profile optimization checklist, guided by Sage."
      />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        {/* Left: URL input + Audit profile primary */}
        <div className="min-w-0 rounded-[16px] bg-[#F7F8F6] p-5 ring-1 ring-[#EFEFEE]">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-[#EDF4EF] text-[#22704C]">
              <Linkedin strokeWidth={1.5} className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0E100F]">
                Audit your LinkedIn profile
              </h2>
              <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#878C89]">
                Paste your public profile URL to start the 15-step review.
              </p>
            </div>
          </div>

          <form onSubmit={handleAudit} className="mt-4 space-y-3.5">
            <Field label="LinkedIn profile URL">
              <Input
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://linkedin.com/in/your-name"
              />
            </Field>
            <Button
              type="submit"
              className="h-9 w-full bg-[#17432F] text-white hover:bg-[#113525]"
              disabled={!canAudit}
            >
              Audit profile
            </Button>
          </form>

          {audited && (
            <div className="mt-5 border-t border-[#EFEFEE] pt-4">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#22704C]">
                  <CheckCircle2 strokeWidth={1.5} className="h-3.5 w-3.5" />
                  Self-audit checklist active
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAuditedUrl(null);
                    setDone(LINKEDIN_STEPS.map(() => false));
                  }}
                  className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#878C89] transition-colors hover:text-[#0E100F]"
                >
                  <RotateCcw strokeWidth={1.5} className="h-3 w-3" />
                  Reset
                </button>
              </div>
              <div className="mt-1 truncate text-[12px] text-[#4A4F4C]">{auditedUrl}</div>
              <div className="mt-3">
                <div className="mb-1.5 flex items-center justify-between text-[12px] text-[#878C89]">
                  <span>Progress</span>
                  <span className="font-semibold tabular-nums text-[#0E100F]">
                    {completedCount}/{LINKEDIN_STEPS.length} &middot; {pct}%
                  </span>
                </div>
                <div className="h-[4px] w-full overflow-hidden rounded-full bg-[#E7E7E6]">
                  <div
                    className="h-full rounded-full bg-[#22704C] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: 15-step checklist (empty checks until an audit exists; no fake results) */}
        <div className="min-w-0 rounded-[16px] bg-white p-5 ring-1 ring-[#EFEFEE]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEFEE] pb-3.5">
            <div>
              <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0E100F]">
                15-step optimization checklist
              </h2>
              <p className="mt-0.5 text-[12.5px] text-[#878C89]">
                {audited
                  ? "Check off each item as you update your profile."
                  : "Run an audit on the left to activate your checklist."}
              </p>
            </div>
            <span className="rounded-[6px] bg-[#F4F4F5] px-2 py-0.5 text-[12px] font-medium tabular-nums text-[#4A4F4C]">
              {completedCount} / {LINKEDIN_STEPS.length}
            </span>
          </div>

          <div className="divide-y divide-[#EFEFEE]">
            {LINKEDIN_STEPS.map((s, i) => {
              const checked = audited && done[i];
              return (
                <label
                  key={s}
                  className={cn(
                    "flex items-center gap-3 py-3 text-[13.5px] transition-colors",
                    audited ? "cursor-pointer" : "cursor-default opacity-75"
                  )}
                >
                  <Checkbox
                    checked={checked}
                    disabled={!audited}
                    onCheckedChange={(b) => {
                      if (!audited) return;
                      setDone(done.map((x, j) => (j === i ? !!b : x)));
                    }}
                  />
                  <span className="w-5 shrink-0 text-right text-[12px] tabular-nums text-[#878C89]">
                    {i + 1}.
                  </span>
                  <span
                    className={cn(
                      "min-w-0 flex-1",
                      checked ? "text-[#878C89] line-through" : "text-[#0E100F]"
                    )}
                  >
                    {s}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    </PageCanvas>
  );
}