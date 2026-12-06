import { describe, expect, it } from "vitest";
import { deflateRaw } from "pako";
import { buildZip, parseZip } from "@/core/files/zip";

describe("buildZip / parseZip", () => {
  it("круг: store → разбор", () => {
    const data = new TextEncoder().encode('{"ok":true}');
    const zip = buildZip([{ path: "library.json", data }]);
    const buf = zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.byteLength) as ArrayBuffer;
    const entries = parseZip(buf);
    expect(entries).toHaveLength(1);
    expect(entries[0]?.path).toBe("library.json");
    expect(new TextDecoder().decode(entries[0]!.data)).toBe('{"ok":true}');
  });

  it("читает deflate-запись", () => {
    const raw = new TextEncoder().encode("hello-zip");
    const compressed = deflateRaw(raw);
    const nameBytes = new TextEncoder().encode("a.txt");
    const local = new Uint8Array(30 + nameBytes.length + compressed.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(8, 8, true);
    lv.setUint32(18, compressed.length, true);
    lv.setUint32(22, raw.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    local.set(compressed, 30 + nameBytes.length);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(10, 8, true);
    cv.setUint32(20, compressed.length, true);
    cv.setUint32(24, raw.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, 0, true);
    central.set(nameBytes, 46);

    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, 1, true);
    ev.setUint16(10, 1, true);
    ev.setUint32(12, central.length, true);
    ev.setUint32(16, local.length, true);

    const buf = new Uint8Array(local.length + central.length + eocd.length);
    buf.set(local, 0);
    buf.set(central, local.length);
    buf.set(eocd, local.length + central.length);

    const entries = parseZip(buf.buffer);
    expect(entries).toHaveLength(1);
    expect(new TextDecoder().decode(entries[0]!.data)).toBe("hello-zip");
  });
});
