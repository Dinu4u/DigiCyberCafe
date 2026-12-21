import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { MIN_PDF_JPEG_QUALITY, MIN_PDF_RENDER_SCALE } from "@/lib/pdf/compressionSettings";

export type PdfFallbackProgress = {
  type: "progress";
  stage: "reading" | "rendering" | "compressing" | "assembling";
  page: number;
  totalPages: number;
  percent: number;
};

type PageRecord = { width: number; height: number };

const MAX_IMAGE_PIXELS = 24_000_000;
const MAX_RENDER_EDGE = 2500;
const MAX_RESIZE_ATTEMPTS = 8;
const QUALITY_ITERATIONS = 7;

pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.mjs", import.meta.url).toString();

export async function compressPdfMainThread(
  fileData: ArrayBuffer,
  targetSizeKB: number,
  signal: AbortSignal,
  onProgress: (message: PdfFallbackProgress) => void,
  assemblePdf: (pages: Uint8Array[], records: PageRecord[]) => Promise<Uint8Array>,
) {
  const loadingTask = pdfjs.getDocument({ data: new Uint8Array(fileData), useWorkerFetch: false });
  onProgress({ type: "progress", stage: "reading", page: 0, totalPages: 0, percent: 0 });
  const source = await loadingTask.promise;
  throwIfCancelled(signal);
  if (!source.numPages) throw new Error("The PDF does not contain any pages.");
  if (source.numPages > 120) throw new Error("This PDF has too many pages to compress safely in browser memory.");

  const records: PageRecord[] = [];
  const pages = [];
  let totalArea = 0;
  let maxEdge = 0;
  for (let pageNumber = 1; pageNumber <= source.numPages; pageNumber += 1) {
    throwIfCancelled(signal);
    const page = await source.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1 });
    records.push({ width: viewport.width, height: viewport.height });
    pages.push(page);
    totalArea += viewport.width * viewport.height;
    maxEdge = Math.max(maxEdge, viewport.width, viewport.height);
  }

  const startScale = Math.min(1.5, MAX_RENDER_EDGE / maxEdge, Math.sqrt(MAX_IMAGE_PIXELS / totalArea));
  const minimumScale = Math.min(MIN_PDF_RENDER_SCALE, startScale);
  let scale = startScale;
  let bestPdf: Uint8Array | null = null;
  let bestQuality = MIN_PDF_JPEG_QUALITY;

  for (let attempt = 0; attempt < MAX_RESIZE_ATTEMPTS; attempt += 1) {
    throwIfCancelled(signal);
    const pageImages = await renderPages(pages, records, scale, MIN_PDF_JPEG_QUALITY, source.numPages, signal, onProgress);
    const minimumPdf = await assemblePdf(pageImages, records);
    if (minimumPdf.byteLength <= targetSizeKB * 1024) {
      bestPdf = minimumPdf;
      break;
    }
    const scaleFactor = Math.sqrt((targetSizeKB * 1024) / minimumPdf.byteLength) * 0.95;
    const nextScale = Math.max(minimumScale, scale * scaleFactor);
    if (nextScale >= scale) break;
    scale = nextScale;
  }

  if (!bestPdf) throw new Error(`This PDF cannot reach ${targetSizeKB} KB while keeping its pages readable. Increase the target size and try again.`);

  let low = MIN_PDF_JPEG_QUALITY;
  let high = 1;
  for (let iteration = 0; iteration < QUALITY_ITERATIONS; iteration += 1) {
    throwIfCancelled(signal);
    const quality = (low + high) / 2;
    const pageImages = await renderPages(pages, records, scale, quality, source.numPages, signal, onProgress);
    const candidate = await assemblePdf(pageImages, records);
    if (candidate.byteLength <= targetSizeKB * 1024) {
      bestPdf = candidate;
      bestQuality = quality;
      low = quality;
    } else {
      high = quality;
    }
    if (candidate.byteLength <= targetSizeKB * 1024 && candidate.byteLength >= targetSizeKB * 1024 * 0.95) break;
  }

  if (bestPdf.byteLength > targetSizeKB * 1024) {
    throw new Error(`This PDF cannot reach ${targetSizeKB} KB while keeping its pages readable. Increase the target size and try again.`);
  }
  onProgress({ type: "progress", stage: "assembling", page: source.numPages, totalPages: source.numPages, percent: 100 });
  const result = bestPdf;
  await loadingTask.destroy().catch(() => undefined);
  return { resultData: result.buffer.slice(result.byteOffset, result.byteOffset + result.byteLength) as ArrayBuffer, pages: source.numPages, quality: bestQuality };
}

async function renderPages(pages: pdfjs.PDFPageProxy[], records: PageRecord[], scale: number, quality: number, totalPages: number, signal: AbortSignal, onProgress: (message: PdfFallbackProgress) => void) {
  const images: Uint8Array[] = [];
  for (let index = 0; index < pages.length; index += 1) {
    throwIfCancelled(signal);
    const viewport = pages[index].getViewport({ scale });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.ceil(viewport.width));
    canvas.height = Math.max(1, Math.ceil(viewport.height));
    if (canvas.width * canvas.height > MAX_IMAGE_PIXELS) throw new Error("A PDF page is too large to render safely in browser memory.");
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("The browser could not allocate a PDF page canvas.");
    context.fillStyle = "#FFFFFF";
    context.fillRect(0, 0, canvas.width, canvas.height);
    onProgress({ type: "progress", stage: "rendering", page: index, totalPages, percent: Math.round((index / totalPages) * 100) });
    await pages[index].render({ canvas, canvasContext: context, viewport, background: "#ffffff" }).promise;
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error("The browser could not encode a PDF page.")), "image/jpeg", quality));
    images.push(new Uint8Array(await blob.arrayBuffer()));
    canvas.width = 0;
    canvas.height = 0;
    await pages[index].cleanup();
    onProgress({ type: "progress", stage: "rendering", page: index + 1, totalPages, percent: Math.round(((index + 1) / totalPages) * 100) });
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  return images;
}

function throwIfCancelled(signal: AbortSignal) {
  if (signal.aborted) throw new DOMException("Compression cancelled.", "AbortError");
}
