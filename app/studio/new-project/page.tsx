"use client";

import { DragEvent, FormEvent, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, FolderOpen, ImagePlus } from "lucide-react";
import Link from "next/link";
import { indexedDbManager } from "@/lib/storage/indexedDbManager";
import ProjectQuotaModal from "@/components/saas/ProjectQuotaModal";

type WorkerSuccess = { id: string; ok: true; blob: Blob; filename: string; width: number; height: number };
type WorkerFailure = { id: string; ok: false; error: string };
type WorkerResult = WorkerSuccess | WorkerFailure;

function readEntry(entry: FileSystemEntry): Promise<File[]> {
  if (entry.isFile) return new Promise((resolve, reject) => (entry as FileSystemFileEntry).file((file) => resolve([file]), reject));
  if (!entry.isDirectory) return Promise.resolve([]);
  const reader = (entry as FileSystemDirectoryEntry).createReader();
  return new Promise((resolve, reject) => {
    const files: File[] = [];
    const readBatch = () => reader.readEntries(async (entries) => {
      if (entries.length === 0) return resolve(files);
      try {
        for (const child of entries) files.push(...await readEntry(child));
        readBatch();
      } catch (error) {
        reject(error);
      }
    }, reject);
    readBatch();
  });
}

async function getDroppedFiles(event: DragEvent<HTMLDivElement>) {
  const items = Array.from(event.dataTransfer.items);
  const entries = items.map((item) => item.webkitGetAsEntry()).filter((entry): entry is FileSystemEntry => entry !== null);
  if (!entries.length) return Array.from(event.dataTransfer.files);
  const files: File[] = [];
  for (const entry of entries) files.push(...await readEntry(entry));
  return files;
}

export default function NewStudioProjectPage() {
  const router = useRouter();
  const workerRef = useRef<Worker | null>(null);
  const [values, setValues] = useState({ weddingName: "", clientOneName: "", clientTwoName: "", eventDate: "", quota: "250" });
  const [files, setFiles] = useState<File[]>([]);
  const [coverFilename, setCoverFilename] = useState("");
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [draftProjectId, setDraftProjectId] = useState("");
  const [activeProjectId, setActiveProjectId] = useState("");
  const [clientLinks, setClientLinks] = useState<{ client1Url: string; client2Url: string } | null>(null);
  const [uploadComplete, setUploadComplete] = useState(false);
  const [quotaModalOpen, setQuotaModalOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setError("");
    try {
      const selected = (await getDroppedFiles(event)).filter((file) => file.type.startsWith("image/"));
      if (selected.length > 3000) {
        setFiles([]);
        setCoverFilename("");
        setError("A maximum of 3,000 photos is allowed per project.");
        return;
      }
      setFiles(selected);
      setCoverFilename((current) => selected.some((file) => file.name === current) ? current : selected[0]?.name ?? "");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not read the dropped folder.");
    }
  }

  function downscale(file: File): Promise<WorkerSuccess> {
    return new Promise((resolve, reject) => {
      const worker = new Worker(new URL("../../../lib/workers/thumbnailDownscaler.worker.ts", import.meta.url), { type: "module" });
      workerRef.current = worker;
      const id = crypto.randomUUID();
      worker.onmessage = (event: MessageEvent<WorkerResult>) => {
        worker.terminate();
        workerRef.current = null;
        if (event.data.ok) resolve(event.data);
        else reject(new Error(event.data.error));
      };
      worker.onerror = (event) => {
        worker.terminate();
        workerRef.current = null;
        reject(new Error(event.message || "Could not process this photo."));
      };
      worker.postMessage({ id, file });
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    let projectId = draftProjectId;
    try {
      if (!projectId) {
        const createResponse = await fetch("/api/studio/projects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...values, quota: Number(values.quota) }),
        });
        const created = await createResponse.json() as { id?: string; error?: string };
        if (createResponse.status === 402) setQuotaModalOpen(true);
        if (!createResponse.ok || !created.id) throw new Error(created.error ?? "Could not create the project.");
        projectId = created.id;
        setDraftProjectId(projectId);
        setProgress({ done: 0, total: files.length });
      }

      for (let offset = progress.done; offset < files.length; offset += 15) {
        const batch = files.slice(offset, offset + 15);
        const processedBatch: Array<{ source: File; thumbnail: Blob }> = [];
        for (const source of batch) {
          const processed = await downscale(source);
          if (processed.blob.size > 102_400) throw new Error(`${source.name} could not be compressed under 100 KB.`);
          processedBatch.push({ source, thumbnail: processed.blob });
          await indexedDbManager.savePhoto({
            projectId,
            photoId: crypto.randomUUID(),
            originalFilename: source.name,
            thumbnail: processed.blob,
            category: "Family",
            clientOneSelected: false,
            clientTwoSelected: false,
          });
        }

        const urlResponse = await fetch("/api/studio/upload-urls", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId,
            files: processedBatch.map(({ source, thumbnail }) => ({ filename: source.name, size: thumbnail.size })),
          }),
        });
        const urlResult = await urlResponse.json() as {
          urls?: Array<{ filename: string; uploadUrl: string; publicUrl: string; headers: Record<string, string> }>;
          completedUploads?: string[];
          error?: string;
        };
        if (!urlResponse.ok || !urlResult.urls) throw new Error(urlResult.error ?? "Could not prepare secure photo uploads.");

        const completedUploads = new Set(urlResult.completedUploads ?? []);
        await Promise.all(processedBatch.map(async ({ source, thumbnail }) => {
          if (completedUploads.has(source.name)) return;
          const upload = urlResult.urls?.find((item) => item.filename === source.name);
          if (!upload) throw new Error(`Could not find a secure upload URL for ${source.name}.`);
          const result = await fetch(upload.uploadUrl, { method: "PUT", headers: upload.headers, body: thumbnail });
          if (!result.ok) throw new Error(`Cloudflare R2 rejected ${source.name} (${result.status}).`);
        }));
        setProgress({ done: Math.min(offset + batch.length, files.length), total: files.length });
      }
      setUploadComplete(true);
    } catch (reason) {
      setError(`${reason instanceof Error ? reason.message : "Could not create project."}${projectId ? ` Your project ${projectId} is saved with any photos processed before the error.` : ""}`);
    } finally {
      workerRef.current?.terminate();
      workerRef.current = null;
      setBusy(false);
    }
  }

  async function activateProject() {
    if (!draftProjectId || busy) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch("/api/studio/projects/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: draftProjectId, coverFilename }),
      });
      const result = await response.json() as { error?: string; client1Url?: string; client2Url?: string };
      if (response.status === 402) {
        setQuotaModalOpen(true);
        throw new Error(result.error ?? "No project credits are available.");
      }
      if (!response.ok) throw new Error(result.error ?? "Could not activate this project.");
      if (!result.client1Url || !result.client2Url) throw new Error("Project activated, but client links could not be generated. Refresh your dashboard.");
      setActiveProjectId(draftProjectId);
      setClientLinks({ client1Url: result.client1Url, client2Url: result.client2Url });
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not activate this project.");
    } finally {
      setBusy(false);
    }
  }

  const shareUrl = typeof window !== "undefined" ? window.location.origin : "https://www.digicybercafe.online";
  const clientOneLink = activeProjectId && clientLinks ? new URL(clientLinks.client1Url, shareUrl).toString() : "";
  const clientTwoLink = activeProjectId && clientLinks ? new URL(clientLinks.client2Url, shareUrl).toString() : "";

  return <main className="min-h-[70vh] bg-stone-50 px-4 py-10 text-slate-900 sm:px-7">
    <div className="mx-auto max-w-3xl">
      <Link href="/studio/dashboard" className="inline-flex items-center gap-2 text-sm text-slate-600"><ArrowLeft size={16} /> Back to studio</Link>
      <h1 className="mt-5 text-3xl font-semibold">Create a wedding project</h1>
      <p className="mt-2 text-sm leading-6 text-slate-600">Thumbnails are generated in your browser. Originals are never uploaded; only optimized WebP previews are shared with clients.</p>
      <form onSubmit={submit} className="mt-7 space-y-6 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium sm:col-span-2">Wedding name<input required minLength={2} maxLength={120} placeholder="Rahul weds Pooja" className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2.5" value={values.weddingName} onChange={(event) => setValues({ ...values, weddingName: event.target.value })} /></label>
          <label className="text-sm font-medium">Client 1 name<input required maxLength={80} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2.5" value={values.clientOneName} onChange={(event) => setValues({ ...values, clientOneName: event.target.value })} /></label>
          <label className="text-sm font-medium">Client 2 name<input required maxLength={80} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2.5" value={values.clientTwoName} onChange={(event) => setValues({ ...values, clientTwoName: event.target.value })} /></label>
          <label className="text-sm font-medium">Event date<input required type="date" className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2.5" value={values.eventDate} onChange={(event) => setValues({ ...values, eventDate: event.target.value })} /></label>
          <label className="text-sm font-medium">Photo selection quota<input required type="number" min={1} max={3000} className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2.5" value={values.quota} onChange={(event) => setValues({ ...values, quota: event.target.value })} /></label>
          <label className="text-sm font-medium sm:col-span-2">Cover photo
            <select className="mt-1.5 w-full rounded-lg border border-stone-300 px-3 py-2.5" disabled={files.length === 0} value={coverFilename || files[0]?.name || ""} onChange={(event) => setCoverFilename(event.target.value)}>
              {files.length === 0 && <option value="">Choose photos first</option>}
              {files.map((file) => <option key={`${file.name}-${file.lastModified}`} value={file.name}>{file.name}</option>)}
            </select>
          </label>
        </div>

        <div onDragOver={(event) => event.preventDefault()} onDrop={(event) => { if (!draftProjectId) void handleDrop(event); }} className="rounded-xl border-2 border-dashed border-emerald-300 bg-emerald-50/60 p-7 text-center">
          <FolderOpen className="mx-auto text-emerald-800" size={32} />
          <p className="mt-3 font-semibold">Drop a photo folder here</p>
          <p className="mt-1 text-sm text-slate-600">Up to 3,000 images and 240 MB total. WebP previews are sized to 1200 × 800 and uploaded directly to Cloudflare R2.</p>
          <label className={`mt-4 inline-flex items-center gap-2 rounded-lg border border-emerald-800 px-4 py-2 text-sm font-semibold text-emerald-900 ${draftProjectId ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}>
            <ImagePlus size={17} /> Choose folder
            <input className="sr-only" type="file" multiple accept="image/*" disabled={Boolean(draftProjectId)} {...{ webkitdirectory: "" }} onChange={(event) => {
              const selected = Array.from(event.target.files ?? []).filter((file) => file.type.startsWith("image/"));
              if (selected.length > 3000) {
                setFiles([]);
                setCoverFilename("");
                setError("A maximum of 3,000 photos is allowed per project.");
                return;
              }
              setFiles(selected);
              setCoverFilename((current) => selected.some((file) => file.name === current) ? current : selected[0]?.name ?? "");
              setError("");
            }} />
          </label>
          <p className="mt-3 text-sm text-slate-600">{files.length ? `${files.length.toLocaleString()} photos selected` : "Local originals are not uploaded."}</p>
        </div>

        {busy && <div aria-live="polite" className="text-sm text-slate-600">Processing and uploading WebP thumbnails: {progress.done} / {progress.total}<progress className="mt-2 block h-2 w-full" max={Math.max(progress.total, 1)} value={progress.done} /></div>}
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
        {!uploadComplete && <button type="submit" disabled={busy || files.length === 0} className="w-full rounded-lg bg-emerald-800 px-4 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Creating draft and uploading…" : draftProjectId ? "Retry photo uploads" : "Create draft and upload photos"}</button>}
        {draftProjectId && uploadComplete && !activeProjectId && <button type="button" disabled={busy} onClick={() => void activateProject()} className="w-full rounded-lg bg-emerald-800 px-4 py-3 font-semibold text-white disabled:opacity-50">{busy ? "Verifying uploads…" : "Activate & Generate Client Links"}</button>}
        {activeProjectId && <section className="rounded-xl border border-emerald-200 bg-emerald-50 p-5">
          <h2 className="text-lg font-semibold text-emerald-950">Client links are active for 45 days</h2>
          <p className="mt-2 break-all text-sm"><strong>{values.clientOneName}:</strong> {clientOneLink}</p>
          <p className="mt-2 break-all text-sm"><strong>{values.clientTwoName}:</strong> {clientTwoLink}</p>
          <a href={`https://wa.me/?text=${encodeURIComponent(`${values.weddingName} photo selection\n\n${values.clientOneName}: ${clientOneLink}\n${values.clientTwoName}: ${clientTwoLink}\n\nSelection links are valid for 45 days.`)}`} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block rounded-lg bg-emerald-800 px-4 py-2.5 font-semibold text-white">Share both links on WhatsApp</a>
        </section>}
      </form>
    </div>
    {quotaModalOpen && <ProjectQuotaModal onClose={() => setQuotaModalOpen(false)} />}
  </main>;
}
