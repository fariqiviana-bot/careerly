"use client";

import React, { useEffect, useState } from "react";

export default function DashboardLoading() {
  const [visible, setVisible] = useState(false);

  // Gallery 9 rule: show skeleton only after 300ms so fast loads never flash
  useEffect(() => {
    const t = window.setTimeout(() => setVisible(true), 300);
    return () => window.clearTimeout(t);
  }, []);

  if (!visible) return <div className="min-h-[60vh]" aria-busy="true" />;

  return (
    <div
      className="flex flex-col gap-[var(--app-gap)]"
      role="status"
      aria-live="polite"
      aria-label="Loading dashboard"
    >
      {/* Hero Island Skeleton */}
      <div className="app-sec app-sk-hero">
        <div className="app-sk-bar" style={{ width: "26%", height: "11px" }} />
        <div className="app-sk-bar mt-3" style={{ width: "44%", height: "28px" }} />
        <div className="app-sk-bar mt-5" style={{ width: "100%", height: "44px", borderRadius: "14px" }} />
        <div className="mt-4 flex gap-2">
          <div className="app-sk-bar" style={{ width: "92px", height: "26px", borderRadius: "9px" }} />
          <div className="app-sk-bar" style={{ width: "108px", height: "26px", borderRadius: "9px" }} />
          <div className="app-sk-bar" style={{ width: "96px", height: "26px", borderRadius: "9px" }} />
        </div>
      </div>

      {/* Progress + Recent Docs Skeleton */}
      <div className="app-sec">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="app-sk-cell">
              <div className="app-sk-bar" style={{ width: "62%", height: "11px" }} />
              <div className="app-sk-bar mt-3" style={{ width: "38%", height: "22px" }} />
              <div className="app-sk-bar mt-2.5" style={{ width: "54%", height: "10px" }} />
            </div>
          ))}
        </div>
        <div className="mt-5 grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex flex-col gap-2">
              <div className="app-sk-bar" style={{ width: "100%", height: "168px", borderRadius: "14px" }} />
              <div className="app-sk-bar" style={{ width: "68%", height: "12px" }} />
              <div className="app-sk-bar" style={{ width: "48%", height: "10px" }} />
            </div>
          ))}
        </div>
      </div>

      {/* Bottom Duo Skeleton */}
      <div className="app-duo">
        <div className="app-sec flex flex-col gap-3">
          <div className="app-sk-bar" style={{ width: "34%", height: "18px" }} />
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-3 py-1">
              <div className="app-sk-bar shrink-0" style={{ width: "40px", height: "40px", borderRadius: "11px" }} />
              <div className="flex-1">
                <div className="app-sk-bar" style={{ width: "55%", height: "12px" }} />
                <div className="app-sk-bar mt-2" style={{ width: "78%", height: "10px" }} />
              </div>
            </div>
          ))}
        </div>
        <div className="app-sec flex flex-col gap-3">
          <div className="app-sk-bar" style={{ width: "32%", height: "18px" }} />
          <div className="grid grid-cols-7 gap-1">
            {[0, 1, 2, 3, 4, 5, 6].map((i) => (
              <div key={i} className="app-sk-bar" style={{ width: "100%", height: "54px", borderRadius: "12px" }} />
            ))}
          </div>
          <div className="app-sk-bar mt-2" style={{ width: "86%", height: "12px" }} />
          <div className="app-sk-bar" style={{ width: "64%", height: "10px" }} />
        </div>
      </div>
    </div>
  );
}