import { NextResponse } from "next/server";
import { requireVerifiedStudio } from "@/lib/security/studioApiGuard";

export async function POST() {
  const studio = await requireVerifiedStudio();
  if (!studio) return NextResponse.json({ error: "Verified studio session required." }, { status: 401 });
  return NextResponse.json(
    { error: "This upload endpoint is retired. Use the protected Phase 2 upload URL and activation endpoints." },
    { status: 410 },
  );
}
