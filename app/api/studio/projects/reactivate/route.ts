import { NextResponse } from "next/server";
import { z } from "zod";
import { requireVerifiedStudio } from "@/lib/security/studioApiGuard";

const requestSchema = z.object({ projectId: z.string().uuid() });

export async function POST(request: Request) {
  const studio = await requireVerifiedStudio();
  if (!studio || !studio.profile.onboarding_complete) return NextResponse.json({ error: "Verified, onboarded studio session required." }, { status: 401 });
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid project reactivation request." }, { status: 400 });
  const { data, error } = await studio.supabase.rpc("reactivate_phase2_project", { p_project_id: parsed.data.projectId });
  if (error) {
    if (error.message.includes("project_cannot_reactivate")) {
      return NextResponse.json({ error: "This link can no longer be reactivated because its thumbnail retention window is too close to expiry." }, { status: 410 });
    }
    return NextResponse.json({ error: "Could not reactivate this project link." }, { status: 500 });
  }
  return NextResponse.json({ expiresAt: data });
}
