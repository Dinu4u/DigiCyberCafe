import { PricingTable } from "@/components/saas/PricingTable";

type PricingSearchParams = {
  ref?: string | string[];
  invite?: string | string[];
};

export default async function StudioPricingPage({ searchParams }: { searchParams: Promise<PricingSearchParams> }) {
  const params = await searchParams;
  return <PricingTable
    initialReferralCode={typeof params.ref === "string" ? params.ref : ""}
    inviteCode={typeof params.invite === "string" ? params.invite : undefined}
  />;
}
