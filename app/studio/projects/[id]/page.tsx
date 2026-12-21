import { notFound } from "next/navigation";
import { requireStudioPage } from "@/lib/supabase/studio-session";
import ProjectExportHub from "@/components/studio/ProjectExportHub";

export const dynamic = "force-dynamic";

type ExportPhoto = {
  filename: string;
  client1_liked: boolean;
  client2_liked: boolean;
};

export default async function StudioProjectExportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireStudioPage();
  const { data: project, error } = await supabase
    .from("projects")
    .select("id, project_name, client1_name, client2_name, quota_limit, project_selections(filename, client1_liked, client2_liked)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Could not load project exports.");
  if (!project) notFound();

  return <ProjectExportHub
    project={{
      id: project.id,
      weddingName: project.project_name,
      clientOneName: project.client1_name,
      clientTwoName: project.client2_name,
      quota: project.quota_limit,
      photos: (project.project_selections ?? []) as ExportPhoto[],
    }}
  />;
}
