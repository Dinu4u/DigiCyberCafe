"use client";

import Script from "next/script";
import { FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Camera, Eye, EyeOff, LockKeyhole, MailCheck } from "lucide-react";

type GoogleCredentialResponse = { credential: string };
type GoogleIdentity = {
  accounts: {
    id: {
      initialize(options: { client_id: string; callback(response: GoogleCredentialResponse): void; auto_select?: boolean }): void;
      prompt(): void;
    };
  };
};

declare global {
  interface Window { google?: GoogleIdentity; }
}

const LOCK_MESSAGE = "Account locked due to 3 failed attempts. Verify your Gmail via OTP to reset your password and unlock.";

export default function StudioLoginForm({ authConfigured }: { authConfigured: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [code, setCode] = useState("");
  const [otpType, setOtpType] = useState<"signup" | "email">("email");
  const [otpPurpose, setOtpPurpose] = useState<"verify" | "unlock">("verify");
  const [otpOpen, setOtpOpen] = useState(false);
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const sendGoogleOtp = useCallback(async (address: string) => {
    if (!authConfigured) return;
    const response = await fetch("/api/studio/auth/send-otp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: address }),
    });
    const result = await response.json() as { error?: string };
    if (!response.ok) throw new Error(result.error ?? "Could not send the verification code.");
    setEmail(address);
    setOtpType("email");
    setOtpPurpose("verify");
    setOtpOpen(true);
    setNotice("A 6-digit Gmail verification code has been sent.");
  }, [authConfigured]);

  const handleGoogleCredential = useCallback(async ({ credential }: GoogleCredentialResponse) => {
    if (!authConfigured) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/studio/auth/google-one-tap", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential }),
      });
      const result = await response.json() as { email?: string; emailVerified?: boolean; error?: string };
      if (!response.ok || !result.email) throw new Error(result.error ?? "Google sign-in did not return an email.");
      if (!result.emailVerified) await sendGoogleOtp(result.email);
      else router.replace("/studio/dashboard");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Google sign-in failed.");
    } finally {
      setBusy(false);
    }
  }, [authConfigured, router, sendGoogleOtp]);

  useEffect(() => {
    if (!authConfigured) return;
    const params = new URLSearchParams(window.location.search);
    const address = params.get("email");
    if (params.get("locked") === "1") window.setTimeout(() => setLocked(true), 0);
    if (params.get("verify") !== "1" || !address) return;
    const timeout = window.setTimeout(() => {
      void sendGoogleOtp(address).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not send a verification code."));
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [authConfigured, sendGoogleOtp]);

  function initializeGoogleOneTap() {
    const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
    if (!authConfigured || !clientId || !window.google) return;
    window.google.accounts.id.initialize({ client_id: clientId, callback: handleGoogleCredential, auto_select: false });
    window.google.accounts.id.prompt();
  }

  async function submitCredentials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!authConfigured) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (mode === "signup") {
        const response = await fetch("/api/studio/auth/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, password }),
        });
        const result = await response.json() as { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Could not create your account.");
        setOtpType("signup");
        setOtpPurpose("verify");
        setOtpOpen(true);
        setNotice("Check your Gmail for a 6-digit verification code.");
      } else {
        const response = await fetch("/api/studio/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "password", email, password }),
        });
        const result = await response.json() as { error?: string; locked?: boolean; verificationRequired?: boolean };
        if (!response.ok) {
          setLocked(Boolean(result.locked));
          if (result.verificationRequired) {
            await requestOtp("verify");
            return;
          }
          throw new Error(result.error ?? "Could not sign in.");
        }
        router.replace("/studio/dashboard");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not complete sign-in.");
    } finally {
      setBusy(false);
    }
  }

  async function requestOtp(purpose: "verify" | "unlock", type: "signup" | "email" = "email") {
    if (!authConfigured) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/studio/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, type }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not send the verification code.");
      setOtpPurpose(purpose);
      setOtpType(type);
      setOtpOpen(true);
      setNotice("A 6-digit code has been sent to your Gmail.");
      setCode("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not send the verification code.");
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!authConfigured) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/studio/auth/verify-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, token: code, type: otpType }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not verify the code.");
      if (otpPurpose === "unlock") {
        const unlockResponse = await fetch("/api/studio/auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "unlock", password: newPassword }),
        });
        const unlockResult = await unlockResponse.json() as { error?: string };
        if (!unlockResponse.ok) throw new Error(unlockResult.error ?? "Could not unlock account.");
      }
      setOtpOpen(false);
      setNotice(otpPurpose === "unlock" ? "Password reset. Your account is unlocked." : "Gmail verified. Complete your studio profile to continue.");
      if (otpPurpose === "unlock") {
        setLocked(false);
        setMode("login");
      } else {
        router.replace("/studio/onboarding");
      }
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not verify the code.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-[70vh] bg-stone-50 px-4 py-12 text-slate-900">
      {authConfigured && process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID && <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" onLoad={initializeGoogleOneTap} />}
      <div className="mx-auto max-w-lg">
        <Link href="/" className="mb-6 inline-flex items-center gap-2 text-sm text-slate-600"><ArrowLeft size={16} /> Back to DigiCyberCafe</Link>
        <section className="rounded-2xl border border-stone-200 bg-white p-7 shadow-sm sm:p-9">
          <div className="mb-5 flex size-12 items-center justify-center rounded-xl bg-emerald-100 text-emerald-800"><Camera size={24} /></div>
          <p className="text-xs font-bold tracking-[0.18em] text-emerald-800">PHOTOGRAPHER STUDIO</p>
          <h1 className="mt-2 text-3xl font-semibold">{mode === "signup" ? "Create your studio account" : "Welcome back"}</h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">Studio accounts are separate from our free, login-free utility tools.</p>
          {!authConfigured && <div role="alert" className="mt-5 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
            <p className="font-semibold">Studio sign-in is not configured on this server.</p>
            <p className="mt-1">Add your Supabase project URL, anon key, and service-role key to <code>.env.local</code>, apply the Supabase migrations, then restart the dev server. Keep the service-role key private and never commit it.</p>
          </div>}
          {authConfigured
            ? <a href="/api/studio/auth/google" className="mt-6 block w-full rounded-lg border border-stone-300 px-4 py-3 text-center font-medium hover:bg-stone-50">Continue with Google</a>
            : <button type="button" disabled className="mt-6 block w-full cursor-not-allowed rounded-lg border border-stone-300 px-4 py-3 text-center font-medium opacity-50">Continue with Google</button>}
          {authConfigured && process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID && <button type="button" onClick={initializeGoogleOneTap} className="mt-2 w-full rounded-lg border border-stone-300 px-4 py-3 text-sm hover:bg-stone-50">Use Google One Tap</button>}
          <div className="my-5 flex items-center gap-3 text-xs text-slate-400"><span className="h-px flex-1 bg-stone-200" /> OR WITH EMAIL <span className="h-px flex-1 bg-stone-200" /></div>
          <form onSubmit={submitCredentials} className="space-y-4">
            <label className="block text-sm font-medium">Gmail address<input className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2.5 font-normal" type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
            <label className="block text-sm font-medium">{mode === "signup" ? "Create password" : "Password"}
              <span className="relative mt-1.5 block">
                <input className="w-full rounded-lg border border-stone-300 px-3 py-2.5 pr-11 font-normal" type={showPassword ? "text" : "password"} autoComplete={mode === "signup" ? "new-password" : "current-password"} minLength={mode === "signup" ? 8 : 1} maxLength={mode === "signup" ? 16 : 128} required value={password} onChange={(event) => setPassword(event.target.value)} />
                <button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-900">
                  {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </span>
            </label>
            {mode === "signup" && <p className="text-xs text-slate-500">Use 8 to 16 characters. Gmail OTP verification is required before your studio is activated.</p>}
            {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
            {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
            <button disabled={busy || !authConfigured} className="w-full rounded-lg bg-emerald-800 px-4 py-3 font-semibold text-white hover:bg-emerald-900 disabled:opacity-60">{busy ? "Please wait…" : mode === "signup" ? "Create account and send OTP" : "Sign in"}</button>
          </form>

          {locked && <div className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
            <p className="font-semibold">{LOCK_MESSAGE}</p>
            <button type="button" disabled={busy || !authConfigured} onClick={() => void requestOtp("unlock")} className="mt-3 rounded-md bg-amber-900 px-3 py-2 text-white disabled:opacity-60">Verify Gmail and unlock</button>
          </div>}
          <div className="mt-5 flex justify-between text-sm">
            <button type="button" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setError(""); setLocked(false); }} className="text-emerald-800 underline underline-offset-2">{mode === "signup" ? "Already registered? Sign in" : "New photographer? Create account"}</button>
            {mode === "login"
              ? <button type="button" disabled={!authConfigured || busy} onClick={() => void requestOtp("verify")} className="text-slate-600 underline underline-offset-2 disabled:opacity-50">Sign in with Gmail code</button>
              : <button type="button" disabled={!authConfigured || busy} onClick={() => void requestOtp("verify", "signup")} className="text-slate-600 underline underline-offset-2 disabled:opacity-50">Resend signup verification code</button>}
          </div>
          <p className="mt-6 flex items-center gap-2 border-t border-stone-100 pt-4 text-xs text-slate-500"><LockKeyhole size={14} /> Private studio access. Free tools remain open to everyone.</p>
        </section>
      </div>

      {otpOpen && <div className="fixed inset-0 z-[100] grid place-items-center bg-slate-950/60 p-4" role="dialog" aria-modal="true" aria-labelledby="otp-heading">
        <section className="w-full max-w-md rounded-2xl bg-white p-7 shadow-xl">
          <MailCheck className="mb-4 text-emerald-800" size={28} />
          <h2 id="otp-heading" className="text-xl font-semibold">{otpPurpose === "unlock" ? "Verify and reset password" : "Verify your Gmail"}</h2>
          <p className="mt-2 text-sm text-slate-600">Enter the 6-digit code sent to <strong>{email}</strong>.</p>
          <form onSubmit={verifyCode} className="mt-5 space-y-4">
            <label className="block text-sm font-medium">Verification code<input className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-3 text-center text-xl tracking-[0.35em]" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} /></label>
            {otpPurpose === "unlock" && <label className="block text-sm font-medium">New password (8–16 characters)
              <span className="relative mt-1.5 block">
                <input className="w-full rounded-lg border border-stone-300 px-3 py-2.5 pr-11" type={showNewPassword ? "text" : "password"} minLength={8} maxLength={16} required value={newPassword} onChange={(event) => setNewPassword(event.target.value)} />
                <button type="button" onClick={() => setShowNewPassword((visible) => !visible)} aria-label={showNewPassword ? "Hide new password" : "Show new password"} aria-pressed={showNewPassword} className="absolute inset-y-0 right-0 flex items-center px-3 text-slate-500 hover:text-slate-900">
                  {showNewPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                </button>
              </span>
            </label>}
            {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
            <button disabled={busy} className="w-full rounded-lg bg-emerald-800 px-4 py-3 font-semibold text-white disabled:opacity-60">{busy ? "Verifying…" : otpPurpose === "unlock" ? "Verify, reset and unlock" : "Verify and continue"}</button>
          </form>
          <button type="button" disabled={busy} className="mt-3 w-full text-sm text-emerald-800 underline disabled:opacity-50" onClick={() => void requestOtp(otpPurpose, otpType)}>Resend code</button>
          <button type="button" className="mt-3 w-full rounded-lg border border-stone-300 px-4 py-2.5 text-sm" onClick={() => { setOtpOpen(false); setCode(""); }}>Cancel</button>
        </section>
      </div>}
    </main>
  );
}
