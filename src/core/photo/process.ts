/**
 * Загрузка фото карточки: файл → квадратный JPEG (BL-107).
 *
 * EXIF-ориентация через createImageBitmap(`from-image`).
 * Тяжёлая работа — в Web Worker (OffscreenCanvas), иначе main thread.
 * HEIC/HEIF: явная ошибка (декодер браузера обычно отсутствует).
 */
import { squareCrop } from "./geometry";

export const PHOTO_MAX_PX = 256;
/** Лимит входа (план M3): больше — не аватар. */
export const PHOTO_MAX_BYTES = 20 * 1024 * 1024;

export interface ProcessedPhoto {
  /** Квадратный снимок (JPEG) — IndexedDB. */
  blob: Blob;
  /** Тот же снимок строкой для SVG / .mmd. */
  dataUrl: string;
  width: number;
  height: number;
}

export function isHeicMime(mime: string, nameHint = ""): boolean {
  const m = mime.toLowerCase();
  if (m.includes("heic") || m.includes("heif")) return true;
  const base = nameHint.split(/[/\\]/).pop() ?? nameHint;
  const ext = base.includes(".") ? base.slice(base.lastIndexOf(".") + 1).toLowerCase() : "";
  return ext === "heic" || ext === "heif";
}

function assertImageInput(file: Blob, mimeHint?: string, nameHint?: string): string {
  const type = file.type || mimeHint || "";
  if (isHeicMime(type, nameHint)) {
    throw new Error("HEIC/HEIF пока не поддерживается — сохраните снимок как JPEG или PNG");
  }
  if (type && !type.startsWith("image/") && type !== "application/octet-stream") {
    throw new Error("Это не изображение");
  }
  if (file.size > PHOTO_MAX_BYTES) {
    throw new Error("Файл больше 20 МБ — выберите снимок поменьше");
  }
  return type || "application/octet-stream";
}

async function loadBitmap(source: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(source, { imageOrientation: "from-image" });
    } catch {
      // Safari без опции / битый файл — пробуем без ориентации, затем <img>.
      try {
        return await createImageBitmap(source);
      } catch {
        /* fall through */
      }
    }
  }
  const url = URL.createObjectURL(source);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function sizeOf(source: ImageBitmap | HTMLImageElement): { width: number; height: number } {
  return "naturalWidth" in source
    ? { width: source.naturalWidth, height: source.naturalHeight }
    : { width: source.width, height: source.height };
}

async function processOnMain(file: Blob, max: number): Promise<ProcessedPhoto> {
  const bitmap = await loadBitmap(file);
  const { width, height } = sizeOf(bitmap);
  if (!width || !height) throw new Error("Не удалось прочитать изображение");

  const { sx, sy, side, out } = squareCrop(width, height, max);
  const canvas = document.createElement("canvas");
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Браузер не дал холст для фото");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, out, out);
  if ("close" in bitmap && typeof bitmap.close === "function") bitmap.close();

  const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) => (result ? resolve(result) : reject(new Error("Не удалось сжать фото"))),
      "image/jpeg",
      0.85,
    );
  });
  return { blob, dataUrl, width: out, height: out };
}

let worker: Worker | null | undefined;
let workerSeq = 0;
const workerWaiters = new Map<
  number,
  { resolve: (v: ProcessedPhoto) => void; reject: (e: Error) => void }
>();

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") {
    worker = null;
    return null;
  }
  try {
    worker = new Worker(new URL("./process.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent) => {
      const data = event.data as {
        id: number;
        ok: boolean;
        buffer?: ArrayBuffer;
        dataUrl?: string;
        width?: number;
        height?: number;
        error?: string;
      };
      const waiter = workerWaiters.get(data.id);
      if (!waiter) return;
      workerWaiters.delete(data.id);
      if (!data.ok || !data.buffer || !data.dataUrl || data.width == null || data.height == null) {
        waiter.reject(new Error(data.error || "Worker не обработал фото"));
        return;
      }
      waiter.resolve({
        blob: new Blob([data.buffer], { type: "image/jpeg" }),
        dataUrl: data.dataUrl,
        width: data.width,
        height: data.height,
      });
    };
    worker.onerror = () => {
      worker = null;
    };
  } catch {
    worker = null;
  }
  return worker;
}

function processViaWorker(file: Blob, max: number, mime: string): Promise<ProcessedPhoto> {
  const w = getWorker();
  if (!w) return Promise.reject(new Error("Worker недоступен"));
  const id = (workerSeq += 1);
  return new Promise<ProcessedPhoto>((resolve, reject) => {
    workerWaiters.set(id, { resolve, reject });
    void file.arrayBuffer().then(
      (buffer) => {
        try {
          w.postMessage({ id, buffer, mime, maxPx: max }, [buffer]);
        } catch (err) {
          workerWaiters.delete(id);
          reject(err instanceof Error ? err : new Error("postMessage failed"));
        }
      },
      (err: unknown) => {
        workerWaiters.delete(id);
        reject(err instanceof Error ? err : new Error("arrayBuffer failed"));
      },
    );
  });
}

/** File или Blob из ZIP/папки (BL-105/106). */
export async function processPhoto(
  file: Blob,
  max = PHOTO_MAX_PX,
  mimeHint?: string,
  nameHint?: string,
): Promise<ProcessedPhoto> {
  const mime = assertImageInput(file, mimeHint, nameHint);
  try {
    return await processViaWorker(file, max, mime);
  } catch {
    return processOnMain(file, max);
  }
}
