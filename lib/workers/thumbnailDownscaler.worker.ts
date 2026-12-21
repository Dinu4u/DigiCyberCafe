/// <reference lib="webworker" />

type ThumbnailRequest = { id: string; file: File };
type ThumbnailResponse =
  | { id: string; ok: true; blob: Blob; filename: string; width: number; height: number }
  | { id: string; ok: false; error: string };

const workerScope: DedicatedWorkerGlobalScope = self as DedicatedWorkerGlobalScope;

workerScope.addEventListener("message", async (event: MessageEvent<ThumbnailRequest>) => {
  const { id, file } = event.data;
  let bitmap: ImageBitmap | undefined;
  try {
    bitmap = await createImageBitmap(file);
    const canvas = new OffscreenCanvas(1200, 800);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Could not initialize thumbnail canvas.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    const scale = Math.min(canvas.width / bitmap.width, canvas.height / bitmap.height);
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    context.drawImage(bitmap, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    let quality = 0.76;
    let blob = await canvas.convertToBlob({ type: "image/webp", quality });
    while (blob.size > 100 * 1024 && quality > 0.4) {
      quality = Math.max(0.4, quality - 0.08);
      blob = await canvas.convertToBlob({ type: "image/webp", quality });
    }
    if (blob.size > 100 * 1024) throw new Error("Compressed image exceeds the 100 KB upload limit.");
    workerScope.postMessage({ id, ok: true, blob, filename: file.name, width: canvas.width, height: canvas.height } satisfies ThumbnailResponse);
  } catch (error) {
    workerScope.postMessage({ id, ok: false, error: error instanceof Error ? error.message : "Could not process this image." } satisfies ThumbnailResponse);
  } finally {
    bitmap?.close();
  }
});

export {};
