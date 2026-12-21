import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getR2Object } from "@/lib/storage/r2Client";

const paramsSchema = z.object({
  projectId: z.string().uuid(),
  filename: z.string().min(1).max(255).refine((value) => !/[\u0000-\u001f\u007f/\\]/.test(value)),
});

export async function GET(_request: NextRequest, context: { params: Promise<{ projectId: string; filename: string }> }) {
  const parsed = paramsSchema.safeParse(await context.params);
  if (!parsed.success) return NextResponse.json({ error: "Thumbnail not found." }, { status: 404 });

  const { data: storageKey, error } = await createSupabaseAdminClient().rpc("get_public_phase2_photo", {
    p_project_id: parsed.data.projectId,
    p_filename: parsed.data.filename,
  });
  if (error || typeof storageKey !== "string") return NextResponse.json({ error: "Thumbnail not found or expired." }, { status: 404 });

  try {
    const thumbnail = await getR2Object(storageKey);
    return new Response(Buffer.from(thumbnail.body), {
      headers: {
        "Content-Type": "image/webp",
        "Content-Length": String(thumbnail.contentLength),
        "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Could not retrieve a project thumbnail from Cloudflare R2.", error);
    return NextResponse.json({ error: "Thumbnail is temporarily unavailable." }, { status: 503 });
  }
}
