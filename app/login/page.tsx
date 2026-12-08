"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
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
import { Input } from "@/components/ui/input";
import { Field } from "@/components/shared";
import {
  apiConfirmVerifyEmail,
  apiForgotPassword,
  apiLogin,
  apiRegister,
  apiResetPassword,
} from "@/lib/api/workspace-client";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  KeyRound,
  Loader2,
  LogIn,
  ShieldCheck,
  UserPlus,
} from "lucide-react";
import { cn } from "@/lib/utils";

function LoginInner() {
  const sp = useSearchParams();
  const resetTokenParam = sp.get("reset") || "";
  const verifyTokenParam = sp.get("verify") || "";
  const oauthError = sp.get("error") || "";
  const modeParam = sp.get("mode") || "";

  const [mode, setMode] = useState<"signin" | "register" | "forgot" | "reset">(
    resetTokenParam ? "reset" : modeParam === "register" ? "register" : "signin"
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
    return () => {
      cancelled = true;
    };
  }, [verifyTokenParam]);

  const completeAuthRedirect = () => {
    try {
      localStorage.removeItem("farnavi_store_v36");
      localStorage.removeItem("farnavi_store_v35");
    } catch (err) {
      console.warn("[login] localStorage clear warning:", err);
    }
    window.location.assign("/dashboard");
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
    <div className="fnv-ds min-h-screen bg-[var(--fnv-ivory)] text-[var(--fnv-ink)] p-3 sm:p-5 flex items-center justify-center">
      <div className="mx-auto grid w-full max-w-[1040px] grid-cols-1 overflow-hidden rounded-[28px] border border-white/80 bg-[var(--fnv-paper)] shadow-[0_32px_70px_-30px_rgba(34,53,42,0.34)] lg:grid-cols-[1.02fr_1fr]">
        {/* Left Editorial Brand Canvas */}
        <div className="relative hidden flex-col justify-between overflow-hidden p-10 lg:flex fnv-grain">
          <Image
            src="/marketing/sky.webp"
            alt=""
            fill
            priority
            sizes="520px"
            className="object-cover object-center"
          />
          <div
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                "linear-gradient(180deg, rgba(248,244,236,0.28) 0%, rgba(248,244,236,0.72) 60%, rgba(248,244,236,0.92) 100%)",
            }}
          />

          <div className="relative z-10 flex items-center justify-between">
            <Link href="/" className="inline-flex items-center gap-2.5 text-[var(--fnv-ink)]">
              <Image
                src="/marketing/mark.webp"
                alt="Farnavi"
                width={28}
                height={38}
                className="h-8 w-auto"
              />
              <span className="fnv-serif text-xl tracking-[0.22em]">FARNAVI</span>
            </Link>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-full bg-white/70 px-3.5 py-1.5 text-xs font-medium text-[var(--fnv-ink2)] hover:bg-white transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Back to home
            </Link>
          </div>

          <div className="relative z-10 my-auto py-8">
            <div className="fnv-mono text-[var(--fnv-sage600)]">Calm, honest career studio</div>
            <h1 className="mt-3 fnv-serif text-[44px] font-light leading-[1.06] tracking-[-0.02em] text-[var(--fnv-ink)]">
              Your story, ready for <em className="text-[var(--fnv-forest)]">every</em> shortlist.
            </h1>
            <p className="mt-4 max-w-md text-[15px] leading-[1.6] text-[var(--fnv-ink2)]">
              Build across 8 locked template series with true 1:1 MS Word &amp; Vector PDF parity —
              synced privately to your isolated workspace.
            </p>

            <ul className="mt-6 space-y-2.5 text-sm text-[var(--fnv-ink)]">
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-[var(--fnv-forest)]" />
                Free clean PDF exports on Series 11, 12 &amp; 14 (no watermark)
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-[var(--fnv-forest)]" />
                5 free AI rewrites, 1 semantic JD scan &amp; 2 Vision imports
              </li>
              <li className="flex items-center gap-2.5">
                <Check className="h-4 w-4 text-[var(--fnv-forest)]" />
                One-time Job Hunt Passes with zero auto-renewal
              </li>
            </ul>
          </div>

          <div className="relative z-10 flex items-center gap-2 text-xs text-[var(--fnv-ink3)]">
            <ShieldCheck className="h-4 w-4 text-[var(--fnv-sage600)]" />
            <span>HttpOnly encrypted sessions · Full GDPR export &amp; erasure</span>
          </div>
        </div>

        {/* Right Auth Form Column */}
        <div className="flex flex-col justify-center bg-[var(--fnv-paper)] px-6 py-8 sm:px-10 sm:py-11">
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <Link href="/" className="inline-flex items-center gap-2">
              <Image
                src="/marketing/mark.webp"
                alt="Farnavi"
                width={24}
                height={32}
                className="h-7 w-auto"
              />
              <span className="fnv-serif text-lg tracking-[0.22em]">FARNAVI</span>
            </Link>
            <Link href="/" className="text-xs font-medium text-[var(--fnv-ink2)] hover:text-[var(--fnv-ink)]">
              ← Home
            </Link>
          </div>

          <div>
            <h2 className="fnv-serif text-3xl font-light text-[var(--fnv-ink)]">
              {mode === "register"
                ? "Create your free workspace"
                : mode === "forgot"
                  ? "Reset your password"
                  : mode === "reset"
                    ? "Choose a new password"
                    : "Welcome back"}
            </h2>
            <p className="mt-1.5 text-sm text-[var(--fnv-ink2)]">
              {mode === "register"
                ? "No credit card required. Start with clean PDF exports right away."
                : mode === "forgot"
                  ? "Enter your email and we will send a single-use reset link."
                  : mode === "reset"
                    ? "Set a strong password of at least 8 characters."
                    : "Sign in to access your resumes, cover letters, and tracker."}
            </p>
          </div>

          {(mode === "signin" || mode === "register") && (
            <div className="mt-6 grid grid-cols-2 gap-1 rounded-full bg-[var(--fnv-sage50)] p-1 border border-[var(--fnv-hairline)]">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setError(null);
                  setInfo(null);
                }}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold transition-all cursor-pointer",
                  mode === "signin"
                    ? "bg-[var(--fnv-paper)] text-[var(--fnv-ink)] shadow-xs"
                    : "text-[var(--fnv-ink2)] hover:text-[var(--fnv-ink)]"
                )}
              >
                <LogIn className="h-3.5 w-3.5" /> Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                  setInfo(null);
                }}
                className={cn(
                  "flex items-center justify-center gap-1.5 rounded-full py-2 text-xs font-semibold transition-all cursor-pointer",
                  mode === "register"
                    ? "bg-[var(--fnv-paper)] text-[var(--fnv-ink)] shadow-xs"
                    : "text-[var(--fnv-ink2)] hover:text-[var(--fnv-ink)]"
                )}
              >
                <UserPlus className="h-3.5 w-3.5" /> Create Account
              </button>
            </div>
          )}

          <form className="mt-6 space-y-4" onSubmit={handleSubmit}>
            {mode === "register" && (
              <Field label="Full Name">
                <Input
                  type="text"
                  required
                  minLength={2}
                  placeholder="Sara Mohammadi"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-11 rounded-xl border-[var(--fnv-hairline)] bg-white"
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
                  className="h-11 rounded-xl border-[var(--fnv-hairline)] bg-white"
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
                  className="h-11 rounded-xl border-[var(--fnv-hairline)] bg-white"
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
                  className="h-11 rounded-xl border-[var(--fnv-hairline)] bg-white"
                />
              </Field>
            )}

            {mode === "signin" && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setMode("forgot");
                    setError(null);
                    setInfo(null);
                  }}
                  className="text-xs font-medium text-[var(--fnv-forest)] hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
            )}

            {info && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-xl border border-[var(--fnv-sage400)] bg-[var(--fnv-sage50)] px-3.5 py-2.5 text-xs text-[var(--fnv-ink)]"
              >
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--fnv-forest)]" />
                <span>{info}</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-[var(--fnv-clay)]/40 bg-[var(--fnv-peach50)] px-3.5 py-2.5 text-xs text-[#8f3d22]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="fnv-btn-primary inline-flex h-12 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold cursor-pointer disabled:opacity-60"
            >
              {busy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Please wait...
                </>
              ) : mode === "register" ? (
                "Create Account"
              ) : mode === "forgot" ? (
                "Send Reset Link"
              ) : mode === "reset" ? (
                "Update Password"
              ) : (
                "Sign In"
              )}
            </button>

            {(mode === "forgot" || mode === "reset") && (
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setError(null);
                  setInfo(null);
                }}
                className="w-full pt-1 text-center text-xs font-medium text-[var(--fnv-ink2)] hover:text-[var(--fnv-ink)] cursor-pointer"
              >
                Back to Sign In
              </button>
            )}
          </form>

          {(mode === "signin" || mode === "register") && (
            <>
              <div className="my-5 flex items-center gap-3 text-xs text-[var(--fnv-ink3)]">
                <div className="h-px flex-1 bg-[var(--fnv-hairline)]" />
                <span>or</span>
                <div className="h-px flex-1 bg-[var(--fnv-hairline)]" />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  window.location.assign("/api/auth/google");
                }}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-[var(--fnv-hairline)] bg-white text-sm font-medium text-[var(--fnv-ink)] hover:border-[var(--fnv-sage400)] hover:bg-[var(--fnv-sage50)] transition-colors cursor-pointer disabled:opacity-60"
              >
                <KeyRound className="h-3.5 w-3.5 text-[var(--fnv-sage600)]" />
                Continue with Google
              </button>
            </>
          )}

          <p className="mt-6 text-center text-[11.5px] leading-relaxed text-[var(--fnv-ink3)]">
            By continuing, you agree to Farnavi&apos;s{" "}
            <Link href="/terms" className="underline underline-offset-2 hover:text-[var(--fnv-ink)]">
              Terms
            </Link>
            ,{" "}
            <Link href="/privacy" className="underline underline-offset-2 hover:text-[var(--fnv-ink)]">
              Privacy Policy
            </Link>
            , and{" "}
            <Link href="/refund" className="underline underline-offset-2 hover:text-[var(--fnv-ink)]">
              Refund Policy
            </Link>
            .
          </p>
        </div>
      </div>
    </div>
  );
}

export default function Login() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F8F4EC] text-sm text-[#4A5A4F]">
          Loading…
        </div>
      }
    >
      <LoginInner />
    </Suspense>
  );
}