import Link from "next/link";
import { Camera, ArrowUpRight } from "lucide-react";
import { requireStudioPage } from "@/lib/supabase/studio-session";
import ProjectCreationButton from "@/components/saas/ProjectCreationButton";
import StudioProjectCard from "@/components/studio/StudioProjectCard";
import { SUBSCRIPTION_PLANS } from "@/types/subscription";

export const dynamic = "force-dynamic";

export default async function StudioDashboardPage() {
  const { supabase, profile } = await requireStudioPage();
  const [{ data: projects, error: projectsError }, { data: subscriptionData, error: subscriptionError }, { data: activeProjectCount, error: countError }] = await Promise.all([
    supabase.from("projects")
      .select("id, project_name, client1_name, client2_name, event_date, quota_limit, cover_photo_url, status, total_photos, expires_at, r2_purge_at, project_selections(filename, client1_liked, client2_liked)")
      .in("status", ["ACTIVE", "EXPIRED"])
      .order("created_at", { ascending: false }),
    supabase.rpc("get_studio_subscription_summary"),
    supabase.rpc("get_studio_active_project_count"),
  ]);
  if (projectsError) throw new Error("Could not load studio projects.");
  if (subscriptionError) throw new Error("Could not load studio subscription.");
  if (countError) throw new Error("Could not load active project count.");

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.digicybercafe.online";
  const activeProjects = projects ?? [];
  const subscription = subscriptionData as {
    plan_id: string | null;
    credits_balance: number;
    status: string;
    expires_at: string | null;
    referral_code: string;
    active: boolean;
  } | null;
  const subscriptionActive = subscription?.active ?? false;
  const planLabel = subscriptionActive && subscription?.plan_id
    ? SUBSCRIPTION_PLANS[subscription.plan_id as keyof typeof SUBSCRIPTION_PLANS]?.name ?? subscription.plan_id
    : "No active plan";
  const referralLink = subscription?.referral_code ? `${siteUrl}/studio/pricing?ref=${encodeURIComponent(subscription.referral_code)}` : "";

  return <main className="min-h-[70vh] bg-stone-50 px-4 py-10 text-slate-900 sm:px-7">
    <div className="mx-auto max-w-7xl">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <p className="text-xs font-bold tracking-[0.18em] text-emerald-800">PHOTOGRAPHER STUDIO</p>
          <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">Welcome, {profile?.owner_full_name}</h1>
          <p className="mt-2 text-slate-600">{profile?.studio_name} · {profile?.city}</p>
        </div>
        <ProjectCreationButton creditsBalance={subscription?.credits_balance ?? 0} activeSubscriber={subscriptionActive} />
      </header>

      <section className="mt-8 grid gap-4 sm:grid-cols-3" aria-label="Studio statistics">
        <article className="rounded-xl border border-stone-200 bg-white p-5"><p className="text-sm text-slate-500">Plan status</p><p className="mt-2 text-2xl font-semibold">{planLabel}</p><Link href={subscription?.referral_code ? `/studio/pricing?invite=${encodeURIComponent(subscription.referral_code)}` : "/studio/pricing"} className="mt-2 inline-block text-sm text-emerald-800 underline">Manage plan</Link></article>
        <article className="rounded-xl border border-stone-200 bg-white p-5"><p className="text-sm text-slate-500">Available project credits</p><p className="mt-2 text-2xl font-semibold">{subscription?.credits_balance ?? 0}</p></article>
        <article className="rounded-xl border border-stone-200 bg-white p-5"><p className="text-sm text-slate-500">Active weddings</p><p className="mt-2 text-2xl font-semibold">{activeProjectCount ?? 0}</p></article>
      </section>
      {referralLink && <section className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 p-5"><p className="font-semibold text-emerald-950">Your studio referral link</p><p className="mt-1 break-all text-sm text-emerald-900">{referralLink}</p><p className="mt-2 text-xs text-emerald-900">Share it to earn matching project credits after a referred studio’s first successful purchase.</p></section>}

      <section className="mt-10" aria-labelledby="projects-heading">
        <div className="mb-4 flex items-center justify-between"><h2 id="projects-heading" className="text-2xl font-semibold">Projects</h2><span className="text-sm text-slate-500">{activeProjects.length} projects</span></div>
        {activeProjects.length === 0 ? <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-14 text-center">
          <Camera className="mx-auto text-emerald-800" size={34} /><h3 className="mt-4 text-xl font-semibold">Your studio starts here</h3><p className="mt-2 text-sm text-slate-600">Create a wedding project and prepare an album selection for your clients.</p>
          <Link href="/studio/new-project" className="mt-5 inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 font-semibold text-white">Create your first project <ArrowUpRight size={16} /></Link>
        </div> : <div className="grid gap-5 lg:grid-cols-2">
          {activeProjects.map((project) => <StudioProjectCard key={project.id} project={project} phone={profile?.whatsapp_number ?? ""} />)}
        </div>}
      </section>
    </div>
  </main>;
}
