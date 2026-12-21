import AlbumSelectionViewer from "@/components/studio/AlbumSelectionViewer";

export default async function AlbumPage({ params, searchParams }: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{ user?: string | string[] }>;
}) {
  const [{ projectId }, query] = await Promise.all([params, searchParams]);
  return <AlbumSelectionViewer projectId={projectId} requestedUser={Array.isArray(query.user) ? query.user[0] : query.user ?? ""} />;
}
