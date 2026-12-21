import { NextResponse } from "next/server";
import { z } from "zod";
import { requireVerifiedStudio } from "@/lib/security/studioApiGuard";
import { deleteR2ProjectObjects } from "@/lib/storage/r2Client";

const requestSchema = z.object({ projectId: z.string().uuid(), confirm: z.literal(true) });

export async function POST(request: Request) {
  const studio = await requireVerifiedStudio();
  if (!studio || !studio.profile.onboarding_complete) return NextResponse.json({ error: "Verified, onboarded studio session required." }, { status: 401 });
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Confirm the project deletion to continue." }, { status: 400 });

  const { data: project, error: projectError } = await studio.supabase
    .from("projects")
    .select("id, status")
    .eq("id", parsed.data.projectId)
    .eq("unique_user_id", studio.uniqueUserId)
    .maybeSingle();
  if (projectError) return NextResponse.json({ error: "Could not verify project ownership." }, { status: 500 });
  if (!project) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  const { error: deleteError } = await studio.supabase.rpc("mark_phase2_project_deleted", { p_project_id: project.id });
  if (deleteError) return NextResponse.json({ error: "Could not disable the project link." }, { status: 500 });
  try {
    await deleteR2ProjectObjects(studio.uniqueUserId, project.id);
  } catch (error) {
    console.error("Project link was disabled, but R2 thumbnail deletion failed.", error);
    return NextResponse.json({ error: "The link is disabled, but thumbnail deletion failed. Retry deletion to finish cleanup. No project credit is refunded." }, { status: 503 });
  }
  return NextResponse.json({ ok: true, creditRefunded: false });
}
