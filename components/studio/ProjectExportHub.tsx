"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, Clipboard, Download } from "lucide-react";

type ExportPhoto = { filename: string; client1_liked: boolean; client2_liked: boolean };
type ExportProject = { id: string; weddingName: string; clientOneName: string; clientTwoName: string; quota: number; photos: ExportPhoto[] };

function baseName(filename: string) {
  return filename.replace(/\.[^.]+$/, "");
}

function encodeBase64(value: string) {
  const bytes = new TextEncoder().encode(value);
  let binary = "";
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary);
}

function downloadText(filename: string, text: string, mimeType: string) {
  const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export default function ProjectExportHub({ project }: { project: ExportProject }) {
  const [copied, setCopied] = useState(false);
  const [exportError, setExportError] = useState("");
  const mutual = useMemo(() => project.photos
    .filter((photo) => photo.client1_liked && photo.client2_liked)
    .map((photo) => baseName(photo.filename)), [project.photos]);
  const filterString = mutual.join(", ");

  async function copyFilter() {
    setExportError("");
    try {
      await navigator.clipboard.writeText(filterString);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setExportError("Clipboard access was denied. Select and copy the filter text manually.");
    }
  }

  const jsxList = JSON.stringify(mutual).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  const jsxScript = `#target photoshop\nvar selectedFiles = ${jsxList};\nvar output = File.saveDialog("Save selected photo filenames");\nif (output) { output.encoding = "UTF-8"; output.open("w"); output.writeln(selectedFiles.join("\\n")); output.close(); }\n`;
  const csvEscape = (value: string) => `"${value.replace(/"/g, '""')}"`;
  const csv = [
    ["Filename", `${project.clientOneName} selected`, `${project.clientTwoName} selected`, "Mutual pick"].map(csvEscape).join(","),
    ...project.photos.map((photo) => [
      photo.filename,
      photo.client1_liked ? "Yes" : "No",
      photo.client2_liked ? "Yes" : "No",
      photo.client1_liked && photo.client2_liked ? "Yes" : "No",
    ].map(csvEscape).join(",")),
  ].join("\r\n");
  const encodedNames = mutual.map(encodeBase64);
  const windowsScript = [
    "@echo off",
    'set "DCC_LIST=%TEMP%\\digicybercafe-selection-%RANDOM%.txt"',
    ...(encodedNames.length
      ? [`>"%DCC_LIST%" echo ${encodedNames[0]}`, ...encodedNames.slice(1).map((name) => `>>"%DCC_LIST%" echo ${name}`)]
      : ['type nul > "%DCC_LIST%"']),
    `powershell -NoProfile -Command "$lines = Get-Content -LiteralPath $env:DCC_LIST; $names = @($lines | ForEach-Object { [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($_)) }); Set-Clipboard ($names -join ', ')"`,
    'del "%DCC_LIST%"',
  ].join("\r\n") + "\r\n";
  const macScript = `#!/bin/sh\nbase64 -D <<'DCC_SELECTION' | pbcopy\n${encodeBase64(mutual.join(", "))}\nDCC_SELECTION\necho 'Lightroom selection copied.'\n`;

  const whatsappMessage = `${project.weddingName}: ${mutual.length} mutual picks are ready for Lightroom export.`;

  return <main className="min-h-[70vh] bg-stone-50 px-4 py-10 text-slate-900 sm:px-7">
    <div className="mx-auto max-w-4xl">
      <Link href="/studio/dashboard" className="inline-flex items-center gap-2 text-sm text-slate-600"><ArrowLeft size={16} /> Back to studio</Link>
      <p className="mt-6 text-xs font-bold tracking-[0.18em] text-emerald-800">SELECTION EXPORT HUB</p>
      <h1 className="mt-2 text-3xl font-semibold">{project.weddingName}</h1>
      <p className="mt-2 text-slate-600">{mutual.length} mutual picks · Quota {project.quota}</p>
      <section className="mt-7 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold">Lightroom Library Filter</h2>
        <p className="mt-1 text-sm text-slate-600">Copy the mutual-pick filename stems as a comma-separated filter.</p>
        <textarea readOnly value={filterString} aria-label="Lightroom filter string" className="mt-4 min-h-28 w-full rounded-lg border border-stone-300 bg-stone-50 p-3 font-mono text-sm" />
        <button type="button" onClick={() => void copyFilter()} className="mt-3 inline-flex items-center gap-2 rounded-lg bg-emerald-800 px-4 py-2.5 font-semibold text-white"><Clipboard size={17} /> {copied ? "Copied" : "Copy Lightroom filter"}</button>
        {exportError && <p role="alert" className="mt-3 text-sm text-red-800">{exportError}</p>}
      </section>
      <section className="mt-5 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold">Download exports</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <button onClick={() => downloadText("copy-lightroom-list.bat", windowsScript, "text/plain")} className="flex items-center gap-2 rounded-lg border border-stone-300 p-3 text-left hover:bg-stone-50"><Download size={17} /> Windows clipboard script (.bat)</button>
          <button onClick={() => downloadText("copy-lightroom-list.command", macScript, "text/plain")} className="flex items-center gap-2 rounded-lg border border-stone-300 p-3 text-left hover:bg-stone-50"><Download size={17} /> Mac clipboard script (.command)</button>
          <button onClick={() => downloadText("selected-filenames.jsx", jsxScript, "text/plain")} className="flex items-center gap-2 rounded-lg border border-stone-300 p-3 text-left hover:bg-stone-50"><Download size={17} /> Photoshop filename export (.jsx)</button>
          <button onClick={() => downloadText("album-selection.csv", csv, "text/csv;charset=utf-8")} className="flex items-center gap-2 rounded-lg border border-stone-300 p-3 text-left hover:bg-stone-50"><Download size={17} /> Karizma / Canvera CSV</button>
        </div>
        <div className="mt-5">
          <a href={`https://wa.me/?text=${encodeURIComponent(whatsappMessage)}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-emerald-800 px-4 py-2.5 font-semibold text-emerald-900"><Check size={17} /> Send completion summary on WhatsApp</a>
        </div>
      </section>
      <p className="mt-4 text-xs leading-5 text-slate-500">The download scripts copy filenames only; they do not move or modify original photo files. Review each script before running it.</p>
    </div>
  </main>;
}
