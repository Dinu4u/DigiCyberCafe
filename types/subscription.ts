export const SUBSCRIPTION_PLANS = {
  starter: {
    id: "starter",
    name: "Starter Pass",
    period: "month",
    validityDays: 30,
    projectCredits: 2,
    basePriceInr: 149,
    platformFeeInr: 5,
    totalInr: 154,
  },
  pro: {
    id: "pro",
    name: "Pro Studio",
    period: "month",
    validityDays: 30,
    projectCredits: 4,
    basePriceInr: 259,
    platformFeeInr: 8,
    totalInr: 267,
  },
  annual: {
    id: "annual",
    name: "Annual Studio Pass",
    period: "year",
    validityDays: 365,
    projectCredits: 7,
    basePriceInr: 2_999,
    platformFeeInr: 75,
    totalInr: 3_074,
  },
} as const;

export type SubscriptionPlanId = keyof typeof SUBSCRIPTION_PLANS;
export type CheckoutPlanId = SubscriptionPlanId | "extra_project";

export const EXTRA_PROJECT_ADD_ON = {
  id: "extra_project",
  name: "Extra Project",
  projectCredits: 1,
  basePriceInr: 59,
  platformFeeInr: 3,
  totalInr: 62,
} as const;

export const ANNUAL_LOYALTY_DISCOUNTS: Readonly<Record<number, number>> = {
  2: 10,
  3: 20,
  4: 40,
  5: 50,
  6: 60,
};

export function getAnnualLoyaltyDiscount(consecutiveYear: number): number {
  if (consecutiveYear >= 6) return 60;
  return ANNUAL_LOYALTY_DISCOUNTS[consecutiveYear] ?? 0;
}

export function getReferralDiscount(planId: SubscriptionPlanId): number {
  return { starter: 10, pro: 15, annual: 20 }[planId];
}

export function calculateCheckoutAmountInr(basePriceInr: number, platformFeeInr: number, discountPercent: number): number {
  const discountedBasePaise = Math.round(basePriceInr * 100 * (100 - discountPercent) / 100);
  return (discountedBasePaise + platformFeeInr * 100) / 100;
}
