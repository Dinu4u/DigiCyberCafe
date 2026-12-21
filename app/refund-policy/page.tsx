import type { Metadata } from "next";
import { BackToHome } from "@/components/navigation/BackToHome";

export const metadata: Metadata = {
  title: "Refund and Cancellation Policy",
  description: "Refund, cancellation, and payment issue policy for DigiCyberCafe Photographer Studio.",
  alternates: { canonical: "/refund-policy" },
};

export default function RefundPolicyPage() {
  return <main className="mx-auto max-w-4xl px-5 py-12 sm:py-16">
    <BackToHome />
    <p className="mt-6 text-sm font-medium uppercase tracking-wide text-emerald-800">Photographer Studio</p>
    <h1 className="mt-2 text-4xl font-semibold tracking-tight text-slate-900">Refund &amp; Cancellation Policy</h1>
    <p className="mt-3 text-sm text-slate-500">Effective date: December 3, 2026</p>
    <div className="mt-8 space-y-7 leading-7 text-slate-600">
      <section>
        <h2 className="text-xl font-semibold text-slate-900">Operator and support</h2>
        <p className="mt-2">DigiCyberCafe is operated by Dinesh Kumar, Patna, Bihar — 800024. For billing or cancellation assistance, email <a className="underline" href="mailto:ecybercafe.official@gmail.com">ecybercafe.official@gmail.com</a> with your registered email address and Razorpay order or payment reference. Do not send passwords, OTPs, or card credentials.</p>
      </section>
      <section>
        <h2 className="text-xl font-semibold text-slate-900">Digital plans and project credits</h2>
        <p className="mt-2">Photographer Studio purchases are digital services: Starter Pass (₹149), Pro Studio (₹259), Annual Studio Pass (₹2,999), and the Extra Project add-on (₹59), plus the separately disclosed platform handling fee. A project credit is consumed when its project link is activated. Once the client link has been activated and its thumbnails generated for delivery, the purchase and consumed credit are non-refundable. Deleting a project does not restore its consumed credit.</p>
        <p className="mt-2">Before activation, contact support promptly if you believe a purchase was made in error. Requests are reviewed individually and remain subject to applicable consumer-protection laws. This policy does not limit rights that cannot legally be excluded.</p>
      </section>
      <section>
        <h2 className="text-xl font-semibold text-slate-900">Platform handling fees</h2>
        <p className="mt-2">The checkout displays the base price and platform handling fee separately before payment. Fees range from ₹3 to ₹75 depending on the selected product and are non-refundable after a successful payment, except where a refund is required by applicable law or an eligible duplicate/failed transaction is confirmed.</p>
      </section>
      <section>
        <h2 className="text-xl font-semibold text-slate-900">Failed, duplicate, or uncredited payments</h2>
        <p className="mt-2">If Razorpay or your bank reports a debit but checkout fails, a duplicate charge appears, or paid credits do not arrive, contact support with the order ID, payment ID, amount, date, and a redacted payment receipt. We will investigate and aim to resolve confirmed failed or duplicate charges within 5–7 business days. Any approved reversal is sent to the original payment method; the bank or payment provider may take additional time to post it.</p>
      </section>
      <section>
        <h2 className="text-xl font-semibold text-slate-900">Cancellation and link expiry</h2>
        <p className="mt-2">A project selection link normally remains active for 45 days and may be reactivated for 7 days by the studio if the retained thumbnails are still available. Link expiry or studio-initiated deletion does not itself qualify an activated project for a refund.</p>
      </section>
    </div>
  </main>;
}
