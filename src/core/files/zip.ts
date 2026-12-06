/**
 * Минимальный ZIP store (без сжатия) + разбор EOCD/central/local.
 * Inflate — через pako, как в индексе фото.
 */
import { inflateRaw } from "pako";

export interface ZipEntry {
  path: string;
  data: Uint8Array;
}

function u16(view: DataView, offset: number): number {
  return view.getUint16(offset, true);
}

function u32(view: DataView, offset: number): number {
  return view.getUint32(offset, true);
}

function decodeName(bytes: Uint8Array, flags: number): string {
  const utf8 = (flags & 0x800) !== 0;
  if (utf8 || typeof TextDecoder !== "undefined") {
    return new TextDecoder(utf8 ? "utf-8" : "utf-8").decode(bytes);
  }
  let s = "";
  for (let i = 0; i < bytes.length; i += 1) s += String.fromCharCode(bytes[i]!);
  return s;
}

/** Собирает ZIP со store-записями (compression = 0). */
export function buildZip(entries: ZipEntry[]): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;
  const encoder = new TextEncoder();

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.path.replace(/\\/g, "/"));
    const data = entry.data;
    const local = new Uint8Array(30 + nameBytes.length + data.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(8, 0, true); // store
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(data, 30 + nameBytes.length);
    localParts.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const total = localParts.reduce((s, p) => s + p.length, 0) + centralSize + eocd.length;
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of localParts) {
    out.set(p, o);
    o += p.length;
  }
  for (const p of centralParts) {
    out.set(p, o);
    o += p.length;
  }
  out.set(eocd, o);
  return out;
}

/** Разбор всех файлов ZIP (store или deflate). */
export function parseZip(buffer: ArrayBuffer): ZipEntry[] {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  if (bytes.length < 22) throw new Error("ZIP слишком короткий");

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
  const locals: {
    path: string;
    compression: number;
    compressedSize: number;
    dataOffset: number;
  }[] = [];
  let offset = centralOffset;

  for (let n = 0; n < totalEntries; n += 1) {
    if (u32(view, offset) !== 0x02014b50) throw new Error("Повреждён central directory ZIP");
    const flags = u16(view, offset + 8);
    const compression = u16(view, offset + 10);
    const compressedSize = u32(view, offset + 20);
    const nameLen = u16(view, offset + 28);
    const extraLen = u16(view, offset + 30);
    const commentLen = u16(view, offset + 32);
    const localHeaderOffset = u32(view, offset + 42);
    const nameBytes = bytes.subarray(offset + 46, offset + 46 + nameLen);
    const path = decodeName(nameBytes, flags).replace(/\\/g, "/");
    offset += 46 + nameLen + extraLen + commentLen;

    if (path.endsWith("/")) continue;
    if (u32(view, localHeaderOffset) !== 0x04034b50) {
      throw new Error(`Повреждён local header: ${path}`);
    }
    const localNameLen = u16(view, localHeaderOffset + 26);
    const localExtraLen = u16(view, localHeaderOffset + 28);
    const dataOffset = localHeaderOffset + 30 + localNameLen + localExtraLen;
    locals.push({ path, compression, compressedSize, dataOffset });
  }

  const out: ZipEntry[] = [];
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
