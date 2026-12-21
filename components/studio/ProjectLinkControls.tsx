"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle, RotateCcw, Trash2 } from "lucide-react";

export default function ProjectLinkControls({
  projectId,
  projectName,
  client1Name,
  client2Name,
  phone,
  expiresAt,
  expired,
  canReactivate,
  status,
}: {
  projectId: string;
  projectName: string;
  client1Name: string;
  client2Name: string;
  phone: string;
  expiresAt: string | null;
  expired: boolean;
  canReactivate: boolean;
  status: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.digicybercafe.online";
  const linkOne = `${siteUrl}/select/${projectId}?user=${encodeURIComponent(client1Name)}`;
  const linkTwo = `${siteUrl}/select/${projectId}?user=${encodeURIComponent(client2Name)}`;
  const whatsappNumber = phone.replace(/\D/g, "");
  const message = `${projectName} photo selection\n\n${client1Name}'s private link: ${linkOne}\n${client2Name}'s private link: ${linkTwo}\n\nSelection links are valid for 45 days. Please make your selections before ${expiresAt ? new Date(expiresAt).toLocaleDateString("en-IN") : "the expiry date"}.`;
  const shareUrl = whatsappNumber ? `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(message)}` : `https://wa.me/?text=${encodeURIComponent(message)}`;

  async function reactivate() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/studio/projects/${projectId}/extend`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not reactivate the link.");
      setNotice("Client link reactivated for 7 days.");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not reactivate the link.");
    } finally {
      setBusy(false);
    }
  }

  async function removeProject() {
    if (!window.confirm("Delete this project and permanently remove its R2 thumbnails? The consumed project credit will NOT be refunded.")) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/studio/projects/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, confirm: true }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not delete the project.");
      setNotice("Project deleted. The consumed credit was not refunded.");
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not delete the project.");
    } finally {
      setBusy(false);
    }
  }

  return <div className="mt-4 flex flex-wrap gap-2">
    {status === "ACTIVE" && !expired && <a href={shareUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-stone-300 px-3 py-2 text-sm font-medium hover:bg-stone-50"><MessageCircle size={16} /> Share both WhatsApp links</a>}
    {expired && canReactivate && <button type="button" disabled={busy} onClick={() => void reactivate()} className="inline-flex items-center gap-2 rounded-lg border border-emerald-800 px-3 py-2 text-sm font-medium text-emerald-900 disabled:opacity-50"><RotateCcw size={16} /> Reactivate Link for 7 Days</button>}
    {status === "ACTIVE" && <button type="button" disabled={busy} onClick={() => void removeProject()} className="inline-flex items-center gap-2 rounded-lg border border-red-300 px-3 py-2 text-sm font-medium text-red-800 disabled:opacity-50"><Trash2 size={16} /> Delete without credit refund</button>}
    {notice && <span role="status" className="w-full text-sm text-emerald-800">{notice}</span>}
    {error && <span role="alert" className="w-full text-sm text-red-800">{error}</span>}
  </div>;
}
