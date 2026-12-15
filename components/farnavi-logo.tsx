"use client";
import React from "react";
import { cn } from "@/lib/utils";

export function FarnaviMonogram({
  className = "h-8 w-auto",
  alt = "Farnavi",
}: {
  className?: string;
  alt?: string;
}) {
  return (
    <img
      src="/brand/farnavi-mark.png"
      alt={alt}
      width={300}
      height={384}
      decoding="async"
      draggable={false}
      className={cn("inline-block shrink-0 object-contain select-none", className)}
    />
  );
}

export function FarnaviLogo({
  collapsed = false,
  variant,
  size = "md",
  tone = "dark",
  className,
}: {
  collapsed?: boolean;
  variant?: "full" | "mark" | "horizontal";
  size?: "sm" | "md" | "lg";
  tone?: "dark" | "light";
  className?: string;
}) {
  const mode = collapsed ? "mark" : (variant ?? "full");

  if (mode === "mark") {
    const hClass = size === "sm" ? "h-6" : size === "lg" ? "h-12" : "h-8";
    return <FarnaviMonogram className={cn(hClass, "w-auto", className)} />;
  }

  if (mode === "horizontal") {
    const markH = size === "sm" ? "h-[24px] sm:h-[28px]" : size === "lg" ? "h-[36px]" : "h-[30px]";
    const wordH = size === "sm" ? "h-[12px] sm:h-[14px]" : size === "lg" ? "h-[18px]" : "h-[15px]";
    return (
      <span className={cn("inline-flex items-center gap-2 select-none", className)}>
        <FarnaviMonogram alt="" className={cn(markH, "w-auto")} />
        <img
          src="/brand/farnavi-wordmark.png"
          alt="FARNAVI"
          width={834}
          height={128}
          decoding="async"
          draggable={false}
          className={cn(wordH, "w-auto shrink-0 object-contain translate-y-[0.5px]")}
        />
      </span>
    );
  }

  const fullSrc =
    tone === "light"
      ? "/brand/farnavi-logo-full-light.png"
      : "/brand/farnavi-logo-full.png";
  const fullH = size === "sm" ? "h-12" : size === "lg" ? "h-20" : "h-14";

  return (
    <img
      src={fullSrc}
      alt="FARNAVI"
      width={662}
      height={560}
      decoding="async"
      draggable={false}
      className={cn("inline-block w-auto shrink-0 object-contain select-none", fullH, className)}
    />
  );
}