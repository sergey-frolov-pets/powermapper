import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { effectScope, nextTick } from "vue";
import { useDocumentSession } from "@/composables/useDocumentSession";
import { closeDb } from "@/data/idb/store";
import { newDoc } from "@/core/model/doc";

async function resetDb(): Promise<void> {
  await closeDb();
  await new Promise<void>((resolve, reject) => {
    const r = indexedDB.deleteDatabase("powermapper");
    r.onsuccess = () => resolve();
    r.onerror = () => reject(r.error);
    r.onblocked = () => resolve();
  });
}

describe("useDocumentSession", () => {
  beforeEach(async () => {
    await resetDb();
  });

  it("пишет историю и откатывает", () => {
    const scope = effectScope();
    const session = scope.run(() => useDocumentSession({ autosaveMs: 10_000 }))!;
    const a = newDoc("А");
    session.replaceDoc(a);
    expect(session.canUndo.value).toBe(false);

    const b = { ...a, meta: { ...a.meta, title: "Б" } };
    session.applyDoc(b, "переименование");
    expect(session.doc.value?.meta.title).toBe("Б");
    expect(session.canUndo.value).toBe(true);
    expect(session.undoLabel.value).toBe("переименование");

    expect(session.undo()).toBe(true);
    expect(session.doc.value?.meta.title).toBe("А");
    expect(session.canRedo.value).toBe(true);

    expect(session.redo()).toBe(true);
    expect(session.doc.value?.meta.title).toBe("Б");
    scope.stop();
  });

  it("автосохраняет и открывает из списка", async () => {
    const scope = effectScope();
    const session = scope.run(() => useDocumentSession({ autosaveMs: 20 }))!;
    const doc = newDoc("Сохранить");
    session.replaceDoc(doc);
    await new Promise((r) => setTimeout(r, 60));
    await nextTick();
    expect(session.saveState.value).toBe("saved");
    expect(session.docs.value.some((d) => d.id === doc.meta.id)).toBe(true);

    session.replaceDoc(null);
    const ok = await session.openDoc(doc.meta.id);
    expect(ok).toBe(true);
    expect(session.doc.value?.meta.title).toBe("Сохранить");
    scope.stop();
  });
});
