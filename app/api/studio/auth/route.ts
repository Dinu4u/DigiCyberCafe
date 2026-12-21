import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";

const credentialsSchema = z.object({
  action: z.literal("password"),
  email: z.string().email().max(254),
  password: z.string().min(1).max(128),
});

const unlockSchema = z.object({
  action: z.literal("unlock"),
  password: z.string().min(8).max(16),
});

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const credentials = credentialsSchema.safeParse(body);
  const unlock = unlockSchema.safeParse(body);

  if (credentials.success) {
    const email = credentials.data.email.trim().toLowerCase();
    const admin = createSupabaseAdminClient();
    const { data: profile, error: profileError } = await admin
      .from("studio_profiles")
      .select("unique_user_id, is_locked, email_verified")
      .eq("email", email)
      .maybeSingle();
    if (profileError) return NextResponse.json({ error: "Could not verify account status." }, { status: 500 });
    if (profile?.is_locked) {
      return NextResponse.json({ error: "Account locked due to 3 failed attempts. Verify your Gmail via OTP to reset your password and unlock.", locked: true }, { status: 423 });
    }
    if (profile && !profile.email_verified) {
      return NextResponse.json({ error: "Verify your Gmail with the emailed code before continuing.", verificationRequired: true }, { status: 403 });
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password: credentials.data.password });
    if (error || !data.user) {
      const { data: failedAttempts, error: attemptError } = await admin.rpc("record_studio_failed_login", { p_email: email });
      if (attemptError) return NextResponse.json({ error: "Could not update the login security state." }, { status: 500 });
      const locked = Number(failedAttempts) >= 3;
      return NextResponse.json({
        error: locked
          ? "Account locked due to 3 failed attempts. Verify your Gmail via OTP to reset your password and unlock."
          : "Email or password is incorrect.",
        locked,
      }, { status: locked ? 423 : 401 });
    }

    const { data: currentProfile, error: currentProfileError } = await admin
      .from("studio_profiles")
      .select("email_verified")
      .eq("unique_user_id", data.user.id)
      .maybeSingle();
    if (currentProfileError || !currentProfile?.email_verified) {
      await supabase.auth.signOut();
      return NextResponse.json({ error: "Verify your Gmail with the emailed code before continuing.", verificationRequired: true }, { status: 403 });
    }
    const { data: loginAllowed, error: loginStateError } = await admin.rpc("complete_studio_password_login", { p_user_id: data.user.id });
    if (loginStateError || loginAllowed !== true) {
      await supabase.auth.signOut();
      if (loginStateError) return NextResponse.json({ error: "Could not verify the account security state." }, { status: 500 });
      return NextResponse.json({ error: "Account locked due to 3 failed attempts. Verify your Gmail via OTP to reset your password and unlock.", locked: true }, { status: 423 });
    }
    return NextResponse.json({ ok: true });
  }

  if (unlock.success) {
    const supabase = await createSupabaseServerClient();
    const { data: { user }, error: userError } = await supabase.auth.getUser();
    if (userError || !user) return NextResponse.json({ error: "Verify the Gmail code first." }, { status: 401 });
    const { error: passwordError } = await supabase.auth.updateUser({ password: unlock.data.password });
    if (passwordError) return NextResponse.json({ error: "Could not reset the password." }, { status: 400 });
    const admin = createSupabaseAdminClient();
    const { error: resetError } = await admin.rpc("reset_studio_lockout", { p_user_id: user.id });
    if (resetError) return NextResponse.json({ error: "Password changed, but account unlock failed. Contact support." }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (typeof body === "object" && body !== null && "action" in body && body.action === "unlock") {
    return NextResponse.json({ error: "New password must be between 8 and 16 characters." }, { status: 400 });
  }

  return NextResponse.json({ error: "Invalid authentication request." }, { status: 400 });
}
