import { describe, expect, it } from "vitest";
import { newDoc } from "@/core/model/doc";
import { packLibraryZip, unpackLibraryZip } from "@/core/files/library-zip";
import type { Library } from "@/data/idb/store";

describe("library zip", () => {
  it("pack → unpack сохраняет docs и assets", async () => {
    const doc = newDoc("Бэкап");
    doc.assets = { a1: { kind: "photo", width: 4, height: 2 } };
    const lib: Library = {
      docs: [doc],
      assets: [
        {
          id: "a1",
          blob: new Blob([new Uint8Array([1, 2, 3, 4])], { type: "image/png" }),
          width: 4,
          height: 2,
          createdAt: 42,
        },
      ],
    };
    const zip = await packLibraryZip(lib);
    const copy = zip.slice();
    const back = await unpackLibraryZip(copy.buffer);
    expect(back.docs).toHaveLength(1);
    expect(back.docs[0]?.meta.title).toBe("Бэкап");
    expect(back.assets).toHaveLength(1);
    expect(back.assets[0]?.id).toBe("a1");
    expect(back.assets[0]?.width).toBe(4);
    expect([...new Uint8Array(await back.assets[0]!.blob.arrayBuffer())]).toEqual([1, 2, 3, 4]);
  });
});
