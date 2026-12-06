import { describe, expect, it } from "vitest";
import { deflateRaw } from "pako";
import {
  findPhoto,
  indexPhotoFiles,
  indexPhotoZip,
  isPhotoFileName,
  parseZipEntries,
  stemOf,
} from "./index-files";

/** Минимальный ZIP (stored или deflate) для тестов. */
function buildZip(
  files: { path: string; data: Uint8Array; store?: boolean }[],
): ArrayBuffer {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const nameBytes = new TextEncoder().encode(file.path);
    const useStore = file.store !== false && file.data.length < 32
      ? true
      : Boolean(file.store);
    const compressed = useStore ? file.data : deflateRaw(file.data);
    const compression = useStore ? 0 : 8;

    const local = new Uint8Array(30 + nameBytes.length + compressed.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(8, compression, true);
    lv.setUint32(18, compressed.length, true);
    lv.setUint32(22, file.data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(compressed, 30 + nameBytes.length);
    localParts.push(local);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(10, compression, true);
    cv.setUint32(20, compressed.length, true);
    cv.setUint32(24, file.data.length, true);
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
  ev.setUint16(8, files.length, true);
  ev.setUint16(10, files.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const total =
    localParts.reduce((s, p) => s + p.length, 0) + centralSize + eocd.length;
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
  return out.buffer;
}

describe("isPhotoFileName / stemOf", () => {
  it("фильтрует расширения", () => {
    expect(isPhotoFileName("a.jpg")).toBe(true);
    expect(isPhotoFileName("a.HEIC")).toBe(true);
    expect(isPhotoFileName("a.txt")).toBe(false);
    expect(isPhotoFileName("__MACOSX/._x.jpg")).toBe(false);
    expect(stemOf("Ivanov.JPG")).toBe("ivanov");
  });
});

describe("indexPhotoFiles", () => {
  it("берёт только картинки и webkitRelativePath", () => {
    const img = new File([new Uint8Array([1, 2, 3])], "p1.png", { type: "image/png" });
    Object.defineProperty(img, "webkitRelativePath", { value: "photos/p1.png" });
    const skip = new File(["x"], "readme.txt", { type: "text/plain" });
    const index = indexPhotoFiles([img, skip], "photos");
    expect(index.source).toBe("folder");
    expect(index.entries).toHaveLength(1);
    expect(index.entries[0]?.path).toBe("photos/p1.png");
    expect(index.entries[0]?.stem).toBe("p1");
  });
});

describe("parseZipEntries / indexPhotoZip", () => {
  it("читает stored и deflate записи", async () => {
    const a = new TextEncoder().encode("fake-jpeg-a");
    const b = new TextEncoder().encode("fake-png-bbbbbbbbbbbb");
    const buf = buildZip([
      { path: "ivanov.jpg", data: a, store: true },
      { path: "team/petrova.png", data: b, store: false },
      { path: "skip.txt", data: new TextEncoder().encode("nope"), store: true },
    ]);
    const parsed = parseZipEntries(buf);
    expect(parsed.map((p) => p.path).sort()).toEqual(["ivanov.jpg", "team/petrova.png"]);
    expect(new TextDecoder().decode(parsed[0]?.data)).toMatch(/fake/);

    const index = await indexPhotoZip(buf, "shots.zip");
    expect(index.entries).toHaveLength(2);
    expect(findPhoto(index, "ivanov.jpg")?.stem).toBe("ivanov");
    expect(findPhoto(index, "petrova")?.path).toBe("team/petrova.png");
  });
});
