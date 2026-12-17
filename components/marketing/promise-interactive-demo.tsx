"use client";

import React, { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * 10-second interactive looping demo for "The Farnavi promise" (Section 5).
 * Phases:
 *  0 (0.0s - 1.8s): Initial state — Job Post + Sara Navid resume
 *  1 (1.8s - 2.5s): Kubernetes chip approaches Skills row
 *  2 (2.5s - 4.2s): Kubernetes rejected ("Not added · not in your experience")
 *  3 (4.2s - 6.2s): Figma & Design systems reordered to front ("✓ Moved to the top")
 *  4 (6.2s - 7.8s): Sage Suggests card slides in with Accept / Edit / Skip
 *  5 (7.8s - 10.0s): Accept pressed -> approved bullet inserted into Experience
 */
type DemoPhase = 0 | 1 | 2 | 3 | 4 | 5;

export function PromiseInteractiveDemo() {
  const [phase, setPhase] = useState<DemoPhase>(0);
  const [manualOverride, setManualOverride] = useState<boolean>(false);

  useEffect(() => {
    const mqReduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (mqReduced.matches) {
      setPhase(5);
      return;
    }

    let timers: number[] = [];
    let cancelled = false;

    const scheduleCycle = () => {
      if (cancelled) return;
      setPhase(0);
      timers = [
        window.setTimeout(() => !cancelled && setPhase(1), 1800),
        window.setTimeout(() => !cancelled && setPhase(2), 2500),
        window.setTimeout(() => !cancelled && setPhase(3), 4300),
        window.setTimeout(() => !cancelled && setPhase(4), 6200),
        window.setTimeout(() => !cancelled && setPhase(5), 7800),
        window.setTimeout(() => {
          if (!cancelled) scheduleCycle();
        }, 10000),
      ];
    };

    if (!manualOverride) {
      scheduleCycle();
    }

    return () => {
      cancelled = true;
      timers.forEach((t) => window.clearTimeout(t));
    };
  }, [manualOverride]);

  const handleManualAction = (nextPhase: DemoPhase) => {
    setManualOverride(true);
    setPhase(nextPhase);
    window.setTimeout(() => {
      setManualOverride(false);
    }, 3200);
  };

  const k8sFlying = phase === 1;
  const k8sRejected = phase === 2;
  const skillsReordered = phase >= 3;
  const sageVisible = phase >= 4;
  const accepted = phase === 5;

  const skillsOrder = skillsReordered
    ? [
        { label: "Figma", matched: true },
        { label: "Design systems", matched: true },
        { label: "Prototyping", matched: false },
        { label: "User research", matched: false },
      ]
    : [
        { label: "Prototyping", matched: false },
        { label: "User research", matched: false },
        { label: "Figma", matched: false },
        { label: "Design systems", matched: false },
      ];

  return (
    <div className="relative mx-auto w-full max-w-[600px] select-none">
      {/* Main interactive stage: stacked cleanly on <640px, layered editorial overlap on sm+ */}
      <div className="relative flex flex-col gap-3 sm:block sm:min-h-[452px]">
        {/* 1. Floating Job Post Card (top-left on desktop, top on mobile) */}
        <div className="relative z-20 w-full sm:absolute sm:left-0 sm:top-6 sm:w-[218px] rounded-[16px] border border-white/90 bg-[#FFFDF8] p-3.5 sm:p-4 text-[#1D2A22] shadow-[0_20px_44px_-24px_rgba(60,55,40,0.34)]">
          <div className="fnv-mono text-[9px] tracking-[0.08em] text-[#4A5A4F]">
            THE JOB POST ASKS FOR
          </div>
          <div className="mt-1.5 text-[13.5px] font-semibold leading-snug text-[#1D2A22]">
            Senior Product Designer
          </div>
          <div className="text-[11px] text-[#4A5A4F]">Spotify · Stockholm</div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <span
              className={cn(
                "rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors duration-300",
                skillsReordered
                  ? "bg-[#E6EFE7] text-[#2E4636] ring-1 ring-[#56705A]/30"
                  : "bg-[#F3EFE6] text-[#4A5A4F]"
              )}
            >
              Figma
            </span>
            <span
              className={cn(
                "rounded-full px-2.5 py-0.5 text-[11px] font-medium transition-colors duration-300",
                skillsReordered
                  ? "bg-[#E6EFE7] text-[#2E4636] ring-1 ring-[#56705A]/30"
                  : "bg-[#F3EFE6] text-[#4A5A4F]"
              )}
            >
              Design systems
            </span>
            <span
              className={cn(
                "rounded-full border border-dashed border-[rgba(192,127,134,0.55)] bg-[#FBEDEE] px-2.5 py-0.5 text-[11px] font-medium text-[#9A5560] transition-all duration-300",
                k8sFlying && "scale-95 opacity-60",
                k8sRejected && "ring-2 ring-[#E2A3A2]/60"
              )}
            >
              Kubernetes
            </span>
          </div>
        </div>

        {/* 2. Clean Resume Paper Card (right on desktop, middle on mobile — NO bookmark/ribbon mark) */}
        <div className="relative z-10 w-full sm:ml-[188px] sm:w-[calc(100%-188px)] rounded-[18px] border border-white/90 bg-[#FFFDF8] p-5 sm:p-6 text-[#1D2A22] shadow-[0_32px_68px_-32px_rgba(60,55,40,0.32)]">
          {/* Header */}
          <div className="border-b border-[#EAE4D8] pb-3">
            <div className="fnv-serif text-[22px] sm:text-[24px] leading-tight text-[#1D2A22]">
              Sara Navid
            </div>
            <div className="mt-0.5 text-[11.5px] font-medium text-[#4A5A4F]">
              Product Designer
            </div>
            <div className="text-[10.5px] text-[#7A847D]">
              Stockholm · sara.navid@gmail.com
            </div>
          </div>

          {/* Summary */}
          <div className="mt-3">
            <div className="fnv-mono text-[8.5px] tracking-[0.09em] text-[#56705A]">
              SUMMARY
            </div>
            <p className="mt-1 text-[11.5px] leading-[1.48] text-[#4A5A4F]">
              Product designer with 6 years in consumer apps. Builds design systems and works
              closely with engineering.
            </p>
          </div>

          {/* Skills with live reorder + Kubernetes bounce-rejection */}
          <div className="relative mt-3.5">
            <div className="flex items-center justify-between">
              <span className="fnv-mono text-[8.5px] tracking-[0.09em] text-[#56705A]">
                SKILLS
              </span>
              {/* Flying Kubernetes chip entering then bouncing back */}
              <span
                aria-hidden="true"
                className={cn(
                  "pointer-events-none rounded-full border border-dashed border-[rgba(192,127,134,0.65)] bg-[#FBEDEE] px-2 py-0.5 text-[10px] font-medium text-[#9A5560] transition-all duration-500",
                  k8sFlying
                    ? "opacity-100 translate-x-0 translate-y-0 scale-100"
                    : "opacity-0 -translate-x-8 -translate-y-2 scale-90"
                )}
              >
                Kubernetes
              </span>
            </div>

            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {skillsOrder.map((skill) => (
                <span
                  key={skill.label}
                  className={cn(
                    "rounded-full px-2.5 py-0.5 text-[10.5px] font-medium transition-all duration-500",
                    skill.matched
                      ? "bg-[#E6EFE7] text-[#2E4636] ring-1 ring-[#56705A]/30 shadow-[0_2px_8px_-4px_rgba(46,70,54,0.3)]"
                      : "bg-[#F4F0E8] text-[#4A5A4F]"
                  )}
                >
                  {skill.label}
                </span>
              ))}
            </div>

            {/* Live status bar directly under Skills */}
            <div className="mt-2 min-h-[22px] flex items-center">
              {k8sRejected && (
                <div className="inline-flex flex-wrap items-center gap-1.5 text-[10.5px] animate-in fade-in slide-in-from-top-1 duration-300">
                  <span className="rounded-full border border-dashed border-[rgba(192,127,134,0.55)] bg-[#FBEDEE] px-2 py-0.5 text-[10px] font-medium text-[#9A5560] line-through decoration-[#9A5560]/70">
                    Kubernetes
                  </span>
                  <span className="rounded-full border border-dashed border-[rgba(192,127,134,0.55)] bg-[#FBEDEE] px-2 py-0.5 text-[10px] font-semibold text-[#9A5560]">
                    Not added
                  </span>
                  <span className="text-[#4A5A4F]">not in your experience</span>
                </div>
              )}

              {skillsReordered && (
                <div className="inline-flex items-center gap-1.5 text-[10.5px] font-medium text-[#2E4636] animate-in fade-in duration-300">
                  <span className="inline-grid h-4 w-4 place-items-center rounded-full bg-[#E6EFE7] text-[10px] text-[#2E4636]">
                    ✓
                  </span>
                  <span>Moved to the top</span>
                </div>
              )}
            </div>
          </div>

          {/* Experience */}
          <div className="mt-3 border-t border-[#EAE4D8] pt-3">
            <div className="fnv-mono text-[8.5px] tracking-[0.09em] text-[#56705A]">
              EXPERIENCE
            </div>

            <div className="mt-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[12px] font-semibold text-[#1D2A22]">
                  Senior Designer
                </span>
                <span className="text-[10px] text-[#7A847D]">2021 – Now</span>
              </div>
              <div className="text-[10.5px] text-[#7A847D]">Spotify · Stockholm</div>

              <ul className="mt-1.5 space-y-1 text-[11px] leading-[1.45] text-[#4A5A4F]">
                <li>• Led the checkout redesign used by 6 squads.</li>

                {/* Approved tailored bullet smoothly expands when Accepted */}
                <li
                  className={cn(
                    "overflow-hidden transition-all duration-500 ease-out",
                    accepted ? "max-h-20 opacity-100" : "max-h-0 opacity-0"
                  )}
                >
                  <div className="my-0.5 rounded-[8px] border border-[#56705A]/25 bg-[#EAF2EB] px-2 py-1 text-[11px] font-medium text-[#1D2A22]">
                    • Partnered with developers on the design-to-code handoff.
                  </div>
                </li>

                <li>• Built the WCAG-AA component library.</li>
                <li>• Mentored 3 junior designers.</li>
              </ul>
            </div>

            <div className="mt-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[12px] font-semibold text-[#1D2A22]">
                  Product Designer
                </span>
                <span className="text-[10px] text-[#7A847D]">2018 – 2021</span>
              </div>
              <div className="text-[10.5px] text-[#7A847D]">Spotify · Stockholm</div>
              <ul className="mt-1 space-y-1 text-[11px] leading-[1.45] text-[#4A5A4F]">
                <li>• Shipped onboarding experiments for 2 markets.</li>
              </ul>
            </div>
          </div>
        </div>

        {/* 3. Floating Sage Suggests Card (bottom-left on desktop, bottom on mobile) */}
        <div
          className={cn(
            "relative z-30 w-full sm:absolute sm:left-0 sm:bottom-3 sm:w-[238px] rounded-[16px] border border-white/90 bg-[#FFFDF8] p-3.5 sm:p-4 text-[#1D2A22] shadow-[0_22px_48px_-22px_rgba(46,70,54,0.34)] transition-all duration-500",
            sageVisible
              ? "opacity-100 translate-y-0"
              : "opacity-0 translate-y-3 pointer-events-none"
          )}
        >
          <div className="flex items-center gap-1.5 fnv-mono text-[9.5px] tracking-[0.07em] text-[#2E4636]">
            <span>✦</span>
            <span>SAGE SUGGESTS</span>
          </div>
          <p className="mt-1.5 text-[11.5px] leading-[1.48] text-[#4A5A4F]">
            Mention your real work with developers on design-to-code handoff instead.
          </p>
          <div className="mt-3 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleManualAction(5)}
              className={cn(
                "rounded-full px-3 py-1 text-[11px] font-semibold transition-all duration-200 cursor-pointer",
                accepted
                  ? "bg-[#2E4636] text-[#FFFDF8] scale-95 ring-2 ring-[#56705A]/40"
                  : "bg-[#2E4636] text-[#FFFDF8] hover:bg-[#23372A]"
              )}
            >
              {accepted ? "✓ Accepted" : "Accept"}
            </button>
            <button
              type="button"
              onClick={() => handleManualAction(4)}
              className="rounded-full bg-[#F1ECE2] px-2.5 py-1 text-[11px] font-medium text-[#1D2A22] transition hover:bg-[#E7E0D3] cursor-pointer"
            >
              Edit
            </button>
            <button
              type="button"
              onClick={() => handleManualAction(3)}
              className="rounded-full bg-[#F1ECE2] px-2.5 py-1 text-[11px] font-medium text-[#4A5A4F] transition hover:bg-[#E7E0D3] cursor-pointer"
            >
              Skip
            </button>
          </div>
        </div>
      </div>

      {/* Footer note below demo */}
      <div className="mt-3.5 text-center sm:text-right text-[12px] font-medium text-[#4A5A4F]">
        • Nothing changes until you approve it
      </div>
    </div>
  );
}