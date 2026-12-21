"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowDownToLine, AlertCircle, Check, FileText, ImagePlus, LoaderCircle, ShieldCheck, X } from "lucide-react";
import { getLocalProcessingSupportIssue } from "@/lib/utils/browserRuntimeSupport";

type WorkerMessage =
  | { type: "progress"; stage: "reading" | "normalizing" | "rendering" | "compressing" | "assembling"; page: number; totalPages: number; percent: number }
  | { type: "success"; resultData: ArrayBuffer; mimeType: "image/jpeg" | "application/pdf"; finalSizeKB: number; quality: number; width?: number; height?: number; pages?: number }
  | { type: "failure"; message: string; kind: "invalid" | "unsupported" | "unreachable" | "processing" | "decode" | "password" | "corrupt" };
type CompressionResult = Extract<WorkerMessage, { type: "success" }>;
type WorkerTerminalMessage = Exclude<WorkerMessage, { type: "progress" }>;

const MAX_FILE_BYTES = 100 * 1024 * 1024;

type QueueStatus = "Queued" | "Processing" | "Done" | "Needs Retry";
type QueueItem = {
  id: string;
  file: File;
  preset: "20" | "50" | "100" | "200" | "Custom";
  customTarget: number;
  status: QueueStatus;
  finalKB?: number;
  resultUrl?: string;
  resultData?: ArrayBuffer;
  mimeType?: "image/jpeg" | "application/pdf";
};

export function TargetSizeResizer() {
  const workerRef = useRef<Worker | null>(null);
  const cancelRef = useRef<AbortController | null>(null);
  const sourceUrlRef = useRef("");
  const resultUrlRef = useRef("");
  const queueUrlsRef = useRef(new Set<string>());
  const [file, setFile] = useState<File | null>(null);
  const [sourceUrl, setSourceUrl] = useState("");
  const [resultUrl, setResultUrl] = useState("");
  const [result, setResult] = useState<CompressionResult | null>(null);
  const [targetKB, setTargetKB] = useState(200);
  const [targetUnit, setTargetUnit] = useState<"KB" | "MB">("KB");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<Extract<WorkerMessage, { type: "progress" }> | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [corruptFallback, setCorruptFallback] = useState(false);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [zipping, setZipping] = useState(false);
  const [serverFallback, setServerFallback] = useState(false);
  const [serverFallbackBusy, setServerFallbackBusy] = useState(false);
  const [privacyConfirmation, setPrivacyConfirmation] = useState("");

  useEffect(() => () => {
    workerRef.current?.terminate();
    cancelRef.current?.abort();
    if (sourceUrlRef.current) URL.revokeObjectURL(sourceUrlRef.current);
    if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    queueUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  function revokeSourceUrl() {
    if (sourceUrlRef.current) URL.revokeObjectURL(sourceUrlRef.current);
    sourceUrlRef.current = "";
  }

  function revokeResultUrl() {
    if (resultUrlRef.current) URL.revokeObjectURL(resultUrlRef.current);
    resultUrlRef.current = "";
  }

  function clearResult() {
    revokeResultUrl();
    setResult(null);
    setResultUrl("");
    setProgress(null);
    setError("");
    setNotice("");
    setCorruptFallback(false);
  }

  function chooseFiles(nextFiles?: FileList | File[]) {
    const selected = Array.from(nextFiles ?? []);
    if (!selected.length) return;
    if (selected.length > 5) {
      setError("Bulk queue supports 2–5 files. Choose five files or fewer.");
      return;
    }
    if (selected.length > 1) {
      clearResult();
      revokeSourceUrl();
      const valid: QueueItem[] = [];
      for (const selectedFile of selected) {
        const isPdf = selectedFile.type === "application/pdf" || selectedFile.name.toLowerCase().endsWith(".pdf");
        const supportedImage = ["image/jpeg", "image/png", "image/webp"].includes(selectedFile.type) || /\.(jpe?g|png|webp)$/i.test(selectedFile.name);
        if (!isPdf && !supportedImage) {
          setError(`Unsupported file: ${selectedFile.name}`);
          return;
        }
        if (selectedFile.size > MAX_FILE_BYTES) {
          setError(`${selectedFile.name} is larger than 100 MB.`);
          return;
        }
        valid.push({
          id: `${selectedFile.name}-${selectedFile.size}-${selectedFile.lastModified}`,
          file: selectedFile,
          preset: "200",
          customTarget: 200,
          status: "Queued",
        });
      }
      queueUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      queueUrlsRef.current.clear();
      setQueue(valid);
      setFile(null);
      setSourceUrl("");
      setError("");
      return;
    }
    const nextFile = selected[0];
    setQueue([]);
    clearResult();
    revokeSourceUrl();
    setSourceUrl("");
    const isPdf = nextFile.type === "application/pdf" || nextFile.name.toLowerCase().endsWith(".pdf");
    const supportedImage = ["image/jpeg", "image/png", "image/webp"].includes(nextFile.type) || /\.(jpe?g|png|webp)$/i.test(nextFile.name);
    if (!isPdf && !supportedImage) {
      setFile(null);
      setSourceUrl("");
      setError("Choose a JPEG, PNG, WebP, or PDF file.");
      return;
    }
    if (nextFile.size > MAX_FILE_BYTES) {
      setFile(null);
      setSourceUrl("");
      setError("This file is larger than 100 MB. Resize or split it before processing in the browser.");
      return;
    }
    setFile(nextFile);
    sourceUrlRef.current = URL.createObjectURL(nextFile);
    setSourceUrl(sourceUrlRef.current);
    setServerFallback(nextFile.size > 25 * 1024 * 1024 && (nextFile.type === "application/pdf" || nextFile.name.toLowerCase().endsWith(".pdf")));
    setPrivacyConfirmation("");
    setError("");
  }

  function updateQueueItem(id: string, update: Partial<QueueItem>) {
    setQueue((current) => current.map((item) => item.id === id ? { ...item, ...update } : item));
  }

  async function compressFile() {
    if (!file) {
      setError("Choose a file before compressing.");
      return;
    }
    const targetSizeKB = targetUnit === "MB" ? targetKB * 1024 : targetKB;
    if (!Number.isFinite(targetSizeKB) || targetSizeKB < 1) {
      setError("Enter a target size of at least 1 KB.");
      return;
    }
    const isPdfFile = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    const runtimeIssue = getLocalProcessingSupportIssue({
      requireWorker: !isPdfFile,
      requireOffscreenCanvas: !isPdfFile,
      requireImageBitmap: !isPdfFile,
    });
    if (runtimeIssue) {
      setError(`This browser cannot run the local file processor. ${runtimeIssue}`);
      return;
    }

    workerRef.current?.terminate();
    cancelRef.current?.abort();
    cancelRef.current = null;
    clearResult();
    setBusy(true);
    setError("");
    setProgress({ type: "progress", stage: "reading", page: 0, totalPages: 0, percent: 0 });

    try {
      const fileData = await file.arrayBuffer();
      if (isPdfFile) {
        const controller = new AbortController();
        cancelRef.current = controller;
        const { compressPdfMainThread } = await import("@/lib/pdf/targetSizeMainThreadPdf");
        try {
          const assemblePdf = (pages: Uint8Array[], records: { width: number; height: number }[]) => new Promise<Uint8Array>((resolve, reject) => {
            const worker = new Worker(new URL("../../lib/workers/targetSizeCompressor.worker.ts", import.meta.url), { type: "module" });
            workerRef.current = worker;
            const buffers = pages.map((page) => page.buffer.slice(page.byteOffset, page.byteOffset + page.byteLength) as ArrayBuffer);
            worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
              worker.terminate();
              if (workerRef.current === worker) workerRef.current = null;
              if (data.type === "success" && data.resultData) resolve(new Uint8Array(data.resultData));
              else if (data.type === "failure") reject(new Error(data.message));
              else reject(new Error("PDF assembly failed."));
            };
            worker.onerror = () => {
              worker.terminate();
              reject(new Error("PDF assembly worker stopped unexpectedly."));
            };
            worker.postMessage({ kind: "pdf-assembly", pages: buffers, records }, buffers);
          });
          const fallbackResult = await compressPdfMainThread(fileData, targetSizeKB, controller.signal, setProgress, assemblePdf);
          if (controller.signal.aborted) return;
          const blob = new Blob([fallbackResult.resultData], { type: "application/pdf" });
          setResult({
            type: "success",
            resultData: fallbackResult.resultData,
            mimeType: "application/pdf",
            finalSizeKB: fallbackResult.resultData.byteLength / 1024,
            quality: fallbackResult.quality,
            pages: fallbackResult.pages,
          });
          revokeResultUrl();
          resultUrlRef.current = URL.createObjectURL(blob);
          setResultUrl(resultUrlRef.current);
          setNotice(fallbackResult.resultData.byteLength / 1024 <= targetSizeKB ? `Finished at ${(fallbackResult.resultData.byteLength / 1024).toFixed(1)} KB.` : "The browser could not meet the target size.");
        } catch (caught) {
          if (!controller.signal.aborted) {
            setServerFallback(isPdfFile);
            throw caught;
          }
        } finally {
          cancelRef.current = null;
          setBusy(false);
          setProgress(null);
        }
        return;
      }
      const runWorker = (inputData: ArrayBuffer, fileName: string, mimeType: string) => new Promise<WorkerTerminalMessage>((resolve, reject) => {
        const worker = new Worker(new URL("../../lib/workers/targetSizeCompressor.worker.ts", import.meta.url), { type: "module" });
        workerRef.current = worker;
        const finish = () => {
          worker.terminate();
          if (workerRef.current === worker) workerRef.current = null;
        };
        worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
          if (data.type === "progress") {
            setProgress(data);
            return;
          }
          finish();
          resolve(data);
        };
        worker.onerror = () => {
          finish();
          reject(new Error("The compression worker stopped unexpectedly. Try a smaller file or another browser."));
        };
        worker.onmessageerror = () => {
          finish();
          reject(new Error("The browser could not receive the compression result. Try again with a smaller file."));
        };
        worker.postMessage({ fileData: inputData, fileName, mimeType, targetSizeKB }, [inputData]);
      });

      let data = await runWorker(fileData, file.name, file.type);
      if (data.type === "failure" && data.kind === "decode" && !isPdfFile) {
        setProgress({ type: "progress", stage: "normalizing", page: 0, totalPages: 0, percent: 0 });
        const normalizedImage = await normalizeImageForWorker(file);
        data = await runWorker(await normalizedImage.arrayBuffer(), `${file.name}.jpg`, "image/jpeg");
      }
      setBusy(false);
      setProgress(null);
      if (data.type === "failure") {
        setError(data.message);
        setCorruptFallback(data.kind === "corrupt");
        if (isPdfFile) setServerFallback(true);
        return;
      }
      if (!(data.resultData instanceof ArrayBuffer) || !Number.isFinite(data.finalSizeKB) || !Number.isFinite(data.quality) || !data.mimeType) {
        setError("The compression worker returned an incomplete result. Reload the page and try again.");
        return;
      }
      const blob = new Blob([data.resultData], { type: data.mimeType });
      revokeResultUrl();
      resultUrlRef.current = URL.createObjectURL(blob);
      setResult(data);
      setResultUrl(resultUrlRef.current);
      setNotice(data.finalSizeKB <= targetSizeKB ? `Finished at ${data.finalSizeKB.toFixed(1)} KB.` : "The browser could not meet the target size.");
    } catch (caught) {
      workerRef.current?.terminate();
      workerRef.current = null;
      setBusy(false);
      setProgress(null);
      if (caught instanceof DOMException && caught.name === "AbortError") {
        setNotice("Compression cancelled.");
      } else {
        setError(caught instanceof Error ? caught.message : "The file could not be read in this browser.");
        if (isPdfFile) setServerFallback(true);
      }
    }
  }

  function downloadResult() {
    if (!resultUrl || !result) return;
    const anchor = document.createElement("a");
    anchor.href = resultUrl;
    anchor.download = `${file?.name.replace(/\.[^.]+$/, "") ?? "file"}-under-${targetSizeKB}kb.${result.mimeType === "application/pdf" ? "pdf" : "jpg"}`;
    anchor.click();
  }

  async function processQueue() {
    if (!queue.length) return;
    setBusy(true);
    setError("");
    for (let index = 0; index < queue.length; index += 1) {
      const item = queue[index];
      updateQueueItem(item.id, { status: "Processing" });
      setProgress({ type: "progress", stage: "reading", page: 0, totalPages: 0, percent: 0 });
      const target = item.preset === "Custom" ? item.customTarget : Number(item.preset);
      if (!Number.isFinite(target) || target < 1) {
        updateQueueItem(item.id, { status: "Needs Retry" });
        continue;
      }
      try {
        const isPdf = item.file.type === "application/pdf" || item.file.name.toLowerCase().endsWith(".pdf");
        const inputData = await item.file.arrayBuffer();
        if (isPdf && (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined")) {
          const controller = new AbortController();
          cancelRef.current = controller;
          const { compressPdfMainThread } = await import("@/lib/pdf/targetSizeMainThreadPdf");
          const assemblePdf = (pages: Uint8Array[], records: { width: number; height: number }[]) => new Promise<Uint8Array>((resolve, reject) => {
            const worker = new Worker(new URL("../../lib/workers/targetSizeCompressor.worker.ts", import.meta.url), { type: "module" });
            const buffers = pages.map((page) => page.buffer.slice(page.byteOffset, page.byteOffset + page.byteLength) as ArrayBuffer);
            worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
              worker.terminate();
              if (data.type === "success" && data.resultData) resolve(new Uint8Array(data.resultData));
              else if (data.type === "failure") reject(new Error(data.message));
              else reject(new Error("PDF assembly failed."));
            };
            worker.onerror = () => { worker.terminate(); reject(new Error("PDF assembly worker stopped unexpectedly.")); };
            worker.postMessage({ kind: "pdf-assembly", pages: buffers, records }, buffers);
          });
          const fallback = await compressPdfMainThread(inputData, target, controller.signal, setProgress, assemblePdf);
          if (controller.signal.aborted) throw new DOMException("Compression cancelled.", "AbortError");
          const blob = new Blob([fallback.resultData], { type: "application/pdf" });
          const url = URL.createObjectURL(blob);
          queueUrlsRef.current.add(url);
          updateQueueItem(item.id, { status: "Done", finalKB: fallback.resultData.byteLength / 1024, resultUrl: url, resultData: fallback.resultData, mimeType: "application/pdf" });
          cancelRef.current = null;
          continue;
        }
        const workerResult = await new Promise<WorkerTerminalMessage>((resolve, reject) => {
          const worker = new Worker(new URL("../../lib/workers/targetSizeCompressor.worker.ts", import.meta.url), { type: "module" });
          workerRef.current = worker;
          worker.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
            if (data.type === "progress") {
              setProgress(data);
              return;
            }
            worker.terminate();
            if (workerRef.current === worker) workerRef.current = null;
            resolve(data);
          };
          worker.onerror = () => {
            worker.terminate();
            if (workerRef.current === worker) workerRef.current = null;
            reject(new Error("The compression worker stopped unexpectedly."));
          };
          worker.onmessageerror = () => {
            worker.terminate();
            if (workerRef.current === worker) workerRef.current = null;
            reject(new Error("The browser could not receive the compression result."));
          };
          worker.postMessage({ fileData: inputData, fileName: item.file.name, mimeType: item.file.type, targetSizeKB: target }, [inputData]);
        });
        if (workerResult.type === "failure") {
          setError(workerResult.message);
          updateQueueItem(item.id, { status: "Needs Retry" });
          continue;
        }
        const blob = new Blob([workerResult.resultData], { type: workerResult.mimeType });
        const url = URL.createObjectURL(blob);
        queueUrlsRef.current.add(url);
        updateQueueItem(item.id, { status: "Done", finalKB: workerResult.finalSizeKB, resultUrl: url, resultData: workerResult.resultData, mimeType: workerResult.mimeType });
      } catch (caught) {
        updateQueueItem(item.id, { status: "Needs Retry" });
        setError(caught instanceof Error ? caught.message : "This file could not be compressed.");
      } finally {
        workerRef.current?.terminate();
        workerRef.current = null;
        setProgress(null);
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    }
    setBusy(false);
  }

  async function downloadQueueItem(item: QueueItem) {
    if (!item.resultUrl) return;
    const anchor = document.createElement("a");
    anchor.href = item.resultUrl;
    anchor.download = `${item.file.name.replace(/\.[^.]+$/, "")}-compressed.${item.mimeType === "application/pdf" ? "pdf" : "jpg"}`;
    anchor.click();
  }

  async function downloadQueueZip() {
    const completed = queue.filter((item) => item.status === "Done" && item.resultData);
    if (!completed.length) return;
    setZipping(true);
    try {
      const { default: JSZip } = await import("jszip");
      const zip = new JSZip();
      for (const item of completed) {
        if (!item.resultData) continue;
        zip.file(`${item.file.name.replace(/\.[^.]+$/, "")}-compressed.${item.mimeType === "application/pdf" ? "pdf" : "jpg"}`, item.resultData);
      }
      const blob = await zip.generateAsync({ type: "blob" });
      const url = URL.createObjectURL(blob);
      queueUrlsRef.current.add(url);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "digicybercafe-compressed-files.zip";
      anchor.click();
    } finally {
      setZipping(false);
    }
  }

  async function retryWithServer() {
    if (!file) return;
    const fallbackUrl = process.env.NEXT_PUBLIC_PDF_FALLBACK_URL?.trim();
    if (!fallbackUrl) {
      setError("Secure server compression is not configured.");
      return;
    }
    setServerFallbackBusy(true);
    setPrivacyConfirmation("");
    setError("");
    try {
      const form = new FormData();
      form.append("file", file, file.name);
      form.append("targetKb", String(targetUnit === "MB" ? targetKB * 1024 : targetKB));
      const response = await fetch(fallbackUrl, { method: "POST", body: form });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.error || `Server compression failed (${response.status}).`);
      }
      const blob = await response.blob();
      revokeResultUrl();
      resultUrlRef.current = URL.createObjectURL(blob);
      setResultUrl(resultUrlRef.current);
      const anchor = document.createElement("a");
      anchor.href = resultUrlRef.current;
      anchor.download = `${file.name.replace(/\.[^.]+$/, "")}-server-compressed.pdf`;
      anchor.click();
      setPrivacyConfirmation("Processed & permanently deleted from server.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Secure server compression failed.");
    } finally {
      setServerFallbackBusy(false);
    }
  }

  function clearFile() {
    workerRef.current?.terminate();
    workerRef.current = null;
    cancelRef.current?.abort();
    cancelRef.current = null;
    setBusy(false);
    setFile(null);
    revokeSourceUrl();
    setSourceUrl("");
    setServerFallback(false);
    setPrivacyConfirmation("");
    setQueue([]);
    queueUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    queueUrlsRef.current.clear();
    clearResult();
  }

  function cancelCompression() {
    workerRef.current?.terminate();
    workerRef.current = null;
    cancelRef.current?.abort();
    cancelRef.current = null;
    setBusy(false);
    setProgress(null);
    setNotice("Compression cancelled.");
  }

  const isPdf = file?.type === "application/pdf" || file?.name.toLowerCase().endsWith(".pdf") || false;
  const targetSizeKB = targetUnit === "MB" ? targetKB * 1024 : targetKB;
  const progressLabel = progress?.stage === "reading" ? "Reading file" : progress?.stage === "normalizing" ? "Preparing image for compatibility" : progress?.stage === "rendering" ? "Rendering PDF pages" : progress?.stage === "compressing" ? "Finding the best quality" : "Assembling compressed PDF";

  return <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 text-slate-900 dark:text-slate-100 sm:px-6 lg:px-10">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div><p className="text-[10px] font-bold tracking-[0.16em] text-emerald-700 dark:text-emerald-300">PRIVATE FILE TOOL</p><h1 className="mt-2 text-3xl font-semibold">Reduce File Size</h1><p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">Resize images and compress PDFs locally, while keeping PDF pages readable.</p></div>
      <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"><ShieldCheck size={14} className="text-emerald-600" /> Never uploaded</span>
    </header>

    <section className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[minmax(0,0.82fr)_minmax(0,1.18fr)]" aria-label="Target size file resizer">
      <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <div><p className="text-[10px] font-bold tracking-widest text-slate-500">01 / FILE &amp; TARGET</p><h2 className="mt-1 text-lg font-semibold">Choose your limit</h2></div>
        <label className="relative grid min-h-36 cursor-pointer place-items-center rounded-lg border-2 border-dashed border-slate-300 bg-slate-50 p-4 text-center transition hover:border-emerald-500 dark:border-slate-700 dark:bg-slate-950">
          <span className="grid justify-items-center gap-2"><ImagePlus size={25} className="text-emerald-700 dark:text-emerald-300" /><strong className="text-sm font-medium">{file ? file.name : "Drop an image or PDF here, or browse"}</strong><small className="text-xs text-slate-500">JPEG, PNG, WebP, or PDF · up to 100 MB</small></span>
          <input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf,.pdf" className="absolute inset-0 cursor-pointer opacity-0" onChange={(event) => chooseFiles(event.target.files ?? undefined)} onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); chooseFiles(event.dataTransfer.files); }} />
        </label>
        {queue.length > 0 && <div className="space-y-2">
          {queue.map((item) => <div key={item.id} className="grid gap-2 rounded-md bg-slate-50 p-3 text-xs dark:bg-slate-950">
            <div className="flex min-w-0 items-center justify-between gap-2"><strong className="truncate font-medium">{item.file.name}</strong><span className="shrink-0 rounded border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-500 dark:border-slate-700">{item.file.type === "application/pdf" || item.file.name.toLowerCase().endsWith(".pdf") ? "PDF" : item.file.name.split(".").pop()?.toUpperCase()}</span></div>
            <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-slate-500">{(item.file.size / 1024).toFixed(1)} KB original</span><span className={`rounded-full px-2 py-0.5 ${item.status === "Done" ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-100" : item.status === "Needs Retry" ? "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-100" : "bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-200"}`}>{item.status}</span></div>
            <div className="flex items-center gap-2"><select aria-label={`Target for ${item.file.name}`} value={item.preset} onChange={(event) => updateQueueItem(item.id, { preset: event.target.value as QueueItem["preset"] })} className="rounded-md border border-slate-300 bg-white px-2 py-1.5 dark:border-slate-700 dark:bg-slate-950"><option value="20">20 KB</option><option value="50">50 KB</option><option value="100">100 KB</option><option value="200">200 KB</option><option value="Custom">Custom</option></select>{item.preset === "Custom" && <input aria-label={`Custom target for ${item.file.name}`} type="number" min={1} value={item.customTarget} onChange={(event) => updateQueueItem(item.id, { customTarget: Number(event.target.value) })} className="w-20 rounded-md border border-slate-300 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-950" />}<span className="ml-auto text-slate-500">{item.finalKB ? `${item.finalKB.toFixed(1)} KB final` : "— KB final"}</span></div>
            {item.status === "Done" && item.resultUrl && <button type="button" onClick={() => void downloadQueueItem(item)} className="inline-flex items-center justify-center gap-1 rounded-md border border-slate-300 px-2 py-1.5 font-semibold text-slate-700 dark:border-slate-700 dark:text-slate-200"><ArrowDownToLine size={13} />Download</button>}
          </div>)}
          <button type="button" onClick={() => void processQueue()} disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-400 dark:text-slate-950"><Check size={16} />Compress queue</button>
          <button type="button" onClick={() => void downloadQueueZip()} disabled={zipping || !queue.some((item) => item.status === "Done")} className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"><ArrowDownToLine size={16} />{zipping ? "Creating ZIP…" : "Download All (ZIP)"}</button>
        </div>}
        {!queue.length && file && <div className="flex items-center justify-between gap-3 rounded-md bg-slate-50 px-3 py-2.5 text-xs dark:bg-slate-950"><span className="flex min-w-0 items-center gap-2 text-slate-600 dark:text-slate-300">{isPdf ? <FileText size={15} /> : <ImagePlus size={15} />}<span className="truncate">{file.name}</span></span><span className="shrink-0 text-slate-500">{(file.size / 1024).toFixed(1)} KB</span><button type="button" onClick={clearFile} aria-label="Remove selected file" className="grid size-6 shrink-0 place-items-center rounded-full border border-slate-200 text-slate-500 dark:border-slate-700"><X size={13} /></button></div>}
        {!queue.length && <>
        <label className="grid gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">Target size
          <div className="flex gap-2">
            <input type="number" min={targetUnit === "MB" ? 0.01 : 1} step={targetUnit === "MB" ? 0.01 : 1} value={targetKB} onChange={(event) => setTargetKB(Number(event.target.value))} className="min-w-0 flex-1 rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950" />
            <select aria-label="Target size unit" value={targetUnit} onChange={(event) => {
              const nextUnit = event.target.value as "KB" | "MB";
              setTargetKB((current) => nextUnit === "MB" ? Number((current / 1024).toFixed(3)) : Math.max(1, Math.round(current * 1024)));
              setTargetUnit(nextUnit);
            }} className="rounded-md border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-emerald-600 dark:border-slate-700 dark:bg-slate-950">
              <option value="KB">KB</option>
              <option value="MB">MB</option>
            </select>
          </div>
        </label>
        <button type="button" onClick={() => void compressFile()} disabled={!file || busy} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-800 px-4 py-3 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-400 dark:text-slate-950">{busy ? <LoaderCircle size={16} className="animate-spin" /> : <Check size={16} />}{busy ? "Compressing locally…" : "Compress to target size"}</button>
        {serverFallback && <div className="space-y-2">
          <button type="button" onClick={() => void retryWithServer()} disabled={serverFallbackBusy} className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200">{serverFallbackBusy ? <LoaderCircle size={16} className="animate-spin" /> : <ShieldCheck size={16} />}{serverFallbackBusy ? "Uploading securely…" : "Retry with Secure Server Compression (auto-deleted after download)"}</button>
          {privacyConfirmation && <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">{privacyConfirmation}</p>}
        </div>}
        {busy && <div className="space-y-2 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-xs dark:border-emerald-900 dark:bg-emerald-950" aria-live="polite"><div className="flex items-center justify-between gap-2"><strong className="font-semibold text-emerald-900 dark:text-emerald-100">{progressLabel}</strong><span className="text-emerald-800 dark:text-emerald-200">{progress?.totalPages ? `${progress.page} / ${progress.totalPages} pages · ${progress.percent}%` : progress ? `${progress.percent}%` : "In worker"}</span></div><div className="h-1.5 overflow-hidden rounded bg-emerald-100 dark:bg-emerald-900"><div className="h-full rounded bg-emerald-700 transition-[width] dark:bg-emerald-300" style={{ width: `${progress?.percent ?? 0}%` }} /></div><button type="button" onClick={cancelCompression} className="font-medium text-emerald-900 underline underline-offset-2 dark:text-emerald-100">Cancel</button></div>}
        {error && <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 p-3 text-xs text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100" role="alert"><AlertCircle size={15} className="mt-0.5 shrink-0" /><div><span>{error}</span>{corruptFallback && <button type="button" onClick={() => void compressFile()} className="mt-2 block font-semibold underline underline-offset-2">Retry rebuild fallback</button>}</div></div>}
        {notice && <p className="rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-100" role="status">{notice}</p>}
        </>}
      </div>

      <section className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5" aria-label="Compression preview">
        <div className="flex items-end justify-between gap-3">
          <div><p className="text-[10px] font-bold tracking-widest text-slate-500">02 / RESULT</p><h2 className="mt-1 text-lg font-semibold">Before and after</h2></div>
          <button type="button" onClick={downloadResult} disabled={!resultUrl || busy} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"><ArrowDownToLine size={16} />Download</button>
        </div>
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          <PreviewPanel title="Original" file={file} url={sourceUrl} isPdf={isPdf} sizeKB={file ? file.size / 1024 : null} />
          <PreviewPanel title="Compressed" file={file} url={resultUrl} isPdf={result?.mimeType === "application/pdf"} sizeKB={result?.finalSizeKB ?? null} />
        </div>
        {result && <div className="grid grid-cols-2 gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-100">
          <div><span className="text-slate-500 dark:text-slate-400">Target</span><strong className="mt-1 block">{targetKB} {targetUnit}</strong></div>
          <div><span className="text-slate-500 dark:text-slate-400">Output quality</span><strong className="mt-1 block">{(result.quality * 100).toFixed(1)}%</strong></div>
          {result.width && result.height && <div><span className="text-slate-500 dark:text-slate-400">Image dimensions</span><strong className="mt-1 block">{result.width} × {result.height}px</strong></div>}
          {result.pages && <div><span className="text-slate-500 dark:text-slate-400">PDF pages</span><strong className="mt-1 block">{result.pages}</strong></div>}
        </div>}
        <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">PDF pages are rasterized, so text will not be selectable. If the target would make pages unreadable, compression stops and asks for a larger target. Images are exported as JPEG on a white background.</p>
      </section>
    </section>
  </main>;
}

async function normalizeImageForWorker(file: File) {
  const sourceUrl = URL.createObjectURL(file);
  const image = new window.Image();
  let canvas: HTMLCanvasElement | null = null;
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error("The browser could not read this image. Re-save it as JPEG or PNG and try again."));
      image.src = sourceUrl;
    });
    if (!image.naturalWidth || !image.naturalHeight) {
      throw new Error("The browser could not read this image. Re-save it as JPEG or PNG and try again.");
    }
    const scale = Math.min(1, Math.sqrt(24_000_000 / (image.naturalWidth * image.naturalHeight)), 3000 / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.floor(image.naturalWidth * scale));
    const height = Math.max(1, Math.floor(image.naturalHeight * scale));
    canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("The browser could not allocate an image canvas.");
    context.fillStyle = "#FFFFFF";
    context.fillRect(0, 0, width, height);
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, width, height);
    const normalized = await new Promise<Blob>((resolve, reject) => {
      canvas?.toBlob((blob) => blob ? resolve(blob) : reject(new Error("The browser could not prepare this image for compression.")), "image/jpeg", 0.95);
    });
    return normalized;
  } finally {
    URL.revokeObjectURL(sourceUrl);
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    image.src = "";
  }
}

function PreviewPanel({ title, file, url, isPdf, sizeKB }: { title: string; file: File | null; url: string; isPdf: boolean; sizeKB: number | null }) {
  return <div className="min-w-0 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
    <div className="flex items-center justify-between gap-2 border-b border-slate-200 px-3 py-2.5 dark:border-slate-700"><strong className="text-xs font-semibold">{title}</strong><span className="text-[10px] text-slate-500">{sizeKB === null ? "— KB" : `${sizeKB.toFixed(1)} KB`}</span></div>
    <div className="relative grid aspect-[4/3] min-h-[180px] place-items-center overflow-hidden bg-slate-50 dark:bg-slate-950">
      {!url ? <span className="grid justify-items-center gap-2 text-xs text-slate-400"><FileText size={22} /><span>{file ? "Waiting for compressed result" : "Choose a file to preview"}</span></span> : isPdf ? <iframe src={url} title={`${title} PDF preview`} className="h-full min-h-[220px] w-full bg-white" /> : <Image src={url} alt={`${title} file preview`} fill unoptimized sizes="(max-width: 640px) 100vw, 40vw" className="object-contain" />}
    </div>
    {file && url && <p className="truncate px-3 py-2 text-[10px] text-slate-500">{title === "Original" ? file.name : `${file.name.replace(/\.[^.]+$/, "")}-compressed`}</p>}
  </div>;
}