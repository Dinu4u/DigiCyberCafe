"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CirclePlus } from "lucide-react";
import ProjectQuotaModal from "@/components/saas/ProjectQuotaModal";

export default function ProjectCreationButton({
  creditsBalance,
  activeSubscriber,
}: {
  creditsBalance: number;
  activeSubscriber: boolean;
}) {
  const router = useRouter();
  const [quotaOpen, setQuotaOpen] = useState(false);
  function openProjectCreation() {
    if (activeSubscriber && creditsBalance === 0) {
      setQuotaOpen(true);
      return;
    }
    router.push(activeSubscriber ? "/studio/new-project" : "/studio/pricing");
  }

  return <>
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={openProjectCreation} className="inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-5 py-3 font-semibold text-white hover:bg-emerald-900"><CirclePlus size={19} /> Create New Project</button>
      {activeSubscriber && creditsBalance === 0 && <button type="button" onClick={() => setQuotaOpen(true)} className="inline-flex items-center gap-2 rounded-lg border border-emerald-800 px-4 py-3 font-semibold text-emerald-900 hover:bg-emerald-50">+ Buy Extra Project (₹59)</button>}
    </div>
    {quotaOpen && <ProjectQuotaModal onClose={() => setQuotaOpen(false)} />}
  </>;
}
