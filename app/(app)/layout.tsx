import "@/app/farnavi-ds.css";
import { AppShell } from "@/components/app-shell";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="fnv-ds app-v5 min-h-screen">
      <AppShell>{children}</AppShell>
    </div>
  );
}