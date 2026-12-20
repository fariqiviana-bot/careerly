"use client";
import React, { useEffect, useState } from "react";
import { toast } from "sonner";
import { useStore } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { PageCanvas, PageHeader, ResponsiveModal, Field, ScoreRing } from "@/components/shared";
import {
  apiDeleteAccount,
  apiForgotPassword,
  apiLogoutAll,
  apiRequestVerifyEmail,
} from "@/lib/api/workspace-client";
import {
  Plus,
  Trash2,
  Chrome,
  Linkedin,
  Smartphone,
  Sparkles,
  Lock,
  Globe,
  Download,
  User,
  Briefcase,
  SlidersHorizontal,
  Bell,
  Shield,
  Blocks,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { McpSettingsCard } from "@/components/studio/mcp-settings-card";

type SettingsSection =
  | "profile"
  | "career"
  | "autofill"
  | "preferences"
  | "account"
  | "integrations";

const NAV_ITEMS: { id: SettingsSection; label: string; icon: React.ComponentType<any> }[] = [
  { id: "profile", label: "Profile", icon: User },
  { id: "career", label: "Career profile", icon: Briefcase },
  { id: "autofill", label: "Autofill", icon: SlidersHorizontal },
  { id: "preferences", label: "Preferences", icon: Bell },
  { id: "account", label: "Account", icon: Shield },
  { id: "integrations", label: "Integrations", icon: Blocks },
];

function Row({
  title,
  desc,
  children,
}: {
  title: string;
  desc?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div className="min-w-[200px]">
        <div className="text-[13.5px] font-medium text-[#0E100F]">{title}</div>
        {desc && <div className="mt-0.5 text-[12px] text-[#878C89]">{desc}</div>}
      </div>
      {children}
    </div>
  );
}

function getInitials(name: string): string {
  const parts = String(name || "FN").trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (parts[0] || "FN").slice(0, 2).toUpperCase();
}

export default function Settings() {
  const { user, setUser } = useStore();
  const [section, setSection] = useState<SettingsSection>("profile");
  const [name, setName] = useState(user.name);
  const [del, setDel] = useState(false);
  const [delText, setDelText] = useState("");
  const [delPassword, setDelPassword] = useState("");
  const [busyAction, setBusyAction] = useState(false);
  const [qa, setQa] = useState<{ q: string; a: string }[]>([]);
  const [prefs, setPrefs] = useState({ matches: true, ats: true, activity: true, news: false });

  useEffect(() => {
    setName(user.name);
  }, [user.name]);

  const handleExportData = async () => {
    setBusyAction(true);
    try {
      const res = await fetch("/api/account/export", { cache: "no-store" });
      if (!res.ok) throw new Error("Could not export account data");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `farnavi-data-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      toast.success("Account data export downloaded.");
    } catch (err: any) {
      toast.error(err?.message || "Export failed");
    } finally {
      setBusyAction(false);
    }
  };

  const handleLogoutAll = async () => {
    setBusyAction(true);
    try {
      await apiLogoutAll();
      toast.success("Signed out of all devices.");
      window.location.assign("/login");
    } catch (err: any) {
      toast.error(err?.message || "Failed to revoke sessions");
      setBusyAction(false);
    }
  };

  const handleDeleteAccount = async () => {
    setBusyAction(true);
    try {
      await apiDeleteAccount(delText, delPassword || undefined);
      try {
        localStorage.removeItem("farnavi_store_v36");
      } catch {}
      toast.success("Account permanently deleted.");
      window.location.assign("/login");
    } catch (err: any) {
      toast.error(err?.message || "Account deletion failed");
      setBusyAction(false);
    }
  };

  return (
    <PageCanvas>
      <PageHeader
        title="Settings"
        sub="Profile, career data, autofill, and account — everything in one place."
      />

      <div className="flex flex-col gap-6 md:flex-row md:items-start">
        {/* Left Vertical Nav List (active = #F1F2F0 + sage icon) */}
        <nav
          aria-label="Settings sections"
          className="flex shrink-0 gap-1 overflow-x-auto pb-1 scrollbar-thin md:w-[220px] md:flex-col md:overflow-visible md:pb-0"
        >
          {NAV_ITEMS.map((item) => {
            const active = section === item.id;
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => setSection(item.id)}
                className={cn(
                  "flex shrink-0 cursor-pointer items-center gap-2.5 rounded-[10px] px-3 py-2 text-left text-[13.5px] transition-colors",
                  active
                    ? "bg-[#F1F2F0] font-semibold text-[#0E100F]"
                    : "font-medium text-[#4A4F4C] hover:bg-[#F7F8F6] hover:text-[#0E100F]"
                )}
              >
                <Icon
                  strokeWidth={1.5}
                  className={cn(
                    "h-4 w-4 shrink-0",
                    active ? "text-[#22704C]" : "text-[#878C89]"
                  )}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Form Surface */}
        <div className="min-w-0 flex-1">
          {section === "profile" && (
            <div className="rounded-[16px] bg-[#F7F8F6] p-5 ring-1 ring-[#EFEFEE] sm:p-6">
              <div className="flex items-center gap-4 border-b border-[#EFEFEE] pb-5">
                <Avatar className="h-14 w-14">
                  <AvatarFallback className="bg-white text-[17px] font-semibold text-[#0E100F] ring-1 ring-[#E7E7E6]">
                    {getInitials(user.name)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <div className="truncate text-[15px] font-semibold text-[#0E100F]">
                    {user.name}
                  </div>
                  <div className="truncate text-[13px] text-[#878C89]">{user.email}</div>
                  <span className="mt-1.5 inline-flex items-center rounded-[6px] bg-white px-2 py-0.5 text-[11px] font-medium capitalize text-[#4A4F4C] ring-1 ring-[#EFEFEE]">
                    {user.plan} plan
                  </span>
                </div>
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <Field label="Full name">
                  <Input value={name} onChange={(e) => setName(e.target.value)} />
                </Field>
                <Field label="Target role">
                  <Input
                    value={user.target}
                    onChange={(e) => setUser({ target: e.target.value })}
                  />
                </Field>
                <Field label="Phone">
                  <Input placeholder="+1 (555) 000-0000" />
                </Field>
                <Field label="Location">
                  <Input placeholder="City, Country" />
                </Field>
              </div>

              <div className="mt-6 flex justify-start">
                <Button
                  className="h-9 bg-[#17432F] text-white hover:bg-[#113525]"
                  onClick={() => {
                    setUser({ name });
                    toast.success("Profile saved");
                  }}
                >
                  Save changes
                </Button>
              </div>
            </div>
          )}

          {section === "career" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-5 rounded-[16px] bg-[#F7F8F6] p-5 ring-1 ring-[#EFEFEE] sm:p-6">
                <ScoreRing value={user.completion} size={92} label="complete" ringColor="#22704C" />
                <div className="min-w-[200px] flex-1">
                  <h2 className="text-[16px] font-semibold text-[#0E100F]">Career profile</h2>
                  <div className="mt-2 space-y-1.5 text-[13px]">
                    <button
                      type="button"
                      className="block cursor-pointer font-medium text-[#22704C] hover:underline"
                      onClick={() => toast.info("Confirm your target role (+10%)")}
                    >
                      +10% &middot; Confirm your target role
                    </button>
                    <button
                      type="button"
                      className="block cursor-pointer font-medium text-[#22704C] hover:underline"
                      onClick={() => toast.info("Add your work experience (+40%)")}
                    >
                      +40% &middot; Add your work experience
                    </button>
                    <button
                      type="button"
                      className="block cursor-pointer font-medium text-[#22704C] hover:underline"
                      onClick={() => toast.info("Career Assessment opens (+45%)")}
                    >
                      +45% &middot; Take the Career Assessment
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                {["Career Insights", "Professional Pitch", "AI Cover Letter"].map((t) => (
                  <div
                    key={t}
                    className="rounded-[14px] bg-[#F7F8F6] p-5 ring-1 ring-[#EFEFEE]"
                  >
                    <Lock strokeWidth={1.5} className="h-4 w-4 text-[#878C89]" />
                    <div className="mt-2.5 text-[13.5px] font-semibold text-[#0E100F]">{t}</div>
                    <p className="mt-1 text-[12px] text-[#878C89]">
                      Unlock with the Career Assessment.
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3.5 h-8 w-full"
                      onClick={() => toast.info("Assessment required first")}
                    >
                      Start now
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === "autofill" && (
            <div className="rounded-[16px] bg-[#F7F8F6] p-5 ring-1 ring-[#EFEFEE] sm:p-6">
              <p className="text-[13px] text-[#4A4F4C]">
                These values override your resume when auto-filling application forms.
              </p>

              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Field label="Authorized to work in the US?">
                  <Select defaultValue="no">
                    <SelectTrigger className="bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="yes">Yes</SelectItem>
                      <SelectItem value="no">No</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Require visa sponsorship?">
                  <Select defaultValue="yes">
                    <SelectTrigger className="bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="yes">Yes</SelectItem>
                      <SelectItem value="no">No</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Expected salary">
                  <Input placeholder="$90,000" />
                </Field>
                <Field label="Notice period">
                  <Input placeholder="2 weeks" />
                </Field>
                <Field label="Willing to relocate?">
                  <Select defaultValue="yes">
                    <SelectTrigger className="bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="yes">Yes</SelectItem>
                      <SelectItem value="no">No</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
                <Field label="Gender identity (optional, EEO)">
                  <Select>
                    <SelectTrigger className="bg-white">
                      <SelectValue placeholder="Prefer not to say" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="f">Female</SelectItem>
                      <SelectItem value="m">Male</SelectItem>
                      <SelectItem value="na">Prefer not to say</SelectItem>
                    </SelectContent>
                  </Select>
                </Field>
              </div>

              <div className="mt-5 border-t border-[#EFEFEE] pt-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-[13.5px] font-semibold text-[#0E100F]">Custom questions</div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    onClick={() => setQa([...qa, { q: "", a: "" }])}
                  >
                    <Plus strokeWidth={1.5} className="h-3.5 w-3.5" />
                    Add question
                  </Button>
                </div>

                <div className="mt-3 space-y-2">
                  {qa.map((x, i) => (
                    <div key={i} className="flex gap-2">
                      <Input
                        placeholder="Question"
                        value={x.q}
                        onChange={(e) =>
                          setQa(qa.map((y, j) => (j === i ? { ...y, q: e.target.value } : y)))
                        }
                      />
                      <Input
                        placeholder="Answer"
                        value={x.a}
                        onChange={(e) =>
                          setQa(qa.map((y, j) => (j === i ? { ...y, a: e.target.value } : y)))
                        }
                      />
                      <button
                        type="button"
                        aria-label="Remove question"
                        onClick={() => setQa(qa.filter((_, j) => j !== i))}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] text-[#A34E62] transition-colors hover:bg-[#F8EFF1]"
                      >
                        <Trash2 strokeWidth={1.5} className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-5">
                <Button
                  className="h-9 bg-[#17432F] text-white hover:bg-[#113525]"
                  onClick={() => toast.success("Autofill saved")}
                >
                  Save changes
                </Button>
              </div>
            </div>
          )}

          {section === "preferences" && (
            <div className="rounded-[16px] bg-[#F7F8F6] p-5 ring-1 ring-[#EFEFEE] sm:p-6">
              <h2 className="text-[15px] font-semibold text-[#0E100F]">Email preferences</h2>
              <div className="mt-2 divide-y divide-[#EFEFEE]">
                <Row title="Jobs matching your profile" desc="Fresh roles for your target">
                  <Switch
                    checked={prefs.matches}
                    onCheckedChange={(b) => setPrefs({ ...prefs, matches: b })}
                  />
                </Row>
                <Row title="ATS alerts & optimization" desc="Score changes and fixes">
                  <Switch
                    checked={prefs.ats}
                    onCheckedChange={(b) => setPrefs({ ...prefs, ats: b })}
                  />
                </Row>
                <Row title="Search activity & next actions" desc="Weekly nudges">
                  <Switch
                    checked={prefs.activity}
                    onCheckedChange={(b) => setPrefs({ ...prefs, activity: b })}
                  />
                </Row>
                <Row title="Product news & strategy" desc="Occasional updates">
                  <Switch
                    checked={prefs.news}
                    onCheckedChange={(b) => setPrefs({ ...prefs, news: b })}
                  />
                </Row>
                <Row title="Interface language">
                  <Select defaultValue="en">
                    <SelectTrigger className="w-40 bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="en">English</SelectItem>
                      <SelectItem value="fa">{"\u0641\u0627\u0631\u0633\u06CC"}</SelectItem>
                      <SelectItem value="de">Deutsch</SelectItem>
                    </SelectContent>
                  </Select>
                </Row>
                <Row
                  title="Cookie preferences"
                  desc="Analytics & advertising off by default"
                >
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    onClick={() => toast.success("Cookie preferences saved")}
                  >
                    Manage
                  </Button>
                </Row>
              </div>
            </div>
          )}

          {section === "account" && (
            <div className="rounded-[16px] bg-[#F7F8F6] p-5 ring-1 ring-[#EFEFEE] sm:p-6">
              <div className="divide-y divide-[#EFEFEE]">
                <Row title="Email verification" desc={user.email || "Sign in to manage email"}>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    disabled={busyAction || !user.email}
                    onClick={async () => {
                      try {
                        const r = await apiRequestVerifyEmail();
                        toast.success(
                          r.alreadyVerified
                            ? "Email is already verified."
                            : "Verification email sent."
                        );
                      } catch (err: any) {
                        toast.error(err?.message || "Could not send verification email");
                      }
                    }}
                  >
                    Verify email
                  </Button>
                </Row>
                <Row
                  title="Password reset"
                  desc="Send a 15-minute single-use password reset link"
                >
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    disabled={busyAction || !user.email}
                    onClick={async () => {
                      try {
                        await apiForgotPassword(user.email);
                        toast.success("Password reset link sent.");
                      } catch (err: any) {
                        toast.error(err?.message || "Failed to send reset link");
                      }
                    }}
                  >
                    Reset password
                  </Button>
                </Row>
                <Row
                  title="Export my data (GDPR)"
                  desc="Download all resumes, versions, tracker items, and profile data as JSON"
                >
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    disabled={busyAction}
                    onClick={handleExportData}
                  >
                    <Download strokeWidth={1.5} className="h-3.5 w-3.5" />
                    Download JSON
                  </Button>
                </Row>
                <Row
                  title="Sign out of all devices"
                  desc="Immediately revokes every active session token"
                >
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8"
                    disabled={busyAction}
                    onClick={handleLogoutAll}
                  >
                    Sign out all
                  </Button>
                </Row>
                <Row
                  title="Delete account"
                  desc="Permanently removes your account, all resumes, versions, share links, and tracker records"
                >
                  <button
                    type="button"
                    onClick={() => setDel(true)}
                    className="inline-flex h-8 cursor-pointer items-center justify-center rounded-[10px] bg-[#A34E62] px-3 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#8D4153]"
                  >
                    Delete account
                  </button>
                </Row>
              </div>
            </div>
          )}

          {section === "integrations" && (
            <div className="grid gap-4 sm:grid-cols-2">
              <McpSettingsCard />
              {[
                {
                  icon: Chrome,
                  t: "2-in-1 Chrome Extension",
                  d: "Save jobs and autofill applications.",
                  a: "Add to Chrome",
                },
                {
                  icon: Linkedin,
                  t: "LinkedIn Import",
                  d: "Convert your public profile into a resume.",
                  a: "Import profile",
                },
                {
                  icon: Sparkles,
                  t: "Farnavi GPT",
                  d: "Use our assistant inside ChatGPT.",
                  a: "Open GPT",
                },
                {
                  icon: Smartphone,
                  t: "Mobile App",
                  d: "Edit and share anywhere on iOS & Android.",
                  a: "Get the app",
                },
              ].map((c) => (
                <div
                  key={c.t}
                  className="rounded-[14px] bg-[#F7F8F6] p-5 ring-1 ring-[#EFEFEE]"
                >
                  <c.icon strokeWidth={1.5} className="h-5 w-5 text-[#22704C]" />
                  <div className="mt-2.5 text-[14px] font-semibold text-[#0E100F]">{c.t}</div>
                  <p className="mt-1 text-[12.5px] text-[#878C89]">{c.d}</p>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3.5 h-8"
                    onClick={() => toast.info(`${c.a} coming soon`)}
                  >
                    {c.a}
                  </Button>
                </div>
              ))}

              <div className="rounded-[14px] bg-[#F7F8F6] p-5 ring-1 ring-[#EFEFEE] sm:col-span-2">
                <div className="flex items-center gap-2 text-[14px] font-semibold text-[#0E100F]">
                  <Globe strokeWidth={1.5} className="h-4 w-4 text-[#22704C]" />
                  <span>Connected accounts</span>
                </div>
                <div className="mt-1">
                  <Row title="Google" desc={user.email || "Not connected"}>
                    <span className="inline-flex items-center rounded-[6px] bg-[#EDF4EF] px-2.5 py-0.5 text-[11.5px] font-medium text-[#22704C]">
                      OAuth Ready
                    </span>
                  </Row>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <ResponsiveModal
        open={del}
        onOpenChange={(b) => {
          if (!b) {
            setDel(false);
            setDelText("");
            setDelPassword("");
          }
        }}
        title="Delete account permanently?"
        description="This action cannot be undone. Enter your password and type DELETE to permanently erase all documents, versions, share links, and career records."
        footer={
          <>
            <Button
              variant="outline"
              className="h-9"
              onClick={() => {
                setDel(false);
                setDelText("");
                setDelPassword("");
              }}
            >
              Cancel
            </Button>
            <button
              type="button"
              disabled={busyAction || delText !== "DELETE"}
              onClick={handleDeleteAccount}
              className="inline-flex h-9 cursor-pointer items-center justify-center rounded-[10px] bg-[#A34E62] px-4 text-[13px] font-semibold text-white transition-colors hover:bg-[#8D4153] disabled:cursor-not-allowed disabled:opacity-45"
            >
              Delete permanently
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Current password (if set)">
            <Input
              type="password"
              value={delPassword}
              onChange={(e) => setDelPassword(e.target.value)}
              placeholder="Your account password"
            />
          </Field>
          <Field label='Type "DELETE" to confirm'>
            <Input
              value={delText}
              onChange={(e) => setDelText(e.target.value)}
              placeholder="Type DELETE"
            />
          </Field>
        </div>
      </ResponsiveModal>
    </PageCanvas>
  );
}