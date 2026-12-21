"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type TouchEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowLeft, ArrowRight, Heart, Star } from "lucide-react";
import { indexedDbManager } from "@/lib/storage/indexedDbManager";
import { getStudioRealtimeClient } from "@/lib/supabase/realtime-client";

type Photo = {
  id: string;
  original_filename: string;
  storage_path: string;
  category: "Family" | "Other";
  client_one_selected: boolean;
  client_two_selected: boolean;
};

type Album = {
  id: string;
  wedding_name: string;
  client_one_name: string;
  client_two_name: string;
  event_date: string;
  quota: number;
  expires_at: string;
  expired?: boolean;
  studio_whatsapp?: string | null;
  studio_name?: string | null;
  active: boolean;
  photos: Photo[];
};

type Filter = "All" | "Family" | "Selected" | "Mutual Picks" | "Pending";

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function thumbnailUrl(storagePath: string) {
  if (storagePath.startsWith("/")) return storagePath;
  return "";
}

export default function AlbumSelectionViewer({ projectId, requestedUser }: { projectId: string; requestedUser: string }) {
  const router = useRouter();
  const [album, setAlbum] = useState<Album | null>(null);
  const [voter, setVoter] = useState("");
  const [index, setIndex] = useState(0);
  const [filter, setFilter] = useState<Filter>("All");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const touchStart = useRef<number | null>(null);

  const refreshAlbum = useCallback(async () => {
    const response = await fetch(`/api/select/${projectId}`, { cache: "no-store" });
    const body = await response.json() as Album | { error?: string };
    if (!response.ok || !("photos" in body)) throw new Error(("error" in body && body.error) || "This album is not available.");
    setAlbum(body);
    setVoter(requestedUser === body.client_one_name || requestedUser === body.client_two_name ? requestedUser : "");
  }, [projectId, requestedUser]);

  const countForVoter = useCallback((photos: Photo[], name: string) => {
    if (!album) return 0;
    return photos.filter((photo) => name === album.client_one_name ? photo.client_one_selected : photo.client_two_selected).length;
  }, [album]);

  const visiblePhotos = useMemo(() => {
    if (!album) return [];
    if (filter === "Family") return album.photos.filter((photo) => photo.category === "Family");
    const ownSelection = (photo: Photo) => voter === album.client_one_name ? photo.client_one_selected : photo.client_two_selected;
    if (filter === "Selected") return album.photos.filter(ownSelection);
    if (filter === "Mutual Picks") return album.photos.filter((photo) => photo.client_one_selected && photo.client_two_selected);
    if (filter === "Pending") return album.photos.filter((photo) => !ownSelection(photo));
    return album.photos;
  }, [album, filter, voter]);

  const currentPhoto = visiblePhotos[index] ?? null;
  const activePhotoId = currentPhoto?.id;
  const photoCount = album?.photos.length;
  const albumExpired = album?.expired;
  const loadedAlbumId = album?.id;
  const ownCount = album && voter ? countForVoter(album.photos, voter) : 0;
  const clientOneCount = album?.photos.filter((photo) => photo.client_one_selected).length ?? 0;
  const clientTwoCount = album?.photos.filter((photo) => photo.client_two_selected).length ?? 0;
  const mutualCount = album?.photos.filter((photo) => photo.client_one_selected && photo.client_two_selected).length ?? 0;

  useEffect(() => {
    if (!isUuid(projectId)) return;
    let active = true;
    const timeout = window.setTimeout(() => {
      void refreshAlbum().catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : "Could not load this album.");
      }).finally(() => {
        if (active) setLoading(false);
      });
    }, 0);
    return () => { active = false; window.clearTimeout(timeout); };
  }, [projectId, refreshAlbum]);

  useEffect(() => {
    if (!loadedAlbumId || albumExpired) return;
    const supabase = getStudioRealtimeClient();
    const channel = supabase
      .channel(`phase2-project:${projectId}`)
      .on("broadcast", { event: "selection-update" }, () => {
        void refreshAlbum().catch((reason: unknown) => console.error("Could not refresh selections after realtime update.", reason));
      })
      .subscribe();
    return () => { void supabase.removeChannel(channel); };
  }, [albumExpired, loadedAlbumId, projectId, refreshAlbum]);

  useEffect(() => {
    if (photoCount === undefined || !voter) return;
    let active = true;
    void indexedDbManager.getLastActiveIndex(projectId, voter).then((lastIndex) => {
      if (active) setIndex(Math.min(lastIndex, Math.max(0, photoCount - 1)));
    }).catch((reason: unknown) => {
      console.error("Could not restore the last album position.", reason);
    });
    return () => { active = false; };
  }, [photoCount, projectId, voter]);

  useEffect(() => {
    if (!voter || !album || !activePhotoId) return;
    const fullIndex = album.photos.findIndex((photo) => photo.id === activePhotoId);
    void indexedDbManager.saveLastActiveIndex(projectId, voter, fullIndex).catch((reason: unknown) => {
      console.error("Could not save the album position.", reason);
    });
  }, [activePhotoId, album, index, projectId, voter]);

  function navigate(nextIndex: number) {
    if (!visiblePhotos.length) return;
    const bounded = Math.min(visiblePhotos.length - 1, Math.max(0, nextIndex));
    setIndex(bounded);
  }

  async function cachePhoto(photo: Photo) {
    const response = await fetch(thumbnailUrl(photo.storage_path));
    if (!response.ok) throw new Error("Could not cache this thumbnail locally.");
    const thumbnail = await response.blob();
    await indexedDbManager.savePhoto({
      projectId,
      photoId: photo.id,
      originalFilename: photo.original_filename,
      thumbnail,
      category: photo.category,
      clientOneSelected: photo.client_one_selected,
      clientTwoSelected: photo.client_two_selected,
    });
  }

  async function toggleSelection() {
    if (!album || !currentPhoto || !voter || busy) return;
    const one = voter === album.client_one_name;
    const selected = one ? currentPhoto.client_one_selected : currentPhoto.client_two_selected;
    if (!selected && ownCount >= album.quota) {
      setError(`You have reached the ${album.quota}-photo selection quota.`);
      return;
    }
    setBusy(true);
    setError("");
    const updatedPhoto = {
      ...currentPhoto,
      client_one_selected: one ? !selected : currentPhoto.client_one_selected,
      client_two_selected: one ? currentPhoto.client_two_selected : !selected,
    };
    setAlbum({ ...album, photos: album.photos.map((photo) => photo.id === currentPhoto.id ? updatedPhoto : photo) });
    try {
      const response = await fetch(`/api/select/${projectId}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ photoId: currentPhoto.id, voter, selected: !selected }),
      });
      const result = await response.json() as { error?: string; quotaReached?: boolean };
      if (!response.ok) throw new Error(result.error ?? "Could not save this selection.");
    } catch (reason) {
      setAlbum({ ...album, photos: album.photos.map((photo) => photo.id === currentPhoto.id ? currentPhoto : photo) });
      setError(reason instanceof Error ? reason.message : "Could not save this selection.");
      setBusy(false);
      return;
    }
    try {
      await indexedDbManager.saveSelection(projectId, currentPhoto.id, voter, !selected);
    } catch (reason) {
      console.error("The selection was saved online but could not be cached locally.", reason);
      setError("Selection saved. Local offline state could not be updated.");
    }
    void cachePhoto(updatedPhoto).catch((reason: unknown) => {
      console.error("Could not cache the thumbnail locally.", reason);
    });
    setBusy(false);
  }

  function onTouchEnd(event: TouchEvent<HTMLImageElement>) {
    if (touchStart.current === null) return;
    const delta = event.changedTouches[0].clientX - touchStart.current;
    if (delta < -45) navigate(index + 1);
    if (delta > 45) navigate(index - 1);
    touchStart.current = null;
  }

  function finishSelection() {
    if (!album || !voter) return;
    const contact = album.studio_whatsapp?.replace(/\D/g, "");
    if (!contact) {
      setError("The studio has not added a WhatsApp contact yet.");
      return;
    }
    const message = `${album.wedding_name} selection update\n${voter}: ${ownCount}/${album.quota} photos selected\nMutual picks: ${mutualCount}\n\nSelection link: ${window.location.href}`;
    window.open(`https://wa.me/${contact}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
  }

  if (!isUuid(projectId)) return <main className="grid min-h-[65vh] place-items-center px-4 text-center text-red-800">This album link is invalid.</main>;
  if (loading) return <main className="grid min-h-[65vh] place-items-center text-slate-600">Loading shared album…</main>;
  if (error && !album) return <main className="grid min-h-[65vh] place-items-center px-4 text-center text-red-800">{error}</main>;
  if (!album) return null;
  if (album.expired) {
    const contact = album.studio_whatsapp?.replace(/\D/g, "");
    const whatsappUrl = contact ? `https://wa.me/${contact}?text=${encodeURIComponent(`Our selection link for ${album.wedding_name} has expired. Can you help us?`)}` : null;
    return <main className="grid min-h-[65vh] place-items-center bg-stone-50 px-4 text-slate-900">
      <section className="w-full max-w-lg rounded-2xl border border-stone-200 bg-white p-8 text-center shadow-sm">
        <h1 className="text-2xl font-semibold">Selection Period Ended</h1>
        {album.studio_name && <p className="mt-2 text-sm font-medium text-slate-700">{album.studio_name}</p>}
        <p className="mt-3 leading-6 text-slate-600">The 45-day photo selection period for {album.wedding_name} has ended. Please contact your photography studio to request a 7-day reactivation.</p>
        {whatsappUrl && <a href={whatsappUrl} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex rounded-lg bg-emerald-800 px-5 py-3 font-semibold text-white">Contact the studio on WhatsApp</a>}
      </section>
    </main>;
  }

  if (!voter) return <main className="grid min-h-[65vh] place-items-center bg-stone-50 px-4 text-slate-900">
    <section className="w-full max-w-md rounded-2xl border border-stone-200 bg-white p-7 text-center shadow-sm">
      <h1 className="text-2xl font-semibold">{album.wedding_name}</h1>
      <p className="mt-2 text-sm text-slate-600">Choose your name to open your private selection view.</p>
      {[album.client_one_name, album.client_two_name].map((name) => <button key={name} onClick={() => router.replace(`/select/${projectId}?user=${encodeURIComponent(name)}`)} className="mt-4 w-full rounded-lg bg-emerald-800 px-4 py-3 font-semibold text-white">{name}</button>)}
    </section>
  </main>;

  const selected = voter === album.client_one_name ? currentPhoto?.client_one_selected : currentPhoto?.client_two_selected;
  return <main className="min-h-[75vh] bg-stone-950 px-3 py-5 text-white sm:px-6 sm:py-8" tabIndex={0} onKeyDown={(event) => {
    if (event.key === "ArrowLeft") navigate(index - 1);
    if (event.key === "ArrowRight") navigate(index + 1);
    if (event.key === " " && currentPhoto) { event.preventDefault(); void toggleSelection(); }
  }}>
    <div className="mx-auto max-w-6xl">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div><p className="text-sm text-emerald-300">{album.wedding_name}</p><h1 className="mt-1 text-xl font-semibold">Selecting as {voter}</h1></div>
        <button onClick={() => router.replace("/")} className="text-sm text-stone-300 underline">DigiCyberCafe</button>
      </header>
      <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-valuenow={ownCount} aria-valuemax={album.quota}>
        <div className="h-full bg-emerald-400 transition-all" style={{ width: `${Math.min(100, ownCount / album.quota * 100)}%` }} />
      </div>
      <p className="mt-2 text-sm text-stone-300">{ownCount} / {album.quota} photos chosen · {album.photos.length} total</p>
      {ownCount >= album.quota && <p role="status" className="mt-2 text-sm font-semibold text-amber-300">Quota Reached ({ownCount}/{album.quota})</p>}
      <div className="mt-3 flex flex-wrap gap-3 text-xs text-stone-300">
        <span>{album.client_one_name}: {clientOneCount} ❤️</span><span>{album.client_two_name}: {clientTwoCount} ❤️</span><span>Mutual Picks: {mutualCount} ⭐</span>
      </div>

      <nav className="mt-6 flex flex-wrap gap-2" aria-label="Album filters">
        {(["All", "Family", "Selected", "Mutual Picks", "Pending"] as const).map((name) => <button key={name} onClick={() => { setFilter(name); setIndex(0); }} className={`rounded-full px-4 py-2 text-sm ${filter === name ? "bg-white text-slate-900" : "bg-white/10 text-white"}`}>{name}{name === "Selected" ? ` (${ownCount})` : name === "Mutual Picks" ? ` (${mutualCount})` : ""}</button>)}
      </nav>

      {currentPhoto ? <section className="mt-5">
        <div className="relative mx-auto flex min-h-[48vh] max-h-[72vh] max-w-5xl items-center justify-center overflow-hidden rounded-xl bg-black">
          <Image
            src={thumbnailUrl(currentPhoto.storage_path)}
            alt={`Photo ${index + 1}: ${currentPhoto.original_filename}`}
            loader={({ src }) => src}
            unoptimized
            width={1200}
            height={800}
            onTouchStart={(event) => { touchStart.current = event.touches[0].clientX; }}
            onTouchEnd={onTouchEnd}
            className="max-h-[72vh] max-w-full select-none object-contain"
            draggable={false}
          />
          {currentPhoto.client_one_selected && currentPhoto.client_two_selected && <span className="absolute left-3 top-3 rounded-full bg-amber-400 px-3 py-1 text-sm font-bold text-black"><Star className="mr-1 inline" size={14} /> Mutual Pick</span>}
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-sm text-stone-300">
          <span>{currentPhoto.original_filename} · {index + 1} / {visiblePhotos.length}</span>
          <span>{album.client_one_name}: {currentPhoto.client_one_selected ? "❤️" : "💔"} &nbsp; {album.client_two_name}: {currentPhoto.client_two_selected ? "❤️" : "💔"}</span>
        </div>
        <div className="mt-4 flex items-center justify-center gap-4">
          <button aria-label="Previous photo" onClick={() => navigate(index - 1)} disabled={index === 0} className="rounded-full border border-white/30 p-3 disabled:opacity-40"><ArrowLeft /></button>
          <button onClick={() => void toggleSelection()} disabled={busy || (!selected && ownCount >= album.quota)} aria-pressed={Boolean(selected)} className={`flex min-w-44 items-center justify-center gap-2 rounded-full px-6 py-3 font-semibold disabled:opacity-50 ${selected ? "bg-pink-600" : "bg-white text-slate-950"}`}><Heart fill={selected ? "currentColor" : "none"} />{busy ? "Saving…" : selected ? "Remove heart" : "Select photo"}</button>
          <button aria-label="Next photo" onClick={() => navigate(index + 1)} disabled={index >= visiblePhotos.length - 1} className="rounded-full border border-white/30 p-3 disabled:opacity-40"><ArrowRight /></button>
        </div>
        {error && <p role="alert" className="mt-4 text-center text-sm text-rose-300">{error}</p>}
      </section> : <p className="mt-10 rounded-xl bg-white/10 p-8 text-center text-stone-300">No photos match this filter.</p>}
      <button type="button" onClick={finishSelection} className="mt-8 w-full rounded-lg bg-emerald-500 px-5 py-3 font-semibold text-slate-950 hover:bg-emerald-400">Finish &amp; Send to Photographer</button>
    </div>
  </main>;
}
