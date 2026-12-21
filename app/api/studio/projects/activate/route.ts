import { NextResponse } from "next/server";
import { z } from "zod";
import { requireVerifiedStudio } from "@/lib/security/studioApiGuard";
import { assertR2ObjectMatches } from "@/lib/storage/r2Client";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

const activationSchema = z.object({ projectId: z.string().uuid(), coverFilename: z.string().min(1).max(255).optional() });

export async function POST(request: Request) {
  const studio = await requireVerifiedStudio();
  if (!studio || !studio.profile.onboarding_complete) return NextResponse.json({ error: "Verified, onboarded studio session required." }, { status: 401 });
  const parsed = activationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid project activation request." }, { status: 400 });

  const { data: project, error: projectError } = await studio.supabase
    .from("projects")
    .select("id, status, unique_user_id, client1_name, client2_name")
    .eq("id", parsed.data.projectId)
    .eq("unique_user_id", studio.uniqueUserId)
    .maybeSingle();
  if (projectError) return NextResponse.json({ error: "Could not verify project ownership." }, { status: 500 });
  if (!project) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (project.unique_user_id !== studio.uniqueUserId) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (project.status !== "DRAFT") return NextResponse.json({ error: "Only draft projects can be activated." }, { status: 403 });

  const { data: uploads, error: uploadsError } = await studio.supabase
    .from("project_uploads")
    .select("filename, storage_key, expected_size")
    .eq("project_id", project.id);
  if (uploadsError) return NextResponse.json({ error: "Could not verify the uploaded photo manifest." }, { status: 500 });
  if (!uploads?.length) return NextResponse.json({ error: "Upload at least one photo before activation." }, { status: 400 });
  const coverFilename = parsed.data.coverFilename ?? uploads[0].filename;
  if (!uploads.some((upload) => upload.filename === coverFilename)) {
    return NextResponse.json({ error: "Choose a cover photo from the uploaded project manifest." }, { status: 400 });
  }

  try {
    for (let offset = 0; offset < uploads.length; offset += 20) {
      const batch = uploads.slice(offset, offset + 20);
      const valid = await Promise.all(batch.map((upload) => assertR2ObjectMatches(upload.storage_key, upload.expected_size)));
      const missingIndex = valid.findIndex((exists) => !exists);
      if (missingIndex !== -1) {
        return NextResponse.json({ error: `Upload did not complete for ${batch[missingIndex].filename}. Retry that photo before activation.` }, { status: 409 });
      }
    }
  } catch (error) {
    console.error("R2 upload verification failed during activation.", error);
    return NextResponse.json({ error: "Could not verify Cloudflare R2 uploads. Please retry activation." }, { status: 503 });
  }

  const { data, error } = await createSupabaseAdminClient().rpc("activate_phase2_project", {
    p_project_id: project.id,
    p_unique_user_id: studio.uniqueUserId,
    p_cover_photo_url: `/api/select/${project.id}/photos/${encodeURIComponent(coverFilename)}`,
  });
  if (error || !data) {
    if (error?.message.includes("project_quota_empty")) {
      return NextResponse.json({ error: "No project credits are available.", addOnRequired: true }, { status: 402 });
    }
    if (error?.message.includes("project_not_draft")) return NextResponse.json({ error: "This project has already been activated." }, { status: 403 });
    console.error("Could not atomically activate project.", error);
    return NextResponse.json({ error: "Could not activate this project." }, { status: 500 });
  }
  return NextResponse.json({
    ...data,
    ok: true,
    client1Url: `/select/${project.id}?user=${encodeURIComponent(project.client1_name)}`,
    client2Url: `/select/${project.id}?user=${encodeURIComponent(project.client2_name)}`,
  });
}
