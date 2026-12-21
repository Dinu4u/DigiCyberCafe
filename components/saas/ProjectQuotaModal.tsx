"use client";

import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import Link from "next/link";
import RazorpayCheckoutButton from "@/components/saas/RazorpayCheckoutButton";

export default function ProjectQuotaModal({ onClose }: { onClose(): void }) {
  const router = useRouter();
  return <div className="fixed inset-0 z-[120] grid place-items-center bg-slate-950/60 p-4" role="dialog" aria-modal="true" aria-labelledby="quota-heading">
    <section className="relative w-full max-w-lg rounded-2xl bg-white p-7 text-slate-900 shadow-xl">
      <button type="button" onClick={onClose} aria-label="Close quota dialog" className="absolute right-4 top-4 rounded-full p-2 text-slate-500 hover:bg-stone-100"><X size={19} /></button>
      <p className="text-xs font-bold tracking-[0.18em] text-emerald-800">PROJECT CREDITS</p>
      <h2 id="quota-heading" className="mt-2 text-2xl font-semibold">You’ve used your available credits</h2>
      <p className="mt-2 text-sm leading-6 text-slate-600">Add one project credit for ₹59 + ₹3 platform fee = ₹62 total. Available only while your subscription is active.</p>
      <RazorpayCheckoutButton
        planId="extra_project"
        label="Add 1 project credit · ₹62"
        className="mt-5 w-full rounded-lg bg-emerald-800 px-4 py-3 font-semibold text-white disabled:opacity-50"
      />
      <button type="button" onClick={() => { onClose(); router.refresh(); }} className="mt-4 w-full rounded-lg border border-stone-300 px-4 py-2.5 text-sm font-medium">Refresh credits</button>
      <Link href="/studio/pricing" className="mt-4 block text-center text-sm text-emerald-800 underline">View subscription plans</Link>
    </section>
  </div>;
}
