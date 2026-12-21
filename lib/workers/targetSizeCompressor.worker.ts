import { PDFDocument } from "pdf-lib";

type FileRequest = {
  kind?: "file";
  fileData: ArrayBuffer;
  fileName: string;
  mimeType: string;
  targetSizeKB: number;
};
type PdfAssemblyRequest = {
  kind: "pdf-assembly";
  pages: ArrayBuffer[];
  records: { width: number; height: number }[];
};
type WorkerRequest = FileRequest | PdfAssemblyRequest;
type ProgressMessage = {
  type: "progress";
  stage: "reading" | "normalizing" | "rendering" | "compressing" | "assembling";
  page: number;
  totalPages: number;
  percent: number;
};
type WorkerResponse =
  | ProgressMessage
  | { type: "success"; resultData: ArrayBuffer; mimeType: "image/jpeg" | "application/pdf"; finalSizeKB: number; quality: number; width?: number; height?: number; pages?: number }
  | { type: "failure"; message: string; kind: "invalid" | "unsupported" | "unreachable" | "processing" | "decode" | "password" | "corrupt" };

const MAX_IMAGE_PIXELS = 24_000_000;
const MAX_RENDER_EDGE = 2500;
const MIN_IMAGE_EDGE = 80;
const MAX_RESIZE_ATTEMPTS = 8;
const QUALITY_ITERATIONS = 7;

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null;
  postMessage: (message: WorkerResponse, transfer?: Transferable[]) => void;
};

workerScope.onmessage = async ({ data }) => {
  try {
    if (data.kind === "pdf-assembly") {
      const bytes = await assemblePdf(data.pages, data.records);
      const resultData = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      workerScope.postMessage({ type: "success", resultData, mimeType: "application/pdf", finalSizeKB: resultData.byteLength / 1024, quality: 1, pages: data.records.length }, [resultData]);
      return;
    }
    validateRequest(data);
    postProgress("reading");
    const result = await compressImage(data);
    const resultData = result.bytes.buffer.slice(result.bytes.byteOffset, result.bytes.byteOffset + result.bytes.byteLength) as ArrayBuffer;
    workerScope.postMessage({ type: "success", resultData, mimeType: "image/jpeg", finalSizeKB: resultData.byteLength / 1024, quality: result.quality, width: result.width, height: result.height }, [resultData]);
  } catch (caught) {
    const error = caught instanceof CompressionWorkerError
      ? caught
      : new CompressionWorkerError("processing", caught instanceof Error ? caught.message : "The file could not be compressed.");
    workerScope.postMessage({ type: "failure", kind: error.kind, message: error.message });
  }
};

function validateRequest(data: FileRequest) {
  if (!(data?.fileData instanceof ArrayBuffer) || data.fileData.byteLength === 0) throw new CompressionWorkerError("invalid", "Choose a non-empty image or PDF file.");
  if (!Number.isFinite(data.targetSizeKB) || data.targetSizeKB < 1) throw new CompressionWorkerError("invalid", "Enter a target size of at least 1 KB.");
  const isPdf = data.mimeType === "application/pdf" || data.fileName.toLowerCase().endsWith(".pdf");
  const validImage = ["image/jpeg", "image/png", "image/webp"].includes(data.mimeType) || /\.(jpe?g|png|webp)$/i.test(data.fileName);
  if (isPdf || !validImage) throw new CompressionWorkerError("unsupported", "PDF rendering must run on the main thread.");
}

async function compressImage(data: FileRequest) {
  if (typeof OffscreenCanvas === "undefined" || typeof createImageBitmap !== "function") throw new CompressionWorkerError("unsupported", "This browser does not support local image compression.");
  let bitmap: ImageBitmap | null = null;
  let canvas: OffscreenCanvas | null = null;
  try {
    try {
      bitmap = await createImageBitmap(new Blob([data.fileData], { type: data.mimeType }));
    } catch {
      throw new CompressionWorkerError("decode", "The background processor could not decode the source image.");
    }
    const targetBytes = data.targetSizeKB * 1024;
    const initialScale = Math.min(1, Math.sqrt(MAX_IMAGE_PIXELS / (bitmap.width * bitmap.height)), MAX_RENDER_EDGE / Math.max(bitmap.width, bitmap.height));
    let width = Math.max(1, Math.floor(bitmap.width * initialScale));
    let height = Math.max(1, Math.floor(bitmap.height * initialScale));
    let minimumBlob: Blob | null = null;
    for (let attempt = 0; attempt < MAX_RESIZE_ATTEMPTS; attempt += 1) {
      canvas = drawBitmapOnWhite(bitmap, width, height);
      minimumBlob = await encodeImage(canvas, 0.01);
      if (minimumBlob.size <= targetBytes) break;
      const factor = Math.sqrt(targetBytes / minimumBlob.size) * 0.95;
      const nextWidth = Math.floor(width * factor);
      const nextHeight = Math.floor(height * factor);
      if (nextWidth < MIN_IMAGE_EDGE || nextHeight < MIN_IMAGE_EDGE || (nextWidth === width && nextHeight === height)) break;
      canvas.width = 0; canvas.height = 0; canvas = null;
      width = nextWidth; height = nextHeight;
    }
    if (!canvas || !minimumBlob || minimumBlob.size > targetBytes) throw new CompressionWorkerError("unreachable", `This image cannot be reduced to ${data.targetSizeKB} KB.`);
    let bestBlob = minimumBlob;
    let bestQuality = 0.01;
    let low = 0.01;
    let high = 1;
    for (let iteration = 0; iteration < QUALITY_ITERATIONS; iteration += 1) {
      const quality = (low + high) / 2;
      const candidate = await encodeImage(canvas, quality);
      if (candidate.size <= targetBytes) { bestBlob = candidate; bestQuality = quality; low = quality; } else high = quality;
      if (candidate.size <= targetBytes && candidate.size >= targetBytes * 0.95) break;
    }
    return { bytes: new Uint8Array(await bestBlob.arrayBuffer()), quality: bestQuality, width, height };
  } finally {
    bitmap?.close();
    if (canvas) { canvas.width = 0; canvas.height = 0; }
  }
}

function drawBitmapOnWhite(bitmap: ImageBitmap, width: number, height: number) {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext("2d", { alpha: false });
  if (!context) throw new CompressionWorkerError("processing", "The browser could not allocate the image canvas.");
  context.fillStyle = "#FFFFFF"; context.fillRect(0, 0, width, height);
  context.imageSmoothingEnabled = true; context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, width, height);
  return canvas;
}

async function encodeImage(canvas: OffscreenCanvas, quality: number) {
  return canvas.convertToBlob({ type: "image/jpeg", quality });
}

async function assemblePdf(pageBuffers: ArrayBuffer[], records: { width: number; height: number }[]) {
  const output = await PDFDocument.create();
  try {
    for (let index = 0; index < pageBuffers.length; index += 1) {
      const jpeg = await output.embedJpg(pageBuffers[index]);
      const page = output.addPage([records[index].width, records[index].height]);
      page.drawImage(jpeg, { x: 0, y: 0, width: records[index].width, height: records[index].height });
    }
    return await output.save({ useObjectStreams: true });
  } finally {
    pageBuffers.length = 0;
  }
}

function postProgress(stage: ProgressMessage["stage"], page = 0, totalPages = 0) {
  workerScope.postMessage({ type: "progress", stage, page, totalPages, percent: totalPages ? Math.min(100, Math.round(page / totalPages * 100)) : 0 });
}

class CompressionWorkerError extends Error {
  constructor(readonly kind: "invalid" | "unsupported" | "unreachable" | "processing" | "decode" | "password" | "corrupt", message: string) {
    super(message);
  }
}
