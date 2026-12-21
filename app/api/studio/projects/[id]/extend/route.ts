import { NextResponse } from "next/server";
import { z } from "zod";
import { requireVerifiedStudio } from "@/lib/security/studioApiGuard";

const idSchema = z.string().uuid();

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const studio = await requireVerifiedStudio();
  if (!studio || !studio.profile.onboarding_complete) {
    return NextResponse.json({ error: "Verified, onboarded studio session required." }, { status: 401 });
  }
  const { id } = await context.params;
  const parsed = idSchema.safeParse(id);
  if (!parsed.success) return NextResponse.json({ error: "Invalid project reactivation request." }, { status: 400 });

  const { data, error } = await studio.supabase.rpc("reactivate_phase2_project", { p_project_id: parsed.data });
  if (error) {
    if (error.message.includes("project_cannot_reactivate")) {
      return NextResponse.json({ error: "This link can no longer be reactivated because its thumbnail retention window is too close to expiry." }, { status: 410 });
    }
    return NextResponse.json({ error: "Could not reactivate this project link." }, { status: 500 });
  }
  return NextResponse.json({ ok: true, expiresAt: data });
}
