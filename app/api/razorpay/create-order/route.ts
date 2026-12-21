import { randomUUID } from "node:crypto";
import Razorpay from "razorpay";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireVerifiedStudio } from "@/lib/security/studioApiGuard";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import {
  calculateCheckoutAmountInr,
  EXTRA_PROJECT_ADD_ON,
  getAnnualLoyaltyDiscount,
  getReferralDiscount,
  SUBSCRIPTION_PLANS,
  type CheckoutPlanId,
  type SubscriptionPlanId,
} from "@/types/subscription";

const requestSchema = z.object({
  planId: z.enum(["STARTER", "PRO", "ANNUAL", "ADDON"]),
  requestKey: z.string().uuid().optional(),
  referralCode: z.string().trim().min(1).max(64).optional(),
});

const PLAN_IDS = {
  STARTER: "starter",
  PRO: "pro",
  ANNUAL: "annual",
  ADDON: "extra_project",
} as const;

function getGateway() {
  const keyId = process.env.RAZORPAY_KEY_ID;
  const keySecret = process.env.RAZORPAY_KEY_SECRET;
  if (!keyId || !keySecret) throw new Error("Razorpay is not configured.");
  return { keyId, client: new Razorpay({ key_id: keyId, key_secret: keySecret }) };
}

export async function POST(request: Request) {
  const studio = await requireVerifiedStudio();
  if (!studio) return NextResponse.json({ error: "Verified studio session required." }, { status: 401 });
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid checkout request." }, { status: 400 });
  const planId = PLAN_IDS[parsed.data.planId];
  const requestKey = parsed.data.requestKey ?? randomUUID();
  const referralCode = parsed.data.referralCode;

  const admin = createSupabaseAdminClient();
  const { data: subscription, error: subscriptionError } = await admin
    .from("subscriptions")
    .select("plan_id, credits_balance, status, expires_at, consecutive_years, first_paid_at")
    .eq("unique_user_id", studio.uniqueUserId)
    .maybeSingle();
  if (subscriptionError || !subscription) return NextResponse.json({ error: "Could not load subscription details." }, { status: 500 });

  const { data: previousOrder, error: previousOrderError } = await admin
    .from("razorpay_orders")
    .select("razorpay_order_id, plan_id, amount_paise, status")
    .eq("unique_user_id", studio.uniqueUserId)
    .eq("request_key", requestKey)
    .maybeSingle();
  if (previousOrderError) return NextResponse.json({ error: "Could not check checkout idempotency." }, { status: 500 });
  if (previousOrder) {
    if (previousOrder.plan_id !== planId) return NextResponse.json({ error: "This checkout request key was already used for a different plan." }, { status: 409 });
    if (previousOrder.status === "CAPTURED") return NextResponse.json({ error: "This order has already been paid." }, { status: 409 });
    const keyId = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || process.env.RAZORPAY_KEY_ID;
    if (!keyId) return NextResponse.json({ error: "Razorpay is not configured." }, { status: 503 });
    return NextResponse.json({
      keyId,
      orderId: previousOrder.razorpay_order_id,
      amountInPaisa: previousOrder.amount_paise,
    });
  }

  let basePriceInr: number;
  let platformFeeInr: number;
  let creditsGranted: number;
  let validityDays: number;
  let discountPercent = 0;
  let consecutiveYears = 0;
  let referralUserId: string | null = null;
  let referralCredits = 0;

  if (planId === "extra_project") {
    const validSubscription = subscription.status === "ACTIVE"
      && subscription.expires_at !== null
      && new Date(subscription.expires_at).getTime() > Date.now();
    if (!validSubscription || !subscription.plan_id || subscription.credits_balance !== 0) {
      return NextResponse.json({ error: "The add-on is available only to an active base subscriber with zero credits." }, { status: 400 });
    }
    basePriceInr = EXTRA_PROJECT_ADD_ON.basePriceInr;
    platformFeeInr = EXTRA_PROJECT_ADD_ON.platformFeeInr;
    creditsGranted = EXTRA_PROJECT_ADD_ON.projectCredits;
    validityDays = 0;
  } else {
    const plan = SUBSCRIPTION_PLANS[planId as SubscriptionPlanId];
    basePriceInr = plan.basePriceInr;
    platformFeeInr = plan.platformFeeInr;
    creditsGranted = plan.projectCredits;
    validityDays = plan.validityDays;

    if (planId === "annual") {
      const currentAnnualSubscription = subscription.plan_id === "annual"
        && subscription.status === "ACTIVE"
        && subscription.expires_at !== null
        && new Date(subscription.expires_at).getTime() > Date.now();
      consecutiveYears = currentAnnualSubscription ? subscription.consecutive_years + 1 : 1;
      discountPercent = currentAnnualSubscription ? getAnnualLoyaltyDiscount(consecutiveYears) : 0;
    }

    if (referralCode && !subscription.first_paid_at) {
      const { data: referrer, error: referralError } = await admin
        .from("subscriptions")
        .select("unique_user_id")
        .eq("referral_code", referralCode.toLowerCase())
        .maybeSingle();
      if (referralError) return NextResponse.json({ error: "Could not validate referral code." }, { status: 500 });
      if (!referrer || referrer.unique_user_id === studio.uniqueUserId) {
        return NextResponse.json({ error: "Referral code is invalid or cannot be used for your own account." }, { status: 400 });
      }
      referralUserId = referrer.unique_user_id;
      referralCredits = creditsGranted;
      if (discountPercent === 0) discountPercent = getReferralDiscount(planId as SubscriptionPlanId);
    }
  }

  const amountInr = calculateCheckoutAmountInr(basePriceInr, platformFeeInr, discountPercent);
  const amountPaise = Math.round(amountInr * 100);
  let gateway: ReturnType<typeof getGateway>;
  try {
    gateway = getGateway();
  } catch {
    return NextResponse.json({ error: "Online payments are not configured yet." }, { status: 503 });
  }

  let razorpayOrder: { id: string };
  try {
    razorpayOrder = await gateway.client.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: requestKey,
      notes: { plan_id: parsed.data.planId, referral_code: referralCode ?? "" },
    });
  } catch (error) {
    console.error("Razorpay order creation failed.", error);
    return NextResponse.json({ error: "Razorpay could not create the payment order." }, { status: 502 });
  }

  const { error: saveOrderError } = await admin.from("razorpay_orders").insert({
    razorpay_order_id: razorpayOrder.id,
    unique_user_id: studio.uniqueUserId,
    request_key: requestKey,
    plan_id: planId as CheckoutPlanId,
    amount_paise: amountPaise,
    base_price_paise: basePriceInr * 100,
    platform_fee_paise: platformFeeInr * 100,
    discount_percent: discountPercent,
    credits_granted: creditsGranted,
    validity_days: validityDays,
    consecutive_years: consecutiveYears,
    referral_user_id: referralUserId,
    referral_credits: referralCredits,
  });
  if (saveOrderError) {
    console.error("Could not save Razorpay order metadata.", saveOrderError);
    return NextResponse.json({ error: "Could not safely persist payment metadata. Do not retry payment; contact support." }, { status: 500 });
  }

  return NextResponse.json({
    keyId: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || gateway.keyId,
    orderId: razorpayOrder.id,
    amountInPaisa: amountPaise,
    basePriceInr,
    platformFeeInr,
    discountPercent,
    totalInr: amountInr,
  });
}
