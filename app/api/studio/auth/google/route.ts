import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${request.nextUrl.origin}/studio/auth/callback` },
  });
  if (error || !data.url) return NextResponse.redirect(new URL("/studio/login?error=oauth", request.url));
  return NextResponse.redirect(data.url);
}
