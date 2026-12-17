"use client";
import React, { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageCanvas, PageHeader, Field } from "@/components/shared";
import { DollarSign } from "lucide-react";

export default function Tools() {
  const [salary, setSalary] = useState({ title: "", location: "", base: "" });
  const [estimate, setEstimate] = useState(false);

  const handleAnalyze = (e: React.FormEvent) => {
    e.preventDefault();
    if (!salary.title.trim()) return;
    setEstimate(true);
  };

  return (
    <PageCanvas>
      <PageHeader
        title="Salary Insights"
        sub="Benchmark your compensation offer against real market ranges."
      />

      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2">
        {/* Left: Offer Form */}
        <form
          onSubmit={handleAnalyze}
          className="rounded-[16px] bg-white p-5 ring-1 ring-[#EFEFEE] sm:p-6"
        >
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-[#0E100F]">
            Offer details
          </h2>
          <p className="mt-1 text-[13px] text-[#878C89]">
            Enter the role, market, and annual base salary to evaluate your offer.
          </p>

          <div className="mt-5 space-y-4">
            <Field label="Job title" required>
              <Input
                value={salary.title}
                onChange={(e) => setSalary({ ...salary, title: e.target.value })}
                placeholder="e.g. Senior Product Designer"
              />
            </Field>
            <Field label="Location">
              <Input
                value={salary.location}
                onChange={(e) => setSalary({ ...salary, location: e.target.value })}
                placeholder="e.g. Berlin / Remote (US)"
              />
            </Field>
            <Field label="Base salary (annual)">
              <Input
                value={salary.base}
                onChange={(e) => setSalary({ ...salary, base: e.target.value })}
                placeholder="$85,000"
              />
            </Field>
            <Button
              type="submit"
              className="h-9 w-full bg-[#17432F] text-white hover:bg-[#113525]"
              disabled={!salary.title.trim()}
            >
              Analyze offer
            </Button>
          </div>
        </form>

        {/* Right: Result Panel (#F7F8F6 empty state & result surface) */}
        <div className="rounded-[16px] bg-[#F7F8F6] p-5 ring-1 ring-[#EFEFEE] sm:p-6">
          {estimate ? (
            <div>
              <div className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[#878C89]">
                Market estimate
              </div>
              <div className="v5-num mt-2 text-[34px] leading-none font-normal text-[#0E100F]">
                $78k &ndash; $104k
              </div>
              <p className="mt-2 text-[13px] text-[#4A4F4C]">
                Median <strong className="font-semibold text-[#0E100F]">$91k</strong> for{" "}
                {salary.title}
                {salary.location ? ` in ${salary.location}` : ""} &middot; based on 1,240 data
                points
              </p>

              <div className="relative mt-6 h-2.5 rounded-full bg-[#E7E7E6]">
                <div className="absolute left-[20%] right-[20%] h-2.5 rounded-full bg-[#C3D8CA]" />
                <div className="absolute left-[46%] top-1/2 h-5 w-1 -translate-y-1/2 rounded-full bg-[#22704C]" />
              </div>
              <div className="mt-2 flex justify-between text-[11.5px] tabular-nums text-[#878C89]">
                <span>$60k</span>
                <span className="font-medium text-[#22704C]">Your offer</span>
                <span>$120k</span>
              </div>

              <p className="mt-5 rounded-[12px] bg-[#EDF4EF] p-3.5 text-[13px] leading-relaxed text-[#4A4F4C] ring-1 ring-[#C3D8CA]/70">
                Your offer sits near the median. Negotiating to{" "}
                <strong className="font-semibold text-[#0E100F]">$95k</strong> is realistic given
                comparable seniority and scope.
              </p>
            </div>
          ) : (
            <div className="flex min-h-[280px] flex-col items-center justify-center gap-2.5 text-center">
              <div className="flex h-10 w-10 items-center justify-center rounded-[11px] bg-white text-[#22704C] ring-1 ring-[#EFEFEE]">
                <DollarSign strokeWidth={1.5} className="h-5 w-5" />
              </div>
              <p className="max-w-xs text-[13.5px] text-[#878C89]">
                Fill in the offer details to see your market range.
              </p>
            </div>
          )}
        </div>
      </div>
    </PageCanvas>
  );
}