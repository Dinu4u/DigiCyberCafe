import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function getStudioIdentity() {
  const supabase = await createSupabaseServerClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) return null;
  const { data: profile, error: profileError } = await supabase
    .from("studio_profiles")
    .select("unique_user_id, email, studio_name, owner_full_name, whatsapp_number, city, email_verified, onboarding_complete, is_locked, available_project_credits")
    .maybeSingle();
  if (profileError) throw new Error("Could not load the studio profile.");
  return { supabase, user, profile };
}

export async function requireStudioIdentity() {
  const identity = await getStudioIdentity();
  if (!identity) return null;
  const { profile } = identity;
  if (!profile || !profile.email_verified || profile.is_locked || profile.unique_user_id !== identity.user.id) return null;
  return { ...identity, profile };
}

export async function requireOnboardedStudioIdentity() {
  const identity = await requireStudioIdentity();
  if (!identity?.profile?.onboarding_complete) return null;
  return identity;
}

export async function requireStudioPage() {
  const identity = await getStudioIdentity();
  if (!identity) redirect("/studio/login");
  if (!identity.profile?.email_verified) redirect("/studio/login?verify=1");
  if (identity.profile.is_locked) redirect("/studio/login?locked=1");
  if (!identity.profile.onboarding_complete) redirect("/studio/onboarding");
  return identity;
}
