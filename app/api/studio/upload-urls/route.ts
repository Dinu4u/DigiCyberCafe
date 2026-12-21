import { NextResponse } from "next/server";
import { z } from "zod";
import { requireVerifiedStudio } from "@/lib/security/studioApiGuard";
import { createR2UploadUrl, deriveR2OwnerKey, getR2ObjectStatus } from "@/lib/storage/r2Client";

const requestSchema = z.object({
  projectId: z.string().uuid(),
  files: z.array(z.object({
    filename: z.string().min(1).max(255),
    size: z.number().int().min(1).max(102400),
  })).min(1).max(3000),
});

export async function POST(request: Request) {
  const studio = await requireVerifiedStudio();
  if (!studio || !studio.profile.onboarding_complete) return NextResponse.json({ error: "Verified, onboarded studio session required." }, { status: 401 });
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid upload manifest." }, { status: 400 });
  if (new Set(parsed.data.files.map((file) => file.filename)).size !== parsed.data.files.length) {
    return NextResponse.json({ error: "Photo filenames must be unique within the project." }, { status: 400 });
  }
  const totalBytes = parsed.data.files.reduce((sum, file) => sum + file.size, 0);
  if (totalBytes > 251_658_240) return NextResponse.json({ error: "Photo batch exceeds the 240 MB project limit." }, { status: 413 });

  const { data: project, error: projectError } = await studio.supabase
    .from("projects")
    .select("id, status, unique_user_id")
    .eq("id", parsed.data.projectId)
    .eq("unique_user_id", studio.uniqueUserId)
    .maybeSingle();
  if (projectError) return NextResponse.json({ error: "Could not verify project ownership." }, { status: 500 });
  if (!project) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (project.status !== "DRAFT") return NextResponse.json({ error: "Active projects cannot be modified or re-uploaded." }, { status: 403 });

  const uploads = parsed.data.files.map((file) => {
    const filename = file.filename.replace(/\\/g, "/").split("/").at(-1)?.replace(/[\u0000-\u001f\u007f]/g, "") ?? "";
    if (!filename || filename !== file.filename) return null;
    return {
      filename,
      size: file.size,
      key: `projects/${deriveR2OwnerKey(studio.uniqueUserId)}/${project.id}/${filename}.webp`,
    };
  });
  if (uploads.some((file) => file === null)) {
    return NextResponse.json({ error: "Photo filenames cannot contain path separators or control characters." }, { status: 400 });
  }
  const validUploads = uploads.filter((file): file is NonNullable<typeof file> => file !== null);

  const { error: reserveError } = await studio.supabase.rpc("reserve_phase2_project_uploads", {
    p_project_id: project.id,
    p_files: validUploads,
  });
  if (reserveError) {
    if (reserveError.message.includes("project_upload_limit")) {
      return NextResponse.json({ error: "Project uploads are limited to 3,000 photos and 240 MB." }, { status: 413 });
    }
    if (reserveError.message.includes("project_not_draft")) {
      return NextResponse.json({ error: "Active projects cannot be modified or re-uploaded." }, { status: 403 });
    }
    return NextResponse.json({ error: "Could not reserve photo filenames. Check for duplicate filenames." }, { status: 400 });
  }

  try {
    const statuses = await Promise.all(validUploads.map(async (file) => ({
      file,
      status: await getR2ObjectStatus(file.key, file.size),
    })));
    if (statuses.some(({ status }) => status === "mismatch")) {
      return NextResponse.json({ error: "A previously uploaded thumbnail does not match its reserved file. Delete this draft and create a fresh project." }, { status: 409 });
    }
    const completedUploads = statuses
      .filter(({ status }) => status === "matching")
      .map(({ file }) => file.filename);
    const signedUploads = await Promise.all(statuses.filter(({ status }) => status === "missing").map(async ({ file }) => {
      const signed = await createR2UploadUrl(file.key, file.size);
      return {
        filename: file.filename,
        size: file.size,
        uploadUrl: signed.url,
        publicUrl: `/api/select/${project.id}/photos/${encodeURIComponent(file.filename)}`,
        headers: signed.headers,
      };
    }));
    return NextResponse.json({ urls: signedUploads, completedUploads });
  } catch (error) {
    console.error("Could not generate Cloudflare R2 upload URLs.", error);
    return NextResponse.json({ error: "Could not prepare secure photo uploads." }, { status: 503 });
  }
}
