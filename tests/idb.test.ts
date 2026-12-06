import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  closeDb,
  collectAssetIds,
  deleteDoc,
  exportLibrary,
  gcAssets,
  getAsset,
  importLibrary,
  listDocs,
  listSnapshots,
  loadDoc,
  loadSnapshot,
  maybeAutoSnapshot,
  putAsset,
  saveDoc,
  saveSnapshot,
} from "@/data/idb/store";
import { newDoc } from "@/core/model/doc";

function blob(text: string): Blob {
  return new Blob([text], { type: "image/png" });
}

async function reset(): Promise<void> {
  await closeDb();
  await new Promise<void>((resolve, reject) => {
    const r = indexedDB.deleteDatabase("powermapper");
    r.onsuccess = () => resolve();
    r.onerror = () => reject(r.error);
    r.onblocked = () => resolve();
  });
}

describe("IndexedDB store", () => {
  beforeEach(async () => {
    await reset();
  });

  it("сохраняет, читает и перечисляет документы", async () => {
    const doc = newDoc("Карта 1");
    await saveDoc(doc);
    const loaded = await loadDoc(doc.meta.id);
    expect(loaded?.title).toBe("Карта 1");
    const list = await listDocs();
    expect(list.map((d) => d.title)).toEqual(["Карта 1"]);
  });

  it("удаляет документ вместе с осиротевшими фото", async () => {
    const doc = newDoc("С фото");
    doc.people.push({ id: "a", name: "Анна", photo: { assetId: "asset-1", mode: "photo" } });
    const other = newDoc("Другая");
    other.people.push({ id: "b", name: "Борис", photo: { assetId: "asset-2", mode: "photo" } });
    await putAsset({ id: "asset-1", blob: blob("1"), width: 10, height: 10, createdAt: 1 });
    await putAsset({ id: "asset-2", blob: blob("2"), width: 10, height: 10, createdAt: 2 });
    await saveDoc(doc);
    await saveDoc(other);

    await deleteDoc(doc.meta.id);
    expect(await loadDoc(doc.meta.id)).toBeUndefined();
    expect(await getAsset("asset-1")).toBeUndefined();
    expect(await getAsset("asset-2")).toBeDefined();
  });

  it("gcAssets считает только используемые", async () => {
    await putAsset({ id: "a", blob: blob("a"), width: 1, height: 1, createdAt: 1 });
    await putAsset({ id: "b", blob: blob("b"), width: 1, height: 1, createdAt: 1 });
    const removed = await gcAssets(new Set(["a"]));
    expect(removed).toBe(1);
    expect(await getAsset("b")).toBeUndefined();
  });

  it("экспортирует и импортирует библиотеку", async () => {
    const doc = newDoc("Библиотека");
    doc.assets = { x: { kind: "photo", width: 2, height: 2 } };
    await saveDoc(doc);
    await putAsset({ id: "x", blob: blob("x"), width: 2, height: 2, createdAt: 3 });
    const lib = await exportLibrary();
    expect(lib.docs).toHaveLength(1);
    expect(lib.assets).toHaveLength(1);

    await reset();
    await importLibrary(lib);
    expect((await loadDoc(doc.meta.id))?.title).toBe("Библиотека");
    expect(collectAssetIds(lib.docs).has("x")).toBe(true);
  });

  it("хранит и читает снапшоты версий", async () => {
    const doc = newDoc("Версии");
    await saveDoc(doc);
    const snap = await saveSnapshot(doc, "ручной");
    const listed = await listSnapshots(doc.meta.id);
    expect(listed).toHaveLength(1);
    expect(listed[0]?.label).toBe("ручной");
    const loaded = await loadSnapshot(snap.id);
    expect(loaded?.doc.meta.title).toBe("Версии");

    const skipped = await maybeAutoSnapshot(doc, { minIntervalMs: 60_000 });
    expect(skipped).toBeNull();
    const forced = await maybeAutoSnapshot(doc, { minIntervalMs: 0 });
    expect(forced).not.toBeNull();
    expect((await listSnapshots(doc.meta.id)).length).toBeGreaterThanOrEqual(2);
  });
});
