import { redirect } from "next/navigation";
import { getStudioIdentity } from "@/lib/supabase/studio-session";

export const dynamic = "force-dynamic";

export default async function StudioPage() {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) {
    redirect("/studio/login?error=setup");
  }
  const identity = await getStudioIdentity();
  if (!identity) redirect("/studio/login");
  if (!identity.profile?.email_verified) redirect("/studio/login?verify=1");
  if (identity.profile.is_locked) redirect("/studio/login?locked=1");
  redirect(identity.profile.onboarding_complete ? "/studio/dashboard" : "/studio/onboarding");
}
