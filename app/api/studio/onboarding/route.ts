import { NextResponse } from "next/server";
import { z } from "zod";
import { requireVerifiedStudio } from "@/lib/security/studioApiGuard";

const profileSchema = z.object({
  studioName: z.string().trim().min(2).max(100),
  ownerFullName: z.string().trim().min(2).max(100),
  whatsappNumber: z.string().trim().regex(/^\+?[1-9]\d{7,14}$/),
  city: z.string().trim().min(2).max(100),
});

export async function POST(request: Request) {
  const studio = await requireVerifiedStudio();
  if (!studio) return NextResponse.json({ error: "Verified studio session required." }, { status: 401 });
  const result = profileSchema.safeParse(await request.json().catch(() => null));
  if (!result.success) return NextResponse.json({ error: "Enter all required profile fields and a valid WhatsApp number." }, { status: 400 });

  const { error } = await studio.supabase.rpc("complete_studio_onboarding", {
    p_studio_name: result.data.studioName,
    p_owner_full_name: result.data.ownerFullName,
    p_whatsapp_number: result.data.whatsappNumber,
    p_city: result.data.city,
  });
  if (error) return NextResponse.json({ error: "Could not save your studio profile." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
