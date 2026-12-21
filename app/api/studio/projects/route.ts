import { NextResponse } from "next/server";
import { z } from "zod";
import { requireVerifiedStudio } from "@/lib/security/studioApiGuard";

const projectSchema = z.object({
  weddingName: z.string().trim().min(2).max(120),
  clientOneName: z.string().trim().min(1).max(80),
  clientTwoName: z.string().trim().min(1).max(80),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  quota: z.number().int().min(1).max(3000),
}).refine((value) => value.clientOneName.toLowerCase() !== value.clientTwoName.toLowerCase(), {
  message: "Client names must be distinct.",
});

export async function POST(request: Request) {
  const studio = await requireVerifiedStudio();
  if (!studio || !studio.profile.onboarding_complete) return NextResponse.json({ error: "Verified, onboarded studio session required." }, { status: 401 });
  const parsed = projectSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Complete every project field with valid values." }, { status: 400 });
  const date = new Date(`${parsed.data.eventDate}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== parsed.data.eventDate) {
    return NextResponse.json({ error: "Enter a valid event date." }, { status: 400 });
  }

  const { data, error } = await studio.supabase.rpc("create_phase2_project_draft", {
    p_project_name: parsed.data.weddingName,
    p_client1_name: parsed.data.clientOneName,
    p_client2_name: parsed.data.clientTwoName,
    p_event_date: parsed.data.eventDate,
    p_quota_limit: parsed.data.quota,
  });
  if (error || !data) {
    const quotaEmpty = error?.message.includes("project_quota_empty") ?? false;
    const subscriptionInactive = error?.message.includes("subscription_inactive") ?? false;
    return NextResponse.json({
      error: quotaEmpty ? "No project credits are available." : subscriptionInactive ? "An active subscription is required." : "Could not create the project.",
      addOnRequired: quotaEmpty,
    }, { status: quotaEmpty ? 402 : subscriptionInactive ? 403 : 500 });
  }
  return NextResponse.json({ id: data }, { status: 201 });
}
