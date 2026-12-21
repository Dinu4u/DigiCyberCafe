"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowDownToLine, ArrowUpRight, Camera, Clock3, Heart, Star } from "lucide-react";
import ExpiryCountdown from "@/components/studio/ExpiryCountdown";
import ProjectLinkControls from "@/components/studio/ProjectLinkControls";

type ProjectPhoto = { filename: string; client1_liked: boolean; client2_liked: boolean };
type Project = {
  id: string;
  project_name: string;
  client1_name: string;
  client2_name: string;
  event_date: string;
  quota_limit: number;
  cover_photo_url: string | null;
  status: "DRAFT" | "ACTIVE" | "EXPIRED";
  total_photos: number;
  expires_at: string | null;
  r2_purge_at: string | null;
  project_selections: ProjectPhoto[];
};

export default function StudioProjectCard({ project, phone }: { project: Project; phone: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const timer = window.setTimeout(() => setNow(Date.now()), 0);
    const interval = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => {
      window.clearTimeout(timer);
      window.clearInterval(interval);
    };
  }, []);

  const photos = project.project_selections ?? [];
  const oneCount = photos.filter((photo) => photo.client1_liked).length;
  const twoCount = photos.filter((photo) => photo.client2_liked).length;
  const mutualCount = photos.filter((photo) => photo.client1_liked && photo.client2_liked).length;
  const expired = project.status !== "ACTIVE" || !project.expires_at || (now !== null && new Date(project.expires_at).getTime() <= now);
  const canReactivate = Boolean(expired && now !== null && project.r2_purge_at
    && new Date(project.r2_purge_at).getTime() > now + 7 * 86_400_000);

  return <article className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
    <div className="flex min-h-40 items-center justify-center bg-stone-100">
      {project.cover_photo_url
        ? <Image loader={({ src }) => src} unoptimized src={project.cover_photo_url} alt={`Cover for ${project.project_name}`} width={1200} height={800} className="h-48 w-full object-cover" />
        : <Camera className="text-stone-400" size={40} />}
    </div>
    <div className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div><h3 className="text-xl font-semibold">{project.project_name}</h3><p className="mt-1 text-sm text-slate-500">{new Date(`${project.event_date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p></div>
        <span className={`rounded-full px-3 py-1 text-sm font-medium ${expired ? "bg-stone-100 text-slate-600" : "bg-emerald-50 text-emerald-900"}`}>{expired ? "Expired" : `Active · ${project.total_photos} photos · ${project.quota_limit} quota`}</span>
      </div>
      <div className="mt-4 flex flex-wrap gap-4 text-sm text-slate-600">
        <span className="inline-flex items-center gap-1"><Heart size={15} /> {project.client1_name}: {oneCount} ❤️</span>
        <span className="inline-flex items-center gap-1"><Heart size={15} /> {project.client2_name}: {twoCount} ❤️</span>
        <span className="inline-flex items-center gap-1"><Star size={15} /> Mutual Picks: {mutualCount} ⭐</span>
      </div>
      {project.expires_at && <p className="mt-3 inline-flex items-center gap-1 text-xs text-slate-500"><Clock3 size={13} /> {expired ? "Ended" : "Expires in"} <ExpiryCountdown expiresAt={project.expires_at} /></p>}
      <div className="mt-5 flex flex-wrap gap-2">
        <Link href={`/studio/projects/${project.id}`} className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-900"><ArrowDownToLine size={16} /> Export for Lightroom</Link>
        {!expired && <Link href={`/select/${project.id}?user=${encodeURIComponent(project.client1_name)}`} className="inline-flex items-center gap-1 rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium hover:bg-stone-50">Open album <ArrowUpRight size={14} /></Link>}
      </div>
      <ProjectLinkControls
        projectId={project.id}
        projectName={project.project_name}
        client1Name={project.client1_name}
        client2Name={project.client2_name}
        phone={phone}
        expiresAt={project.expires_at}
        expired={expired}
        canReactivate={canReactivate}
        status={project.status}
      />
    </div>
  </article>;
}
