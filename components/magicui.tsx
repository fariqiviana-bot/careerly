"use client";
import React, { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

/* SSR-safe media query hook for prefers-reduced-motion */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(REDUCED_MOTION_QUERY);
    setReduced(mq.matches);
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
    mq.addListener(onChange);
    return () => mq.removeListener(onChange);
  }, []);

  return reduced;
}

/* MagicCard ? spotlight follows cursor (Magic UI / 21st.dev style) */
export function MagicCard({ className, children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  return (
    <div
      ref={ref}
      onMouseMove={(e) => {
        const r = ref.current!.getBoundingClientRect();
        setPos({ x: e.clientX - r.left, y: e.clientY - r.top });
      }}
      className={cn("group relative overflow-hidden rounded-2xl border border-border bg-card", className)}
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100 motion-reduce:hidden"
        style={{ background: `radial-gradient(320px circle at ${pos.x}px ${pos.y}px, rgba(230,181,161,.28), transparent 65%)` }}
      />
      {children}
    </div>
  );
}

/* SubtleHoverCard ? single-border discipline with calm hover elevation */
export function SubtleHoverCard({
  className,
  children,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn("ui-hover-card", className)} {...props}>
      {children}
    </div>
  );
}

/* ScrollReveal ? subtle 12px once-only fade-up, SSR-safe, reduced-motion compliant */
export function ScrollReveal({
  children,
  className,
  delayMs = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delayMs?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [phase, setPhase] = useState<"idle" | "pending" | "visible">("idle");

  useEffect(() => {
    const prefersReduced =
      reducedMotion ||
      (typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia(REDUCED_MOTION_QUERY).matches);

    if (prefersReduced || typeof IntersectionObserver === "undefined") {
      setPhase("visible");
      return;
    }

    const el = ref.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    if (rect.top < window.innerHeight * 0.96 && rect.bottom > 0) {
      setPhase("visible");
      return;
    }

    setPhase("pending");
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setPhase("visible");
        io.disconnect();
      },
      { threshold: 0.08 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [reducedMotion]);

  const effectiveDelay = reducedMotion || phase !== "visible" ? 0 : delayMs;

  return (
    <div
      ref={ref}
      className={cn(
        "ui-reveal",
        phase === "pending" && !reducedMotion && "ui-reveal-pending",
        (phase === "visible" || reducedMotion) && "ui-reveal-visible",
        className
      )}
      style={effectiveDelay > 0 ? { transitionDelay: `${effectiveDelay}ms` } : undefined}
    >
      {children}
    </div>
  );
}

/* AnimatedTabIndicator ? calm active underline/pill indicator with reduced-motion fallback */
export function AnimatedTabIndicator({ className }: { className?: string }) {
  return <span aria-hidden="true" className={cn("ui-tab-indicator", className)} />;
}

/* NumberTicker ? count-up on view; shows final value immediately under reduced motion */
export function NumberTicker({ value, className }: { value: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const reducedMotion = usePrefersReducedMotion();
  const [n, setN] = useState(0);

  useEffect(() => {
    const prefersReduced =
      reducedMotion ||
      (typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia(REDUCED_MOTION_QUERY).matches);

    if (prefersReduced || typeof IntersectionObserver === "undefined") {
      setN(value);
      return;
    }

    const el = ref.current;
    if (!el) return;

    let rafId = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      const t0 = performance.now();
      const tick = (t: number) => {
        const p = Math.min(1, (t - t0) / 900);
        setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
        if (p < 1) rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
      io.disconnect();
    });
    io.observe(el);
    return () => {
      io.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [value, reducedMotion]);

  return <span ref={ref} className={cn("ui-tnum tabular-nums", className)}>{reducedMotion ? value : n}</span>;
}

export function BorderBeam() { return <span className="border-beam" aria-hidden />; }
export function AnimatedGradientText({ children, className }: { children: React.ReactNode; className?: string }) {
  return <span className={cn("animated-gradient-text", className)}>{children}</span>;
}
