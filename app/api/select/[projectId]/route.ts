import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

const uuidSchema = z.string().uuid();
const selectionSchema = z.object({
  photoId: z.string().min(1).max(255).refine((value) => !/[\u0000-\u001f\u007f/\\]/.test(value)),
  voter: z.string().trim().min(1).max(80),
  selected: z.boolean(),
});

export async function GET(_request: NextRequest, context: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await context.params;
  if (!uuidSchema.safeParse(projectId).success) return NextResponse.json({ error: "Album not found." }, { status: 404 });
  const { data, error } = await createSupabaseAdminClient().rpc("get_public_phase2_project", { p_project_id: projectId });
  if (error || !data) return NextResponse.json({ error: "Album not found or expired." }, { status: 404 });
  const project = data as {
    id: string;
    project_name: string;
    client1_name: string;
    client2_name: string;
    event_date: string;
    quota_limit: number;
    total_photos: number;
    expires_at: string;
    expired: boolean;
    studio_whatsapp: string | null;
    studio_name: string | null;
    photos: Array<{ filename: string; storage_key: string; client1_liked: boolean; client2_liked: boolean }>;
  };
  if (project.expired) return NextResponse.json({
    id: project.id,
    wedding_name: project.project_name,
    client_one_name: project.client1_name,
    client_two_name: project.client2_name,
    event_date: project.event_date,
    quota: project.quota_limit,
    expires_at: project.expires_at,
    expired: true,
    studio_whatsapp: project.studio_whatsapp,
    studio_name: project.studio_name,
    active: false,
    photos: [],
  });
  return NextResponse.json({
    id: project.id,
    wedding_name: project.project_name,
    client_one_name: project.client1_name,
    client_two_name: project.client2_name,
    event_date: project.event_date,
    quota: project.quota_limit,
    expires_at: project.expires_at,
    expired: false,
    studio_whatsapp: project.studio_whatsapp,
    studio_name: project.studio_name,
    active: true,
    photos: project.photos.map((photo) => ({
      id: photo.filename,
      original_filename: photo.filename,
      storage_path: `/api/select/${projectId}/photos/${encodeURIComponent(photo.filename)}`,
      category: "Family",
      client_one_selected: photo.client1_liked,
      client_two_selected: photo.client2_liked,
    })),
  });
}

export async function POST(request: NextRequest, context: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await context.params;
  if (!uuidSchema.safeParse(projectId).success) return NextResponse.json({ error: "Album not found." }, { status: 404 });
  const parsed = selectionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid selection." }, { status: 400 });
  const { data, error } = await createSupabaseAdminClient().rpc("update_public_phase2_selection", {
    p_project_id: projectId,
    p_filename: parsed.data.photoId,
    p_voter: parsed.data.voter,
    p_liked: parsed.data.selected,
  });
  if (error) {
    if (error.message.includes("quota_reached")) return NextResponse.json({ error: "Selection quota reached.", quotaReached: true }, { status: 409 });
    if (error.message.includes("selection_expired")) return NextResponse.json({ error: "Selection period ended." }, { status: 410 });
    return NextResponse.json({ error: "Could not save selection." }, { status: 400 });
  }
  const admin = createSupabaseAdminClient();
  const channel = admin.channel(`phase2-project:${projectId}`);
  const broadcast = await channel.send({ type: "broadcast", event: "selection-update", payload: { changed: true } });
  if (broadcast !== "ok") console.error("Could not broadcast a project selection update.", broadcast);
  await admin.removeChannel(channel);
  return NextResponse.json(data);
}
