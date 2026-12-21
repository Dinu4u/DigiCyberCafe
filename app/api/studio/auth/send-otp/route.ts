import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const otpSchema = z.object({
  email: z.string().email().max(254),
  type: z.enum(["signup", "email"]).default("email"),
});

export async function POST(request: Request) {
  const parsed = otpSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  const supabase = await createSupabaseServerClient();
  const email = parsed.data.email.trim().toLowerCase();
  const { error } = parsed.data.type === "signup"
    ? await supabase.auth.resend({ type: "signup", email })
    : await supabase.auth.signInWithOtp({
      email,
      options: { shouldCreateUser: false },
    });
  if (error) {
    console.error("Studio email verification code could not be sent.", {
      name: error.name,
      message: error.message,
      code: error.code,
      status: error.status,
    });
    let userMessage =
      "Could not send a code. Check the email and try again. If it keeps failing, check Supabase Auth email delivery and rate limits.";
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
  return NextResponse.json({ ok: true });
}
