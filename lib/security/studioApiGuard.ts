import { requireStudioIdentity } from "@/lib/supabase/studio-session";

export async function requireVerifiedStudio() {
  const identity = await requireStudioIdentity();
  if (!identity) return null;
  return {
    supabase: identity.supabase,
    uniqueUserId: identity.profile.unique_user_id,
    profile: identity.profile,
  };
}
