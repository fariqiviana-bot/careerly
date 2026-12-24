"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { FarnaviMonogram } from "@/components/farnavi-logo";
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
import {
  apiConfirmVerifyEmail,
  apiForgotPassword,
  apiLogin,
  apiRegister,
  apiResetPassword,
} from "@/lib/api/workspace-client";
import { ArrowLeft, CheckCircle2, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { sanitizeNextRedirect } from "@/lib/safe-redirect";

function GoogleGlyph({ className = "h-[16px] w-[16px]" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className}>
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

const RECESSED_INPUT_CLASS =
  "h-[40px] rounded-[9px] border border-[#1d2a22]/[0.11] bg-[#1d2a22]/[0.055] px-3 text-[13px] text-[#1d2a22] placeholder:text-[#1d2a22]/45 shadow-[inset_0_1px_2px_rgba(29,42,34,0.05)] transition-colors focus-visible:border-[#56705a]/50 focus-visible:bg-white/85 focus-visible:ring-2 focus-visible:ring-[#8ea788]/30";

function LoginInner() {
  const sp = useSearchParams();
  const resetTokenParam = sp.get("reset") || "";
  const verifyTokenParam = sp.get("verify") || "";
  const oauthError = sp.get("error") || "";
  const modeParam = sp.get("mode") || "";
  const safeNext = sanitizeNextRedirect(sp.get("next"), "/dashboard");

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
    window.location.assign(safeNext);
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

  const heading =
    mode === "forgot"
      ? "Reset your password"
      : mode === "reset"
        ? "Choose a new password"
        : "Welcome to Farnavi";

  const subheading =
    mode === "register"
      ? "Create your free workspace to build and tailor your resume."
      : mode === "forgot"
        ? "Enter your email and we will send a single-use reset link."
        : mode === "reset"
          ? "Set a strong password of at least 8 characters."
          : "Please confirm your email to continue or sign in with Google";

  return (
    <div
      className="fnv-ds relative min-h-screen w-full overflow-x-clip flex items-center justify-center px-4 py-14 sm:py-16"
      style={{ backgroundColor: "transparent" }}
    >
      {/* Pure full-bleed login-bg.webp with subtle natural breeze (zero extra sprigs or overlays) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#eae7de]"
      >
        {/* Layer 1: 100% static watercolor sky & rolling hills */}
        <img
          src="/marketing/login-bg.webp"
          alt=""
          className="h-full w-full object-cover object-bottom select-none"
        />
        {/* Layer 2A: Isolated bottom-left botanical branches swaying from stem root */}
        <img
          src="/marketing/login-leaves-left.webp"
          alt=""
          className="fnv-login-leaves-left pointer-events-none absolute -bottom-2 -left-2 h-auto w-[48vw] sm:w-[39vw] lg:w-[35vw] max-w-[560px] select-none"
        />
        {/* Layer 2B: Isolated bottom-right botanical branches swaying independently */}
        <img
          src="/marketing/login-leaves-right.webp"
          alt=""
          className="fnv-login-leaves-right pointer-events-none absolute -bottom-2 -right-2 h-auto w-[44vw] sm:w-[35vw] lg:w-[32vw] max-w-[520px] select-none"
        />
      </div>

      {/* Frosted Back to home pill */}
      <Link
        href="/"
        className="fixed left-4 top-4 sm:left-6 sm:top-6 z-20 inline-flex items-center gap-1.5 rounded-full border border-white/90 px-3.5 py-1.5 text-xs font-medium text-[#1d2a22] transition-all hover:bg-white/95"
        style={{
          background: "rgba(255, 254, 250, 0.72)",
          backdropFilter: "blur(16px) saturate(1.4)",
          WebkitBackdropFilter: "blur(16px) saturate(1.4)",
          boxShadow: "inset 0 1px 0 rgba(255,255,255,0.95), 0 8px 20px -10px rgba(34,53,42,0.22)",
        }}
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to home</span>
      </Link>

      {/* Centered Frosted Glass Card */}
      <div className="relative z-10 w-full max-w-[424px] pt-7">
        <Link
          href="/"
          aria-label="Farnavi Home"
          className="absolute left-1/2 top-0 z-20 flex h-[56px] w-[56px] -translate-x-1/2 items-center justify-center rounded-[15px] border border-white/95 transition-transform hover:scale-[1.03]"
          style={{
            background:
              "linear-gradient(180deg, rgba(255,255,255,0.96) 0%, rgba(246,243,237,0.92) 100%)",
            boxShadow:
              "0 14px 28px -8px rgba(34,53,42,0.28), 0 4px 10px -4px rgba(34,53,42,0.14), inset 0 1px 0 rgba(255,255,255,1)",
            backdropFilter: "blur(14px)",
            WebkitBackdropFilter: "blur(14px)",
          }}
        >
          <FarnaviMonogram alt="Farnavi" className="h-[34px] w-auto" />
        </Link>

        <div
          className="relative rounded-[24px] px-7 pt-[50px] pb-7 sm:px-10 sm:pt-[52px] sm:pb-8"
          style={{
            background:
              "linear-gradient(180deg, rgba(255,254,250,0.80) 0%, rgba(252,250,245,0.68) 58%, rgba(244,246,239,0.44) 100%)",
            backdropFilter: "blur(22px) saturate(1.45)",
            WebkitBackdropFilter: "blur(22px) saturate(1.45)",
            border: "1px solid rgba(255,255,255,0.85)",
            boxShadow:
              "inset 0 1px 0 rgba(255,255,255,0.96), inset 0 -1px 0 rgba(255,255,255,0.35), 0 28px 64px -20px rgba(34,53,42,0.28), 0 8px 20px -10px rgba(34,53,42,0.12)",
          }}
        >
          <div className="text-center">
            <h1 className="fnv-serif text-[27px] sm:text-[29px] font-medium leading-[1.14] tracking-[-0.02em] text-[#1b2720]">
              {heading}
            </h1>
            <p className="mx-auto mt-2 max-w-[270px] text-[12.5px] leading-[1.48] text-[#4a5a4f]">
              {subheading}
            </p>
          </div>

          {(mode === "signin" || mode === "register") && (
            <div className="mt-5 grid grid-cols-2 gap-1 rounded-[10px] border border-[#1d2a22]/[0.05] bg-[#1d2a22]/[0.06] p-[3px]">
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setError(null);
                  setInfo(null);
                }}
                className={cn(
                  "rounded-[8px] py-[7px] text-[12px] font-semibold transition-all cursor-pointer",
                  mode === "signin"
                    ? "bg-white text-[#1d2a22] shadow-[0_1px_4px_rgba(29,42,34,0.12)]"
                    : "text-[#1d2a22]/60 hover:text-[#1d2a22]"
                )}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setError(null);
                  setInfo(null);
                }}
                className={cn(
                  "rounded-[8px] py-[7px] text-[12px] font-semibold transition-all cursor-pointer",
                  mode === "register"
                    ? "bg-white text-[#1d2a22] shadow-[0_1px_4px_rgba(29,42,34,0.12)]"
                    : "text-[#1d2a22]/60 hover:text-[#1d2a22]"
                )}
              >
                Create Account
              </button>
            </div>
          )}

          <form className="mt-4 space-y-3" onSubmit={handleSubmit}>
            {mode === "register" && (
              <div>
                <label htmlFor="login-name" className="mb-1.5 block text-[11.5px] font-semibold text-[#1d2a22]/85">
                  Full Name
                </label>
                <Input
                  id="login-name"
                  type="text"
                  required
                  minLength={2}
                  placeholder="Sara Mohammadi"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={RECESSED_INPUT_CLASS}
                />
              </div>
            )}

            {mode !== "reset" && (
              <div>
                <label htmlFor="login-email" className="mb-1.5 block text-[11.5px] font-semibold text-[#1d2a22]/85">
                  Your Email
                </label>
                <Input
                  id="login-email"
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={RECESSED_INPUT_CLASS}
                />
              </div>
            )}

            {(mode === "signin" || mode === "register") && (
              <div>
                <label htmlFor="login-password" className="mb-1.5 block text-[11.5px] font-semibold text-[#1d2a22]/85">
                  Password
                </label>
                <Input
                  id="login-password"
                  type="password"
                  required
                  minLength={mode === "register" ? 8 : 6}
                  placeholder={mode === "register" ? "At least 8 characters" : "Enter your password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={RECESSED_INPUT_CLASS}
                />
              </div>
            )}

            {mode === "reset" && (
              <div>
                <label htmlFor="login-new-password" className="mb-1.5 block text-[11.5px] font-semibold text-[#1d2a22]/85">
                  New Password
                </label>
                <Input
                  id="login-new-password"
                  type="password"
                  required
                  minLength={8}
                  placeholder="At least 8 characters"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className={RECESSED_INPUT_CLASS}
                />
              </div>
            )}

            {mode === "signin" && (
              <div className="!mt-1.5 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setMode("forgot");
                    setError(null);
                    setInfo(null);
                  }}
                  className="text-[11px] font-medium text-[#4a5a4f] hover:text-[#2e4636] hover:underline cursor-pointer"
                >
                  Forgot password?
                </button>
              </div>
            )}

            {info && (
              <div role="status" className="flex items-center gap-2 rounded-[9px] border border-[#8ea788]/60 bg-white/85 px-3 py-2 text-[11.5px] text-[#1d2a22]">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#2e4636]" />
                <span>{info}</span>
              </div>
            )}

            {error && (
              <div role="alert" className="rounded-[9px] border border-[#c9785a]/45 bg-[#fdf1e8]/95 px-3 py-2 text-[11.5px] text-[#8f3d22]">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="mt-1 inline-flex h-[40px] w-full items-center justify-center gap-2 rounded-[9px] bg-[#2a3f32] text-[13px] font-medium text-[#f8f4ec] shadow-[0_6px_16px_-8px_rgba(34,53,42,0.5),inset_0_1px_0_rgba(255,255,255,0.12)] transition-colors hover:bg-[#1f3126] active:scale-[0.995] cursor-pointer disabled:opacity-60"
            >
              {busy ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Please wait...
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
                className="w-full pt-1 text-center text-[12px] font-medium text-[#4a5a4f] hover:text-[#1d2a22] cursor-pointer"
              >
                Back to Sign In
              </button>
            )}
          </form>

          {(mode === "signin" || mode === "register") && (
            <>
              <div className="my-3 flex items-center justify-center text-[11px] font-medium text-[#4a5a4f]/75">
                or
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  window.location.assign(`/api/auth/google?next=${encodeURIComponent(safeNext)}`);
                }}
                className="inline-flex h-[40px] w-full items-center justify-center gap-2.5 rounded-[9px] border border-[#1d2a22]/[0.08] bg-white/75 text-[13px] font-medium text-[#1d2a22] shadow-[0_1px_6px_-2px_rgba(34,53,42,0.12),inset_0_1px_0_rgba(255,255,255,0.95)] transition-colors hover:bg-white/95 cursor-pointer disabled:opacity-60"
              >
                <GoogleGlyph />
                <span>Continue with Google</span>
              </button>
            </>
          )}

          <p className="mx-auto mt-5 max-w-[265px] text-center text-[10.5px] leading-[1.52] text-[#1d2a22]/65">
            By continuing, you accept our{" "}
            <Link href="/terms" className="underline underline-offset-2 hover:text-[#1d2a22]">
              Terms of Service
            </Link>
            ,{" "}
            <Link href="/privacy" className="underline underline-offset-2 hover:text-[#1d2a22]">
              Privacy Policy
            </Link>
            , and{" "}
            <Link href="/refund" className="underline underline-offset-2 hover:text-[#1d2a22]">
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
        <div className="flex min-h-screen items-center justify-center bg-[#eae7de] text-sm text-[#4A5A4F]">
          Loading…
        </div>
      }
    >
      <LoginInner />
    </Suspense>
  );
}