"use client";

import { useState } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { ANNUAL_LOYALTY_DISCOUNTS, EXTRA_PROJECT_ADD_ON, SUBSCRIPTION_PLANS } from "@/types/subscription";
import RazorpayCheckoutButton from "@/components/saas/RazorpayCheckoutButton";
import { SITE_URL } from "@/lib/seo/site";

const loyaltyLadder = [
  { year: "Year 2", discount: `${ANNUAL_LOYALTY_DISCOUNTS[2]}%` },
  { year: "Year 3", discount: `${ANNUAL_LOYALTY_DISCOUNTS[3]}%` },
  { year: "Year 4", discount: `${ANNUAL_LOYALTY_DISCOUNTS[4]}%` },
  { year: "Year 5", discount: `${ANNUAL_LOYALTY_DISCOUNTS[5]}%` },
  { year: "Year 6+", discount: `${ANNUAL_LOYALTY_DISCOUNTS[6]}%` },
];

export function PricingTable({ initialReferralCode, inviteCode }: { initialReferralCode: string; inviteCode?: string }) {
  const [referralCode, setReferralCode] = useState(initialReferralCode);
  const [copyNotice, setCopyNotice] = useState("");
  const inviteUrl = inviteCode
    ? `${SITE_URL}/studio/pricing?ref=${encodeURIComponent(inviteCode)}`
    : "";

  async function copyInviteLink() {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopyNotice("Referral link copied.");
    } catch {
      setCopyNotice("Clipboard access was denied. Copy the link above manually.");
    }
  }

  return <main className="min-h-[70vh] bg-stone-50 px-4 py-12 text-slate-900 sm:px-7">
    <section className="mx-auto max-w-7xl">
      <p className="text-xs font-bold tracking-[0.18em] text-emerald-800">PHOTOGRAPHER STUDIO</p>
      <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">Simple studio pricing</h1>
      <p className="mt-3 max-w-2xl leading-7 text-slate-600">Every checkout shows the plan price and platform handling fee separately. UPI is available through Razorpay Checkout.</p>

      <label className="mt-6 block max-w-md text-sm font-medium">Referral code (optional)<input value={referralCode} onChange={(event) => setReferralCode(event.target.value)} maxLength={64} className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 font-normal" placeholder="Enter your photographer’s code" /></label>

      <div className="mt-8 grid gap-5 lg:grid-cols-3">
        {Object.values(SUBSCRIPTION_PLANS).map((plan) => <article key={plan.id} className={`flex flex-col rounded-2xl border bg-white p-6 shadow-sm ${plan.id === "pro" ? "border-emerald-700 ring-1 ring-emerald-700" : "border-stone-200"}`}>
          <h2 className="text-xl font-semibold">{plan.name}</h2>
          <p className="mt-1 text-sm text-slate-500">{plan.projectCredits} project credits · {plan.validityDays}-day validity</p>
          <p className="mt-5 text-3xl font-semibold">₹{plan.totalInr}<span className="ml-1 text-sm font-normal text-slate-500">/{plan.period === "year" ? "year" : "month"}</span></p>
          <dl className="mt-4 space-y-2 border-y border-stone-100 py-4 text-sm">
            <div className="flex justify-between"><dt>Base price</dt><dd>₹{plan.basePriceInr}</dd></div>
            <div className="flex justify-between"><dt>Platform handling fee</dt><dd>₹{plan.platformFeeInr}</dd></div>
            <div className="flex justify-between font-semibold"><dt>Total</dt><dd>₹{plan.totalInr}</dd></div>
          </dl>
          <ul className="my-5 flex-1 space-y-2 text-sm text-slate-600">
            <li className="flex gap-2"><Check size={17} className="shrink-0 text-emerald-700" /> Up to {plan.projectCredits} activated projects</li>
            <li className="flex gap-2"><Check size={17} className="shrink-0 text-emerald-700" /> Private client selection links</li>
            <li className="flex gap-2"><Check size={17} className="shrink-0 text-emerald-700" /> Thumbnail retention according to R2 lifecycle</li>
          </ul>
          <RazorpayCheckoutButton
            planId={plan.id}
            referralCode={referralCode.trim() || undefined}
            label={`Choose ${plan.name}`}
            className="w-full rounded-lg bg-emerald-800 px-4 py-3 font-semibold text-white disabled:opacity-50"
          />
        </article>)}
      </div>

      <section className="mt-8 grid gap-5 md:grid-cols-2">
        <article className="rounded-2xl border border-stone-200 bg-white p-6">
          <h2 className="text-xl font-semibold">Consecutive annual loyalty</h2>
          <p className="mt-1 text-sm text-slate-600">Automatically applied to the annual plan price on uninterrupted annual renewals; platform handling fee stays separate.</p>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">{loyaltyLadder.map((item) => <div key={item.year} className="rounded-lg bg-emerald-50 p-3 text-center"><p className="text-xs text-slate-600">{item.year}</p><p className="mt-1 font-semibold text-emerald-900">{item.discount} off</p></div>)}</div>
        </article>
        <article className="rounded-2xl border border-stone-200 bg-white p-6">
          <h2 className="text-xl font-semibold">Referral rewards</h2>
          <p className="mt-2 text-sm leading-6 text-slate-600">New studios using a referral code save 10% on Starter’s first month, 15% on Pro’s first month, or 20% on the Annual Pass’s first year. The referrer earns matching project credits: 2, 4, or 7 respectively, after the referred payment is captured.</p>
          <p className="mt-3 text-xs text-slate-500">Discount applies to the base plan price. Platform fee is not discounted.</p>
          {inviteUrl && <div className="mt-4 rounded-lg bg-stone-50 p-4">
            <label htmlFor="studio-referral-link" className="block text-sm font-medium">Your shareable studio referral link</label>
            <input id="studio-referral-link" readOnly value={inviteUrl} className="mt-2 w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-sm" />
            <button type="button" onClick={() => void copyInviteLink()} className="mt-2 rounded-md border border-emerald-800 px-3 py-2 text-sm font-medium text-emerald-900">Copy referral link</button>
            {copyNotice && <p role="status" className="mt-2 text-xs text-slate-600">{copyNotice}</p>}
          </div>}
        </article>
      </section>

      <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-6">
        <h2 className="text-lg font-semibold">{EXTRA_PROJECT_ADD_ON.name}</h2>
        <p className="mt-1 text-sm text-slate-600">₹{EXTRA_PROJECT_ADD_ON.basePriceInr} base + ₹{EXTRA_PROJECT_ADD_ON.platformFeeInr} platform fee = ₹{EXTRA_PROJECT_ADD_ON.totalInr}. Only active subscribers at zero credits can purchase one extra project credit.</p>
        <Link href="/studio/login" className="mt-3 inline-block text-sm font-medium text-emerald-800 underline">Sign in to manage your studio plan</Link>
      </section>
    </section>
  </main>;
}
