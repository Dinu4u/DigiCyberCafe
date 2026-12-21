import { PDFDocument } from "pdf-lib";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { MIN_PDF_JPEG_QUALITY, MIN_PDF_RENDER_SCALE } from "@/lib/pdf/compressionSettings";

type WorkerRequest = {
  fileData: ArrayBuffer;
  fileName: string;
  mimeType: string;
  targetSizeKB: number;
};
type ProgressMessage = {
  type: "progress";
  stage: "reading" | "rendering" | "compressing" | "assembling";
  page: number;
  totalPages: number;
  percent: number;
};
type WorkerResponse =
  | ProgressMessage
  | { type: "success"; resultData: ArrayBuffer; mimeType: "image/jpeg" | "application/pdf"; finalSizeKB: number; quality: number; width?: number; height?: number; pages?: number }
  | { type: "failure"; message: string; kind: "invalid" | "unsupported" | "unreachable" | "processing" | "decode" | "password" | "corrupt" };
type PdfPageRecord = { width: number; height: number };

const MAX_IMAGE_PIXELS = 24_000_000;
const MAX_RENDER_EDGE = 2500;
const MIN_IMAGE_EDGE = 80;
const MAX_RESIZE_ATTEMPTS = 8;
const QUALITY_ITERATIONS = 7;

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: WorkerResponse, transfer?: Transferable[]) => void;
};

pdfjs.GlobalWorkerOptions.workerSrc = new URL("pdfjs-dist/legacy/build/pdf.worker.mjs", import.meta.url).toString();

workerScope.onmessage = async ({ data }) => {
  try {
    validateRequest(data);
    postProgress("reading");
    const result = data.mimeType === "application/pdf" || data.fileName.toLowerCase().endsWith(".pdf")
      ? await compressPdf(data)
      : await compressImage(data);
    const resultData = result.bytes.buffer.slice(
      result.bytes.byteOffset,
      result.bytes.byteOffset + result.bytes.byteLength,
    ) as ArrayBuffer;
    workerScope.postMessage({
      type: "success",
      resultData,
      mimeType: result.mimeType,
      finalSizeKB: resultData.byteLength / 1024,
      quality: result.quality,
      width: "width" in result ? result.width : undefined,
      height: "height" in result ? result.height : undefined,
      pages: "pages" in result ? result.pages : undefined,
    }, [resultData]);
  } catch (caught) {
    const error = caught instanceof CompressionWorkerError
      ? caught
      : new CompressionWorkerError("processing", caught instanceof Error ? caught.message : "The file could not be compressed.");
    workerScope.postMessage({ type: "failure", kind: error.kind, message: error.message });
  }
};

function validateRequest(data: WorkerRequest) {
  if (!(data?.fileData instanceof ArrayBuffer) || data.fileData.byteLength === 0) {
    throw new CompressionWorkerError("invalid", "Choose a non-empty image or PDF file.");
  }
  if (!Number.isFinite(data.targetSizeKB) || data.targetSizeKB < 1) {
    throw new CompressionWorkerError("invalid", "Enter a target size of at least 1 KB.");
  }
  const isPdf = data.mimeType === "application/pdf" || data.fileName.toLowerCase().endsWith(".pdf");
  const validImage = ["image/jpeg", "image/png", "image/webp"].includes(data.mimeType) || /\.(jpe?g|png|webp)$/i.test(data.fileName);
  if (!isPdf && !validImage) {
    throw new CompressionWorkerError("unsupported", "This file type is not supported. Choose JPEG, PNG, WebP, or PDF.");
  }
}

async function compressImage(data: WorkerRequest) {
  if (typeof OffscreenCanvas === "undefined" || typeof createImageBitmap !== "function") {
    throw new CompressionWorkerError("unsupported", "This browser does not support local image compression.");
  }
  let bitmap: ImageBitmap | null = null;
  let canvas: OffscreenCanvas | null = null;
  try {
    try {
      bitmap = await createImageBitmap(new Blob([data.fileData], { type: data.mimeType }));
    } catch {
      throw new CompressionWorkerError("decode", "The background processor could not decode the source image.");
    }
    if (!bitmap.width || !bitmap.height) throw new CompressionWorkerError("invalid", "The image could not be decoded.");
    const targetBytes = data.targetSizeKB * 1024;
    const initialScale = Math.min(1, Math.sqrt(MAX_IMAGE_PIXELS / (bitmap.width * bitmap.height)), MAX_RENDER_EDGE / Math.max(bitmap.width, bitmap.height));
    let width = Math.max(1, Math.floor(bitmap.width * initialScale));
    let height = Math.max(1, Math.floor(bitmap.height * initialScale));
    let minimumBlob: Blob | null = null;

    for (let attempt = 0; attempt < MAX_RESIZE_ATTEMPTS; attempt += 1) {
      canvas = drawBitmapOnWhite(bitmap, width, height);
      minimumBlob = await encodeImage(canvas, 0.01);
      if (minimumBlob.size <= targetBytes) break;
      const scaleFactor = Math.sqrt(targetBytes / minimumBlob.size) * 0.95;
      const nextWidth = Math.floor(width * scaleFactor);
      const nextHeight = Math.floor(height * scaleFactor);
      if (nextWidth < MIN_IMAGE_EDGE || nextHeight < MIN_IMAGE_EDGE || (nextWidth === width && nextHeight === height)) break;
      canvas.width = 0;
      canvas.height = 0;
      canvas = null;
      width = nextWidth;
      height = nextHeight;
    }

    if (!canvas || !minimumBlob || minimumBlob.size > targetBytes) {
      throw new CompressionWorkerError("unreachable", `This image cannot be reduced to ${data.targetSizeKB} KB without severe quality loss.`);
    }

    let bestBlob = minimumBlob;
    let bestQuality = 0.01;
    let low = 0.01;
    let high = 1;
    for (let iteration = 0; iteration < QUALITY_ITERATIONS; iteration += 1) {
      const quality = (low + high) / 2;
      const candidate = await encodeImage(canvas, quality);
      if (candidate.size <= targetBytes) {
        bestBlob = candidate;
        bestQuality = quality;
        low = quality;
      } else {
        high = quality;
      }
      if (candidate.size <= targetBytes && candidate.size >= targetBytes * 0.95) break;
    }

    return {
      bytes: new Uint8Array(await bestBlob.arrayBuffer()),
      mimeType: "image/jpeg" as const,
      quality: bestQuality,
      width,
      height,
    };
  } catch (caught) {
    if (caught instanceof CompressionWorkerError) throw caught;
    if (/memory|allocation|quota|too large/i.test(caught instanceof Error ? caught.message : "")) {
      throw new CompressionWorkerError("unreachable", "The image is too large for available browser memory. Try a smaller image.");
    }
    throw new CompressionWorkerError("processing", caught instanceof Error ? caught.message : "The image could not be compressed.");
  } finally {
    bitmap?.close();
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}

function drawBitmapOnWhite(bitmap: ImageBitmap, width: number, height: number) {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new CompressionWorkerError("processing", "The browser could not allocate the image canvas.");
  context.fillStyle = "#FFFFFF";
  context.fillRect(0, 0, width, height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, width, height);
  return canvas;
}

async function encodeImage(canvas: OffscreenCanvas, quality: number) {
  const blob = await canvas.convertToBlob({ type: "image/jpeg", quality });
  if (!blob.size || blob.type !== "image/jpeg") {
    throw new CompressionWorkerError("unsupported", "The browser could not encode a JPEG image.");
  }
  return blob;
}

async function compressPdf(data: WorkerRequest) {
  let loadingTask: ReturnType<typeof pdfjs.getDocument> | null = null;
  let pdfWorkerPort: Worker | null = null;
  const pageRecords: PdfPageRecord[] = [];
  try {
    pdfWorkerPort = new Worker(new URL("pdfjs-dist/legacy/build/pdf.worker.mjs", import.meta.url), { type: "module" });
    pdfjs.GlobalWorkerOptions.workerPort = pdfWorkerPort;
    try {
      await PDFDocument.load(data.fileData, { ignoreEncryption: true });
    } catch (caught) {
      const name = errorName(caught);
      if (name === "PasswordException" || /password|encrypt/i.test(errorMessage(caught))) {
        throw new CompressionWorkerError("password", "This PDF is password-protected. Please unlock it first or use Secure Server Compression.");
      }
      if (name === "InvalidPDFException" || /xref|invalid pdf|parse error|cross.reference/i.test(errorMessage(caught))) {
        try {
          const rebuilt = await rebuildCorruptFallback(data);
          return { bytes: rebuilt.bytes, mimeType: "application/pdf" as const, quality: MIN_PDF_JPEG_QUALITY, pages: rebuilt.pages };
        } catch {
          throw new CompressionWorkerError("corrupt", "Corrupted PDF structure");
        }
      }
      throw new CompressionWorkerError("processing", errorMessage(caught));
    }

    let source: pdfjs.PDFDocumentProxy;
    try {
      loadingTask = pdfjs.getDocument({ data: new Uint8Array(data.fileData), useWorkerFetch: false });
      source = await loadingTask.promise;
    } catch (caught) {
      if (isPasswordError(caught)) {
        throw new CompressionWorkerError("password", "This PDF is password-protected. Please unlock it first or use Secure Server Compression.");
      }
      if (isInvalidPdfError(caught)) {
        try {
          const rebuilt = await rebuildCorruptFallback(data);
          return { bytes: rebuilt.bytes, mimeType: "application/pdf" as const, quality: MIN_PDF_JPEG_QUALITY, pages: rebuilt.pages };
        } catch {
          throw new CompressionWorkerError("corrupt", "Corrupted PDF structure");
        }
      }
      throw caught;
    }
    if (!source.numPages) throw new CompressionWorkerError("invalid", "The PDF does not contain any pages.");
    if (source.numPages > 120) throw new CompressionWorkerError("unreachable", "This PDF has too many pages to compress safely in browser memory.");

    let totalArea = 0;
    let maxEdge = 0;
    for (let pageNumber = 1; pageNumber <= source.numPages; pageNumber += 1) {
      const page = await source.getPage(pageNumber);
      const viewport = page.getViewport({ scale: 1 });
      pageRecords.push({ width: viewport.width, height: viewport.height });
      totalArea += viewport.width * viewport.height;
      maxEdge = Math.max(maxEdge, viewport.width, viewport.height);
      await page.cleanup();
    }
    const startScale = Math.min(1.5, MAX_RENDER_EDGE / maxEdge, Math.sqrt(MAX_IMAGE_PIXELS / totalArea));
    const minimumScale = Math.min(MIN_PDF_RENDER_SCALE, startScale);
    let scale = startScale;
    let bestPdf: Uint8Array | null = null;
    let bestQuality = MIN_PDF_JPEG_QUALITY;

    for (let attempt = 0; attempt < MAX_RESIZE_ATTEMPTS; attempt += 1) {
      const minimumJpegs = await renderPagesToJpegs(source, pageRecords, scale, MIN_PDF_JPEG_QUALITY);
      const minimumPdf = await encodePdf(minimumJpegs, pageRecords, "compressing");
      postProgress("compressing", source.numPages, source.numPages);
      if (minimumPdf.byteLength <= data.targetSizeKB * 1024) {
        bestPdf = minimumPdf;
        break;
      }

      const scaleFactor = Math.sqrt((data.targetSizeKB * 1024) / minimumPdf.byteLength) * 0.95;
      const nextScale = Math.max(minimumScale, scale * scaleFactor);
      if (nextScale >= scale) break;
      scale = nextScale;
    }

    if (!bestPdf) {
      throw new CompressionWorkerError("unreachable", `This PDF cannot reach ${data.targetSizeKB} KB while keeping its pages readable. Increase the target size and try again.`);
    }

    let low = MIN_PDF_JPEG_QUALITY;
    let high = 1;
    for (let iteration = 0; iteration < QUALITY_ITERATIONS; iteration += 1) {
      const quality = (low + high) / 2;
      const candidateJpegs = await renderPagesToJpegs(source, pageRecords, scale, quality);
      const candidate = await encodePdf(candidateJpegs, pageRecords, "compressing");
      if (candidate.byteLength <= data.targetSizeKB * 1024) {
        bestPdf = candidate;
        bestQuality = quality;
        low = quality;
      } else {
        high = quality;
      }
      if (candidate.byteLength <= data.targetSizeKB * 1024 && candidate.byteLength >= data.targetSizeKB * 1024 * 0.95) break;
    }

    if (bestPdf.byteLength > data.targetSizeKB * 1024) {
      throw new CompressionWorkerError("unreachable", `This PDF cannot reach ${data.targetSizeKB} KB while keeping its pages readable. Increase the target size and try again.`);
    }
    postProgress("assembling", source.numPages, source.numPages);
    return { bytes: bestPdf, mimeType: "application/pdf" as const, quality: bestQuality, pages: source.numPages };
  } catch (caught) {
    if (caught instanceof CompressionWorkerError) throw caught;
    throw new CompressionWorkerError("processing", caught instanceof Error ? caught.message : "The PDF could not be compressed.");
  } finally {
    await loadingTask?.destroy().catch(() => undefined);
    pdfjs.GlobalWorkerOptions.workerPort = null;
    pdfWorkerPort?.terminate();
  }

  async function rebuildCorruptFallback(data: WorkerRequest) {
    const task = pdfjs.getDocument({ data: new Uint8Array(data.fileData), useWorkerFetch: false });
    const source = await task.promise;
    const records: PdfPageRecord[] = [];
    for (let index = 1; index <= source.numPages; index += 1) {
      const page = await source.getPage(index);
      const viewport = page.getViewport({ scale: 1 });
      records.push({ width: viewport.width, height: viewport.height });
      await page.cleanup();
    }
    const fallbackJpegs = await renderPagesToJpegs(source, records, 0.5, MIN_PDF_JPEG_QUALITY);
    const fallbackPdf = await encodePdf(fallbackJpegs, records, "assembling");
    await task.destroy().catch(() => undefined);
    if (!fallbackPdf.byteLength) throw new Error("Fallback rebuild produced no PDF.");
    return { bytes: fallbackPdf, pages: source.numPages };
  }
}

async function renderPagesToJpegs(source: pdfjs.PDFDocumentProxy, records: PdfPageRecord[], scale: number, quality: number) {
  const jpegs: Uint8Array[] = [];
  for (let index = 0; index < records.length; index += 1) {
    let page: pdfjs.PDFPageProxy | null = null;
    let canvas: OffscreenCanvas | null = null;
    let jpegBlob: Blob | null = null;
    let jpegBytes: Uint8Array | null = null;
    try {
      page = await source.getPage(index + 1);
      const viewport = page.getViewport({ scale });
      const width = Math.max(1, Math.ceil(viewport.width));
      const height = Math.max(1, Math.ceil(viewport.height));
      if (width * height > MAX_IMAGE_PIXELS) throw new CompressionWorkerError("unreachable", "A PDF page is too large to render safely in browser memory.");
      canvas = new OffscreenCanvas(width, height);
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) throw new CompressionWorkerError("processing", "The browser could not allocate a PDF page canvas.");
      context.fillStyle = "#FFFFFF";
      context.fillRect(0, 0, width, height);
      postProgress("rendering", index, records.length);
      try {
        await page.render({
          canvas: canvas as unknown as HTMLCanvasElement,
          canvasContext: context as unknown as CanvasRenderingContext2D,
          viewport,
          background: "#ffffff",
        }).promise;
      } catch (caught) {
        const retryViewport = page.getViewport({ scale: 1 });
        const retryWidth = Math.max(1, Math.ceil(retryViewport.width));
        const retryHeight = Math.max(1, Math.ceil(retryViewport.height));
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
          canvas = new OffscreenCanvas(retryWidth, retryHeight);
        }
        const retryContext = canvas?.getContext("2d", { alpha: false });
        if (!retryContext) throw new CompressionWorkerError("unsupported", `Page ${index + 1} could not be rendered: ${errorMessage(caught)}`);
        retryContext.fillStyle = "#FFFFFF";
        retryContext.fillRect(0, 0, retryWidth, retryHeight);
        try {
          await page.render({
            canvas: canvas as unknown as HTMLCanvasElement,
            canvasContext: retryContext as unknown as CanvasRenderingContext2D,
            viewport: retryViewport,
            background: "#ffffff",
          }).promise;
        } catch (retryError) {
          throw new CompressionWorkerError("unsupported", `Page ${index + 1} could not be rendered because ${errorMessage(retryError)}.`);
        }
      }
      jpegBlob = await canvas.convertToBlob({ type: "image/jpeg", quality });
      canvas.width = 0;
      canvas.height = 0;
      canvas = null;
      await page.cleanup();
      page = null;
      jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
      jpegBlob = null;
      jpegs.push(jpegBytes);
      jpegBytes = null;
      postProgress("rendering", index + 1, records.length);
    } finally {
      if (canvas) {
        canvas.width = 0;
        canvas.height = 0;
        canvas = null;
      }
      if (page) {
        await page.cleanup();
        page = null;
      }
      jpegBlob = null;
      jpegBytes = null;
    }
  }
  return jpegs;
}

async function encodePdf(jpegs: Uint8Array[], records: PdfPageRecord[], phase: "compressing" | "assembling") {
  let output: (PDFDocument & { cleanup?: () => Promise<void>; destroy?: () => Promise<void> }) | null = await PDFDocument.create();
  try {
    for (let index = 0; index < jpegs.length; index += 1) {
      const jpeg = await output.embedJpg(jpegs[index]);
      const outputPage = output.addPage([records[index].width, records[index].height]);
      outputPage.drawImage(jpeg, { x: 0, y: 0, width: records[index].width, height: records[index].height });
      postProgress(phase, index + 1, jpegs.length);
    }
    return await output.save({ useObjectStreams: true });
  } finally {
    if (output) {
      const lifecycle = output as unknown as { cleanup?: () => Promise<void>; destroy?: () => Promise<void> };
      if (!lifecycle.cleanup) lifecycle.cleanup = async () => undefined;
      if (!lifecycle.destroy) lifecycle.destroy = async () => undefined;
      await lifecycle.cleanup();
      await lifecycle.destroy();
      output = null;
      jpegs.length = 0;
    }
  }
}

function postProgress(stage: ProgressMessage["stage"], page = 0, totalPages = 0) {
  const percent = totalPages > 0 ? Math.min(100, Math.round((page / totalPages) * 100)) : 0;
  workerScope.postMessage({ type: "progress", stage, page, totalPages, percent });
}

class CompressionWorkerError extends Error {
  constructor(readonly kind: "invalid" | "unsupported" | "unreachable" | "processing" | "decode" | "password" | "corrupt", message: string) {
    super(message);
    this.name = "CompressionWorkerError";
  }
}

function errorName(error: unknown) {
  return error && typeof error === "object" && "name" in error ? String((error as { name?: unknown }).name) : "";
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

function isPasswordError(error: unknown) {
  return errorName(error) === "PasswordException" || /password|encrypt/i.test(errorMessage(error));
}

function isInvalidPdfError(error: unknown) {
  return errorName(error) === "InvalidPDFException" || /xref|invalid pdf|parse error|cross.reference/i.test(errorMessage(error));
}