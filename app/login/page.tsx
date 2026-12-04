"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { FarnaviLogo } from "@/components/farnavi-logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GradientPanel, Field } from "@/components/shared";
import {
  apiConfirmVerifyEmail,
  apiForgotPassword,
  apiLogin,
  apiRegister,
  apiResetPassword,
} from "@/lib/api/workspace-client";
import { Loader2, Sparkles, UserPlus, LogIn, KeyRound, CheckCircle2 } from "lucide-react";
import { cn } from "@/lib/utils";

function LoginInner() {
  const sp = useSearchParams();
  const resetTokenParam = sp.get("reset") || "";
  const verifyTokenParam = sp.get("verify") || "";
  const oauthError = sp.get("error") || "";

  const [mode, setMode] = useState<"signin" | "register" | "forgot" | "reset">(
    resetTokenParam ? "reset" : "signin"
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (resetTokenParam) setMode("reset");
  }, [resetTokenParam]);

  useEffect(() => {
    if (oauthError) {
      const msg =
        oauthError === "google_not_configured"
          ? "Google sign-in is not configured on this server yet."
          : "Google sign-in could not be completed. Please try again.";
      setError(msg);
    }
  }, [oauthError]);

  useEffect(() => {
    if (!verifyTokenParam) return;
    let cancelled = false;
    apiConfirmVerifyEmail(verifyTokenParam)
      .then(() => {
        if (!cancelled) {
          setInfo("Email verified successfully. You can now sign in.");
          toast.success("Email verified!");
        }
      })
      .catch((err: any) => {
        if (!cancelled) setError(err?.message || "Email verification link is invalid or expired.");
      });
    return () => { cancelled = true; };
  }, [verifyTokenParam]);

  const completeAuthRedirect = () => {
    try {
      localStorage.removeItem("farnavi_store_v36");
      localStorage.removeItem("farnavi_store_v35");
    } catch (err) {
      console.warn("[login] localStorage clear warning:", err);
    }
    window.location.assign("/");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      if (mode === "register") {
        const res = await apiRegister(name.trim(), email.trim(), password);
        toast.success(`Welcome to Farnavi, ${res.user.name}!`);
        completeAuthRedirect();
      } else if (mode === "signin") {
        const res = await apiLogin(email.trim(), password);
        toast.success(`Welcome back, ${res.user.name}!`);
        completeAuthRedirect();
      } else if (mode === "forgot") {
        const res = await apiForgotPassword(email.trim());
        setInfo(res.message);
        toast.success("Reset instructions sent if account exists.");
        setBusy(false);
      } else if (mode === "reset") {
        const res = await apiResetPassword(resetTokenParam, newPassword);
        setInfo(res.message);
        toast.success("Password updated! Sign in with your new password.");
        setMode("signin");
        setPassword("");
        setNewPassword("");
        setBusy(false);
      }
    } catch (err: any) {
      const msg = err?.message || "Authentication failed";
      setError(msg);
      toast.error(msg);
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <GradientPanel className="w-full max-w-md p-1.5">
        <div className="glass rounded-xl bg-white/90 p-8">
          <div className="flex justify-center">
            <FarnaviLogo size="lg" />
          </div>
          <p className="mt-3 text-center text-sm text-muted-foreground">
            Your resumes, personal websites & global career tools — synced securely to your account.
          </p>

          {(mode === "signin" || mode === "register") && (
            <div className="mt-5 grid grid-cols-2 gap-1 rounded-xl bg-muted p-1">
              <button
                type="button"
                onClick={() => { setMode("signin"); setError(null); setInfo(null); }}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors",
                  mode === "signin" ? "bg-card text-foreground shadow-xs" : "text-muted-foreground"
                )}
              >
                <LogIn className="h-3.5 w-3.5" /> Sign In
              </button>
              <button
                type="button"
                onClick={() => { setMode("register"); setError(null); setInfo(null); }}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition-colors",
                  mode === "register" ? "bg-card text-foreground shadow-xs" : "text-muted-foreground"
                )}
              >
                <UserPlus className="h-3.5 w-3.5" /> Create Account
              </button>
            </div>
          )}

          <form className="mt-5 space-y-4" onSubmit={handleSubmit}>
            {mode === "register" && (
              <Field label="Full Name">
                <Input
                  type="text"
                  required
                  minLength={2}
                  placeholder="Sara Mohammadi"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>
            )}

            {mode !== "reset" && (
              <Field label="Email">
                <Input
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </Field>
            )}

            {(mode === "signin" || mode === "register") && (
              <Field label="Password">
                <Input
                  type="password"
                  required
                  minLength={6}
                  placeholder="At least 6 characters"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>
            )}

            {mode === "reset" && (
              <Field label="New Password">
                <Input
                  type="password"
                  required
                  minLength={8}
                  placeholder="At least 8 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                />
              </Field>
            )}

            {mode === "signin" && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => { setMode("forgot"); setError(null); setInfo(null); }}
                  className="text-xs text-primary hover:underline"
                >
                  Forgot password?
                </button>
              </div>
            )}

            {info && (
              <div role="status" className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs text-foreground">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                <span>{info}</span>
              </div>
            )}

            {error && (
              <div role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {error}
              </div>
            )}

            <Button type="submit" disabled={busy} className="w-full rounded-full">
              {busy ? (
                <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Please wait...</>
              ) : mode === "register" ? (
                "Create Account"
              ) : mode === "forgot" ? (
                "Send Reset Link"
              ) : mode === "reset" ? (
                "Update Password"
              ) : (
                "Sign In"
              )}
            </Button>

            {(mode === "forgot" || mode === "reset") && (
              <button
                type="button"
                onClick={() => { setMode("signin"); setError(null); setInfo(null); }}
                className="w-full text-center text-xs text-muted-foreground hover:text-foreground"
              >
                Back to Sign In
              </button>
            )}
          </form>

          {(mode === "signin" || mode === "register") && (
            <>
              <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
                <div className="h-px flex-1 bg-border" />or<div className="h-px flex-1 bg-border" />
              </div>

              <Button
                type="button"
                variant="outline"
                disabled={busy}
                className="w-full rounded-full"
                onClick={() => { window.location.assign("/api/auth/google"); }}
              >
                <KeyRound className="mr-2 h-3.5 w-3.5" />
                Continue with Google
              </Button>
            </>
          )}

          <p className="mt-4 flex items-center justify-center gap-1 text-center text-[11px] text-muted-foreground">
            <Sparkles className="h-3 w-3" /> Encrypted session cookies · Multi-user workspace isolation.
          </p>
        </div>
      </GradientPanel>
    </div>
  );
}

export default function Login() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center text-sm text-muted-foreground">Loading…</div>}>
      <LoginInner />
    </Suspense>
  );
}
