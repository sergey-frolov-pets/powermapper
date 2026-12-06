/**
 * Загрузка фото карточки: файл с диска → квадратный мини-снимок.
 *
 * Большой снимок в документ не кладём: 160 px хватает и на карточку, и на
 * экспорт, а JSON карты остаётся лёгким. Ориентация EXIF учитывается
 * (`createImageBitmap` с `from-image`), иначе телефонные фото ложатся набок.
 */

export const PHOTO_MAX_PX = 160;
/** Предел входного файла: больше — это уже не аватар, а панорама на 40 МБ. */
export const PHOTO_MAX_BYTES = 8 * 1024 * 1024;

export interface ProcessedPhoto {
  /** Квадратный снимок 160×160 (JPEG) — хранится в IndexedDB. */
  blob: Blob;
  /** Тот же снимок строкой: SVG и .mmd не умеют читать IndexedDB. */
  dataUrl: string;
  width: number;
  height: number;
}

async function loadBitmap(source: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(source, { imageOrientation: "from-image" });
    } catch {
      // Safari старых версий не знает опцию — падаем на обычный <img>.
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

/** File или Blob из ZIP/папки (BL-105/106). */
export async function processPhoto(
  file: Blob,
  max = PHOTO_MAX_PX,
  mimeHint?: string,
): Promise<ProcessedPhoto> {
  const type = file.type || mimeHint || "";
  if (type && !type.startsWith("image/") && type !== "application/octet-stream") {
    throw new Error("Это не изображение");
  }
  if (file.size > PHOTO_MAX_BYTES) throw new Error("Файл больше 8 МБ — выберите снимок поменьше");

  const bitmap = await loadBitmap(file);
  const { width, height } = sizeOf(bitmap);
  if (!width || !height) throw new Error("Не удалось прочитать изображение");

  // Квадрат по центру: карточка всё равно обрезает снимок по `slice`.
  const side = Math.min(width, height);
  const sx = (width - side) / 2;
  const sy = (height - side) / 2;
  const out = Math.max(24, Math.min(max, side));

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
