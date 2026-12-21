import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  if (!code) return NextResponse.redirect(new URL("/studio/login?error=oauth", request.url));

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) return NextResponse.redirect(new URL("/studio/login?error=oauth", request.url));

  const { data: profile, error: profileError } = await supabase
    .from("studio_profiles")
    .select("email_verified, onboarding_complete")
    .maybeSingle();
  if (profileError || !profile) return NextResponse.redirect(new URL("/studio/login?error=profile", request.url));
  if (!profile.email_verified) {
    return NextResponse.redirect(new URL(`/studio/login?verify=1&email=${encodeURIComponent(data.user.email ?? "")}`, request.url));
  }
  return NextResponse.redirect(new URL(profile.onboarding_complete ? "/studio/dashboard" : "/studio/onboarding", request.url));
}
