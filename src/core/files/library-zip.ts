/**
 * Бэкап библиотеки карт в ZIP (BL-114).
 * Формат: library.json + assets/<id>.
 */
import type { PowerMapDoc } from "@/core/model/doc";
import type { AssetRecord, Library } from "@/data/idb/store";
import { buildZip, parseZip } from "@/core/files/zip";

export const LIBRARY_ZIP_FORMAT = "powermap-library" as const;
export const LIBRARY_ZIP_VERSION = 1 as const;

interface LibraryManifestAsset {
  id: string;
  width: number;
  height: number;
  createdAt: number;
  mime: string;
  path: string;
}

interface LibraryManifest {
  format: typeof LIBRARY_ZIP_FORMAT;
  version: typeof LIBRARY_ZIP_VERSION;
  exportedAt: number;
  docs: PowerMapDoc[];
  assets: LibraryManifestAsset[];
}

function utf8(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function fromUtf8(data: Uint8Array): string {
  return new TextDecoder("utf-8").decode(data);
}

async function blobToBytes(blob: Blob): Promise<Uint8Array> {
  const buf = await blob.arrayBuffer();
  return new Uint8Array(buf);
}

/** Собирает ZIP с картами и фото-ассетами. */
export async function packLibraryZip(lib: Library): Promise<Uint8Array> {
  const assetsMeta: LibraryManifestAsset[] = [];
  const entries: { path: string; data: Uint8Array }[] = [];

  for (const asset of lib.assets) {
    const path = `assets/${asset.id}`;
    const data = await blobToBytes(asset.blob);
    const mime = asset.blob.type || "application/octet-stream";
    assetsMeta.push({
      id: asset.id,
      width: asset.width,
      height: asset.height,
      createdAt: asset.createdAt,
      mime,
      path,
    });
    entries.push({ path, data });
  }

  const manifest: LibraryManifest = {
    format: LIBRARY_ZIP_FORMAT,
    version: LIBRARY_ZIP_VERSION,
    exportedAt: Date.now(),
    docs: lib.docs,
    assets: assetsMeta,
  };
  entries.unshift({ path: "library.json", data: utf8(JSON.stringify(manifest)) });
  return buildZip(entries);
}

/** Разбор ZIP → Library (для importLibrary). */
export async function unpackLibraryZip(buffer: ArrayBuffer): Promise<Library> {
  const entries = parseZip(buffer);
  const byPath = new Map(entries.map((e) => [e.path, e.data]));
  const raw = byPath.get("library.json");
  if (!raw) throw new Error("В архиве нет library.json");

  let parsed: unknown;
  try {
    parsed = JSON.parse(fromUtf8(raw));
  } catch {
    throw new Error("library.json повреждён");
  }
  if (!parsed || typeof parsed !== "object") throw new Error("Неверный формат бэкапа");
  const manifest = parsed as Partial<LibraryManifest>;
  if (manifest.format !== LIBRARY_ZIP_FORMAT) {
    throw new Error("Это не бэкап PowerMap Studio");
  }
  if (manifest.version !== LIBRARY_ZIP_VERSION) {
    throw new Error(`Неподдерживаемая версия бэкапа: ${String(manifest.version)}`);
  }
  if (!Array.isArray(manifest.docs) || !Array.isArray(manifest.assets)) {
    throw new Error("library.json без docs/assets");
  }

  const assets: AssetRecord[] = [];
  for (const meta of manifest.assets) {
    if (!meta || typeof meta !== "object" || typeof meta.id !== "string") continue;
    const path = typeof meta.path === "string" ? meta.path : `assets/${meta.id}`;
    const data = byPath.get(path);
    if (!data) throw new Error(`Нет файла ассета: ${path}`);
    const copy = data.slice();
    assets.push({
      id: meta.id,
      blob: new Blob([copy], { type: meta.mime || "application/octet-stream" }),
      width: Number(meta.width) || 0,
      height: Number(meta.height) || 0,
      createdAt: Number(meta.createdAt) || 0,
    });
  }

  return { docs: manifest.docs as PowerMapDoc[], assets };
}
