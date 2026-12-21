import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";

const googleTokenSchema = z.object({ credential: z.string().min(100).max(10_000) });

export async function POST(request: Request) {
  const parsed = googleTokenSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Google did not provide a valid identity token." }, { status: 400 });
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithIdToken({ provider: "google", token: parsed.data.credential });
  if (error || !data.user?.email) return NextResponse.json({ error: "Google sign-in could not be verified." }, { status: 401 });
  const admin = createSupabaseAdminClient();
  const { data: profile, error: profileError } = await admin
    .from("studio_profiles")
    .select("email_verified")
    .eq("unique_user_id", data.user.id)
    .maybeSingle();
  if (profileError || !profile) return NextResponse.json({ error: "Could not load studio account." }, { status: 500 });
  return NextResponse.json({ email: data.user.email, emailVerified: profile.email_verified });
}
