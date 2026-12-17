import React from "react";
import "@fontsource/fraunces/300.css";
import "@fontsource/fraunces/400.css";
import "@fontsource/fraunces/500.css";
import "@fontsource/fraunces/300-italic.css";
import "@fontsource/fraunces/400-italic.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@/app/farnavi-ds.css";

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="fnv-ds min-h-screen overflow-x-clip bg-[var(--fnv-ivory)] text-[var(--fnv-ink)]">
      {children}
    </div>
  );
}