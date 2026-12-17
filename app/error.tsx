"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Leaf } from "lucide-react";

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [countdown, setCountdown] = useState(30);
  const [stamp, setStamp] = useState("");

  useEffect(() => {
    console.error("[farnavi:route-error]", error?.digest || error?.name || "unexpected_error");
    const now = new Date();
    setStamp(
      `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`
    );
  }, [error]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          window.clearInterval(id);
          reset();
          return 0;
        }
        return c - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [reset]);

  const refCode = error?.digest ? error.digest.slice(0, 8).toUpperCase() : "SRV-503";

  return (
    <div className="app-v5 flex min-h-[78vh] items-center justify-center px-4 py-12">
      <div className="app-sec flex w-full max-w-md flex-col items-center text-center">
        <Leaf
          strokeWidth={1.5}
          className="h-12 w-12 text-[var(--app-sage-600)]"
          aria-hidden="true"
        />
        <h1 className="app-serif mt-4 text-[24px] font-normal leading-tight text-[var(--app-ink)]">
          Farnavi isn&apos;t loading right now
        </h1>
        <p className="mt-2 max-w-[320px] text-[13px] leading-relaxed text-[var(--app-ink-3)]">
          This is on our side, not yours. Your documents are safe. We&apos;ll try again in{" "}
          {countdown} s.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            onClick={() => reset()}
            className="app-btn-primary app-focus inline-flex h-9 cursor-pointer items-center px-4 text-[13px]"
          >
            Try again
          </button>
          <Link
            href="/help"
            className="app-btn-secondary app-focus inline-flex h-9 items-center px-4 text-[13px]"
          >
            Status page
          </Link>
        </div>

        <p className="app-mono mt-5 text-[11px] text-[var(--app-ink-3)]">
          Error 503 · ref {refCode}
          {stamp ? ` · ${stamp}` : ""}
        </p>
      </div>
    </div>
  );
}