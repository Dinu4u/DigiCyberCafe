import { NextResponse } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";

const verificationSchema = z.object({
  email: z.string().email().max(254),
  token: z.string().regex(/^\d{6}$/),
  type: z.enum(["signup", "email"]),
});

export async function POST(request: Request) {
  const parsed = verificationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Enter the 6-digit code sent to your email." }, { status: 400 });

  const email = parsed.data.email.trim().toLowerCase();
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.verifyOtp({ email, token: parsed.data.token, type: parsed.data.type });
  if (error || !data.user || data.user.email?.toLowerCase() !== email) {
    return NextResponse.json({ error: "That code is invalid or expired. Request a new code and try again." }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { error: verifiedError } = await admin.rpc("mark_studio_email_verified", { p_user_id: data.user.id });
  if (verifiedError) return NextResponse.json({ error: "The code was accepted but account verification could not be saved." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
