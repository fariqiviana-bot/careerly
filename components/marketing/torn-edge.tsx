"use client";

import React, { useMemo } from "react";
import { cn } from "@/lib/utils";

function createSeededRandom(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildPercentagePolygon(variant: "hero" | "footer") {
  const isHero = variant === "hero";
  const r = createSeededRandom(isHero ? 7 : 13);
  const steps = 140;
  const mainPts: string[] = [];
  const fringePts: string[] = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const xPct = (t * 100).toFixed(2);
    let yRatio: number;

    if (isHero) {
      // Dips down behind the center studio window, rises smoothly on left (CV stack) and right (sapling & pages)
      const rawY =
        835 +
        118 * Math.sin(t * Math.PI) -
        210 * Math.exp(-Math.pow((t - 0.085) / 0.115, 2)) -
        255 * Math.exp(-Math.pow((t - 0.91) / 0.115, 2)) +
        30 * Math.sin(t * 19) +
        (r() - 0.5) * 18;
      yRatio = Math.max(0.45, Math.min(0.88, rawY / 1180));
    } else {
      const rawY =
        380 +
        45 * Math.sin(t * Math.PI * 2.2 + 1) +
        40 * Math.exp(-Math.pow((t - 0.5) / 0.14, 2)) +
        22 * Math.sin(t * 23) -
        70 * Math.exp(-Math.pow((t - 0.1) / 0.07, 2)) -
        230 * Math.exp(-Math.pow((t - 0.85) / 0.09, 2)) +
        (r() - 0.5) * 18;
      yRatio = Math.max(0.18, Math.min(0.72, rawY / 760));
    }

    const yPct = (yRatio * 100).toFixed(2);
    const fringeOffset = (isHero ? 0.65 : 0.9) + (i % 3) * 0.22;
    const fPct = Math.min(99.5, yRatio * 100 + fringeOffset).toFixed(2);
    mainPts.push(`${xPct}% ${yPct}%`);
    fringePts.push(`${xPct}% ${fPct}%`);
  }

  return {
    mainClip: `polygon(0% 0%, ${mainPts.join(", ")}, 100% 0%)`,
    fringeClip: `polygon(0% 0%, ${fringePts.join(", ")}, 100% 0%)`,
  };
}

export function TornLayer({
  variant,
  topClassName,
  topStyle,
  children,
}: {
  variant: "hero" | "footer";
  topClassName?: string;
  topStyle?: React.CSSProperties;
  children?: React.ReactNode;
}) {
  const { mainClip, fringeClip } = useMemo(() => buildPercentagePolygon(variant), [variant]);

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none hidden md:block absolute inset-0 z-[1]"
        style={{
          background: "#FBF7EE",
          clipPath: fringeClip,
          filter: "drop-shadow(0 6px 10px rgba(30,45,35,0.22))",
        }}
      />

      <div
        aria-hidden="true"
        className={cn("pointer-events-none absolute inset-0 z-[2] overflow-hidden", topClassName)}
        style={{
          ...topStyle,
          clipPath: mainClip,
        }}
      >
        {children}
      </div>
    </>
  );
}