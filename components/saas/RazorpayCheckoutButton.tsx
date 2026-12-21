"use client";

import Script from "next/script";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import type { CheckoutPlanId } from "@/types/subscription";

type CheckoutResult = { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string };
type CheckoutOptions = {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  method: { upi: boolean };
  prefill: { email?: string };
  config: { display: { blocks: Record<string, { name: string; instruments: Array<{ method: string }> }>; sequence: string[]; preferences: { show_default_blocks: boolean } } };
  handler(response: CheckoutResult): void;
  modal: { ondismiss(): void };
};

declare global {
  interface Window {
    Razorpay?: new (options: CheckoutOptions) => { open(): void };
  }
}

export default function RazorpayCheckoutButton({
  planId,
  label,
  referralCode,
  className = "",
}: {
  planId: CheckoutPlanId;
  label: string;
  referralCode?: string;
  className?: string;
}) {
  const router = useRouter();
  const requestKey = useRef<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [notice, setNotice] = useState("");

  async function checkout() {
    if (!window.Razorpay || busy) return;
    setBusy(true);
    setError("");
    setNeedsLogin(false);
    setNotice("");
    requestKey.current ??= crypto.randomUUID();
    try {
      const response = await fetch("/api/razorpay/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planId: planId === "extra_project" ? "ADDON" : planId.toUpperCase(),
          requestKey: requestKey.current,
          ...(referralCode ? { referralCode } : {}),
        }),
      });
      const order = await response.json() as { keyId?: string; orderId?: string; amountInPaisa?: number; error?: string };
      if (response.status === 401) {
        setNeedsLogin(true);
        throw new Error("Sign in to your verified photographer account to continue.");
      }
      if (!response.ok || !order.keyId || !order.orderId || !order.amountInPaisa) {
        throw new Error(order.error ?? "Could not start secure checkout.");
      }
      const checkoutWindow = new window.Razorpay({
        key: order.keyId,
        amount: order.amountInPaisa,
        currency: "INR",
        name: "DigiCyberCafe Photographer Studio",
        description: planId === "extra_project" ? "One extra project credit" : "Studio subscription",
        order_id: order.orderId,
        method: { upi: true },
        prefill: {},
        config: {
          display: {
            blocks: { upi: { name: "Pay using UPI", instruments: [{ method: "upi" }] } },
            sequence: ["block.upi"],
            preferences: { show_default_blocks: true },
          },
        },
        handler() {
          requestKey.current = null;
          setNotice("Payment submitted. Your verified Razorpay webhook will update the studio credits shortly.");
          setBusy(false);
          window.setTimeout(() => router.refresh(), 2500);
        },
        modal: {
          ondismiss() {
            setBusy(false);
          },
        },
      });
      checkoutWindow.open();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not start secure checkout.");
      setBusy(false);
    }
  }

  return <>
    <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" onLoad={() => setLoaded(true)} onError={() => setError("Could not load Razorpay Checkout. Refresh and try again.")} />
    <button type="button" disabled={!loaded || busy} onClick={() => void checkout()} className={className} aria-busy={busy}>
      {busy ? "Starting secure checkout…" : loaded ? label : "Loading secure checkout…"}
    </button>
    {error && <span role="alert" className="mt-2 block text-sm text-red-700">{error}</span>}
    {needsLogin && <Link href="/studio/login" className="mt-2 block text-sm font-medium text-emerald-800 underline">Sign in to continue</Link>}
    {notice && <span role="status" className="mt-2 block text-sm text-emerald-800">{notice}</span>}
  </>;
}
