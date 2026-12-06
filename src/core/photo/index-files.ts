/**
 * Индекс фото из папки (FileList / webkitdirectory) или ZIP (BL-105).
 * ZIP: центральный каталог + inflate через pako.
 */
import { inflateRaw } from "pako";

const PHOTO_EXT = new Set([
  "jpg",
  "jpeg",
  "png",
  "gif",
  "webp",
  "bmp",
  "heic",
  "heif",
  "tif",
  "tiff",
]);

export interface PhotoEntry {
  /** Путь внутри папки/архива с `/`. */
  path: string;
  /** Имя файла. */
  fileName: string;
  /** Имя без расширения, lower-case. */
  stem: string;
  /** fileName lower-case. */
  nameKey: string;
  /** Байты снимка (File или Blob из ZIP). */
  blob: Blob;
  /** MIME, если известен. */
  mime: string;
}

export interface PhotoIndex {
  source: "folder" | "zip";
  label: string;
  entries: PhotoEntry[];
}

export function extOf(name: string): string {
  const i = name.lastIndexOf(".");
  return i >= 0 ? name.slice(i + 1).toLowerCase() : "";
}

export function isPhotoFileName(name: string): boolean {
  const base = name.split(/[/\\]/).pop() ?? name;
  if (base.startsWith(".") || base.startsWith("__MACOSX")) return false;
  return PHOTO_EXT.has(extOf(base));
}

export function stemOf(fileName: string): string {
  const base = fileName.split(/[/\\]/).pop() ?? fileName;
  const i = base.lastIndexOf(".");
  return (i >= 0 ? base.slice(0, i) : base).toLowerCase();
}

function mimeFor(name: string): string {
  switch (extOf(name)) {
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "gif":
      return "image/gif";
    case "webp":
      return "image/webp";
    case "bmp":
      return "image/bmp";
    case "heic":
    case "heif":
      return "image/heic";
    case "tif":
    case "tiff":
      return "image/tiff";
    default:
      return "application/octet-stream";
  }
}

function normalizePath(path: string): string {
  return path.replace(/\\/g, "/").replace(/^\.\/+/, "").replace(/^\/+/, "");
}

function toEntry(path: string, blob: Blob, mimeHint?: string): PhotoEntry {
  const normalized = normalizePath(path);
  const fileName = normalized.split("/").pop() || normalized;
  return {
    path: normalized,
    fileName,
    stem: stemOf(fileName),
    nameKey: fileName.toLowerCase(),
    blob,
    mime: mimeHint || blob.type || mimeFor(fileName),
  };
}

/** Индекс из списка файлов (input[webkitdirectory] или multi-file). */
export function indexPhotoFiles(
  files: Iterable<File>,
  label = "папка",
): PhotoIndex {
  const entries: PhotoEntry[] = [];
  for (const file of files) {
    const path = normalizePath((file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name);
    if (!isPhotoFileName(path)) continue;
    entries.push(toEntry(path, file, file.type || undefined));
  }
  entries.sort((a, b) => a.path.localeCompare(b.path, "ru"));
  return { source: "folder", label, entries };
}

function u16(view: DataView, offset: number): number {
  return view.getUint16(offset, true);
}

function u32(view: DataView, offset: number): number {
  return view.getUint32(offset, true);
}

function decodeName(bytes: Uint8Array, flags: number): string {
  // bit 11 — UTF-8
  if (flags & 0x800) return new TextDecoder("utf-8").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    // CP437 / latin1 fallback
    return Array.from(bytes, (b) => String.fromCharCode(b)).join("");
  }
}

interface ZipLocal {
  path: string;
  compression: number;
  compressedSize: number;
  uncompressedSize: number;
  dataOffset: number;
  flags: number;
}

/** Разбор ZIP без внешних unzip-библиотек: EOCD → central → local + pako.inflate. */
export function parseZipEntries(buffer: ArrayBuffer): { path: string; data: Uint8Array }[] {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  if (bytes.length < 22) throw new Error("ZIP слишком короткий");

  // Ищем EOCD с конца (комментарий архива ≤ 64K).
  let eocd = -1;
  const min = Math.max(0, bytes.length - 22 - 0xffff);
  for (let i = bytes.length - 22; i >= min; i -= 1) {
    if (u32(view, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("Не найден конец ZIP (EOCD)");

  const totalEntries = u16(view, eocd + 10);
  const centralOffset = u32(view, eocd + 16);
  const locals: ZipLocal[] = [];
  let offset = centralOffset;

  for (let n = 0; n < totalEntries; n += 1) {
    if (u32(view, offset) !== 0x02014b50) throw new Error("Повреждён central directory ZIP");
    const flags = u16(view, offset + 8);
    const compression = u16(view, offset + 10);
    const compressedSize = u32(view, offset + 20);
    const uncompressedSize = u32(view, offset + 24);
    const nameLen = u16(view, offset + 28);
    const extraLen = u16(view, offset + 30);
    const commentLen = u16(view, offset + 32);
    const localHeaderOffset = u32(view, offset + 42);
    const nameBytes = bytes.subarray(offset + 46, offset + 46 + nameLen);
    const path = decodeName(nameBytes, flags);
    offset += 46 + nameLen + extraLen + commentLen;

    if (path.endsWith("/")) continue; // каталог
    if (!isPhotoFileName(path)) continue;

    if (u32(view, localHeaderOffset) !== 0x04034b50) {
      throw new Error(`Повреждён local header: ${path}`);
    }
    const localFlags = u16(view, localHeaderOffset + 6);
    const localNameLen = u16(view, localHeaderOffset + 26);
    const localExtraLen = u16(view, localHeaderOffset + 28);
    const dataOffset = localHeaderOffset + 30 + localNameLen + localExtraLen;
    locals.push({
      path: normalizePath(path),
      compression,
      compressedSize,
      uncompressedSize,
      dataOffset,
      flags: localFlags,
    });
  }

  const out: { path: string; data: Uint8Array }[] = [];
  for (const entry of locals) {
    const compressed = bytes.subarray(entry.dataOffset, entry.dataOffset + entry.compressedSize);
    let data: Uint8Array;
    if (entry.compression === 0) {
      data = compressed.slice();
    } else if (entry.compression === 8) {
      data = inflateRaw(compressed);
    } else {
      throw new Error(`ZIP: метод сжатия ${entry.compression} не поддерживается (${entry.path})`);
    }
    out.push({ path: entry.path, data });
  }
  return out;
}

/** Индекс фото из ZIP (ArrayBuffer / Uint8Array). */
export async function indexPhotoZip(
  input: ArrayBuffer | Uint8Array | Blob,
  label = "archive.zip",
): Promise<PhotoIndex> {
  const buffer =
    input instanceof ArrayBuffer
      ? input
      : input instanceof Uint8Array
        ? input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength)
        : await input.arrayBuffer();
  const parsed = parseZipEntries(buffer as ArrayBuffer);
  const entries = parsed.map(({ path, data }) => {
    const mime = mimeFor(path);
    const copy = data.slice();
    return toEntry(path, new Blob([copy], { type: mime }), mime);
  });
  entries.sort((a, b) => a.path.localeCompare(b.path, "ru"));
  return { source: "zip", label, entries };
}

/** Поиск в индексе: точное имя файла или stem. */
export function findPhoto(
  index: PhotoIndex,
  query: string,
): PhotoEntry | undefined {
  const q = query.trim().toLowerCase();
  if (!q) return undefined;
  const byName = index.entries.find((e) => e.nameKey === q || e.path.toLowerCase() === q);
  if (byName) return byName;
  const stem = stemOf(q);
  return index.entries.find((e) => e.stem === stem);
}
