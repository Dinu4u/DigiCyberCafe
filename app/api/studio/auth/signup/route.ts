import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const signupSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(8).max(16),
});

export async function POST(request: Request) {
  const parsed = signupSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid Gmail address and a password between 8 and 16 characters." }, { status: 400 });
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email.trim().toLowerCase(),
    password: parsed.data.password,
  });
  if (error) {
    console.error("Studio account signup failed.", {
      name: error.name,
      message: error.message,
      code: error.code,
      status: error.status,
    });
    let userMessage =
      "Could not create the account. If you have tried this email before, sign in or resend its verification code. Otherwise check the email and Supabase Auth email settings.";
    if (error.code === "otp_disabled") {
      userMessage =
        "Email OTP is disabled in Supabase Auth. Enable Email signups and Email OTP, then try again.";
    } else if (error.code === "over_email_send_rate_limit") {
      userMessage =
        "The Supabase email rate limit was reached. Wait briefly, then try again.";
    } else if (error.status === 500) {
      userMessage =
        "Supabase could not deliver the email. Check SMTP or the project email provider settings.";
    }
    return NextResponse.json({
      error: userMessage,
      code: error.code,
    }, { status: 400 });
  }
  return NextResponse.json({ ok: true }, { status: 201 });
}
