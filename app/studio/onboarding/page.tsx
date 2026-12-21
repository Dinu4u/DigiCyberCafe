"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

export default function StudioOnboardingPage() {
  const router = useRouter();
  const [values, setValues] = useState({ studioName: "", ownerFullName: "", whatsappNumber: "", city: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/studio/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const body = await response.json() as { error?: string };
      if (!response.ok) throw new Error(body.error ?? "Could not save your profile.");
      router.replace("/studio/dashboard");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  }

  return <main className="min-h-[70vh] bg-stone-50 px-4 py-12 text-slate-900">
    <section className="mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-7 shadow-sm sm:p-9">
      <p className="text-xs font-bold tracking-[0.18em] text-emerald-800">ONE-TIME SETUP</p>
      <h1 className="mt-2 text-3xl font-semibold">Set up your photographer profile</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">These details are required before you can enter your studio dashboard.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <label className="block text-sm font-medium">Studio name<input required minLength={2} maxLength={100} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2.5" value={values.studioName} onChange={(event) => setValues({ ...values, studioName: event.target.value })} /></label>
        <label className="block text-sm font-medium">Owner full name<input required minLength={2} maxLength={100} autoComplete="name" className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2.5" value={values.ownerFullName} onChange={(event) => setValues({ ...values, ownerFullName: event.target.value })} /></label>
        <label className="block text-sm font-medium">WhatsApp number<input required type="tel" inputMode="tel" placeholder="+919876543210" className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2.5" value={values.whatsappNumber} onChange={(event) => setValues({ ...values, whatsappNumber: event.target.value })} /><span className="mt-1 block text-xs text-slate-500">Include country code, e.g. +91 for India.</span></label>
        <label className="block text-sm font-medium">City<input required minLength={2} maxLength={100} autoComplete="address-level2" className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2.5" value={values.city} onChange={(event) => setValues({ ...values, city: event.target.value })} /></label>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-emerald-800 px-4 py-3 font-semibold text-white disabled:opacity-60">{busy ? "Saving…" : "Save profile and continue"}</button>
      </form>
      <Link href="/studio/login" className="mt-4 inline-block text-sm text-slate-600 underline">Back to sign in</Link>
    </section>
  </main>;
}
