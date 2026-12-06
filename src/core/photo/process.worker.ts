/**
 * Web Worker: decode + EXIF-ориентация + квадрат + JPEG (BL-107).
 * OffscreenCanvas; падает на main thread, если worker недоступен.
 */
import { squareCrop } from "./geometry";

export interface WorkerRequest {
  id: number;
  buffer: ArrayBuffer;
  mime: string;
  maxPx: number;
}

export type WorkerResponse =
  | { id: number; ok: true; buffer: ArrayBuffer; dataUrl: string; width: number; height: number }
  | { id: number; ok: false; error: string };

async function blobToDataUrl(blob: Blob): Promise<string> {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${blob.type || "image/jpeg"};base64,${btoa(binary)}`;
}

async function processInWorker(req: WorkerRequest): Promise<WorkerResponse> {
  try {
    if (typeof OffscreenCanvas === "undefined" || typeof createImageBitmap !== "function") {
      return { id: req.id, ok: false, error: "OffscreenCanvas недоступен" };
    }
    const blob = new Blob([req.buffer], { type: req.mime || "application/octet-stream" });
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
    } catch {
      bitmap = await createImageBitmap(blob);
    }
    const { sx, sy, side, out } = squareCrop(bitmap.width, bitmap.height, req.maxPx);
    const canvas = new OffscreenCanvas(out, out);
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return { id: req.id, ok: false, error: "Нет 2d-контекста в worker" };
    }
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, out, out);
    bitmap.close();
    const outBlob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.85 });
    const dataUrl = await blobToDataUrl(outBlob);
    const buffer = await outBlob.arrayBuffer();
    return { id: req.id, ok: true, buffer, dataUrl, width: out, height: out };
  } catch (err) {
    return {
      id: req.id,
      ok: false,
      error: err instanceof Error ? err.message : "Ошибка обработки фото в worker",
    };
  }
}

const ctx: Worker = self as unknown as Worker;

ctx.onmessage = (event: MessageEvent<WorkerRequest>) => {
  void processInWorker(event.data).then((response) => {
    if (response.ok) {
      ctx.postMessage(response, [response.buffer]);
    } else {
      ctx.postMessage(response);
    }
  });
};
