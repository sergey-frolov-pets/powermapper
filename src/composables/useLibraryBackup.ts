import { ref, watch, type Ref } from "vue";
import type { PowerMapDoc } from "@/core/model/doc";
import {
  openBinaryFile,
  packLibraryZip,
  safeFileBase,
  saveBlobFile,
  unpackLibraryZip,
} from "@/core/files";
import {
  exportLibrary,
  importLibrary,
  listSnapshots,
  loadSnapshot,
  saveSnapshot,
  type SnapshotRecord,
} from "@/data/idb/store";

export type SnapshotListItem = Omit<SnapshotRecord, "doc">;

/** ZIP-бэкап библиотеки и снапшоты версий карты (BL-114). */
export function useLibraryBackup(deps: {
  doc: Ref<PowerMapDoc | null>;
  replaceDoc: (doc: PowerMapDoc) => void;
  clearSelection: () => void;
  refreshDocs: () => Promise<void>;
  say: (msg: string) => void;
}) {
  const snapshots = ref<SnapshotListItem[]>([]);

  async function refreshSnapshots(): Promise<void> {
    const id = deps.doc.value?.meta.id;
    if (!id) {
      snapshots.value = [];
      return;
    }
    try {
      snapshots.value = await listSnapshots(id);
    } catch {
      snapshots.value = [];
    }
  }

  watch(
    () => deps.doc.value?.meta.id,
    () => {
      void refreshSnapshots();
    },
    { immediate: true },
  );

  async function backupLibraryZip(): Promise<void> {
    try {
      deps.say("Собираю бэкап…");
      const lib = await exportLibrary();
      if (lib.docs.length === 0) {
        deps.say("Библиотека пуста");
        return;
      }
      const bytes = await packLibraryZip(lib);
      const stamp = new Date().toISOString().slice(0, 10);
      const name = `powermap-library-${stamp}.zip`;
      const copy = bytes.slice();
      const blob = new Blob([copy], { type: "application/zip" });
      const mode = await saveBlobFile(blob, {
        suggestedName: name,
        mimeType: "application/zip",
        extensions: ["zip"],
        description: "Бэкап библиотеки PowerMap",
      });
      deps.say(
        mode === "picker"
          ? `Бэкап: ${lib.docs.length} карт`
          : `Скачано: ${name} (${lib.docs.length} карт)`,
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return;
      deps.say(err instanceof Error ? err.message : "Не удалось сделать бэкап");
    }
  }

  async function restoreLibraryZip(): Promise<void> {
    try {
      const file = await openBinaryFile({
        extensions: ["zip"],
        description: "Бэкап библиотеки PowerMap",
        mimeTypes: ["application/zip", "application/x-zip-compressed"],
      });
      if (!file) return;
      const lib = await unpackLibraryZip(await file.arrayBuffer());
      await importLibrary(lib);
      await deps.refreshDocs();
      if (lib.docs[0]) {
        deps.replaceDoc(lib.docs[0]);
        deps.clearSelection();
      }
      deps.say(`Восстановлено: ${lib.docs.length} карт из ${file.name}`);
      await refreshSnapshots();
    } catch (err) {
      deps.say(err instanceof Error ? err.message : "Не удалось открыть бэкап");
    }
  }

  async function createSnapshot(label = "ручной"): Promise<void> {
    const doc = deps.doc.value;
    if (!doc) {
      deps.say("Сначала откройте карту");
      return;
    }
    try {
      await saveSnapshot(doc, label);
      await refreshSnapshots();
      deps.say(`Снапшот: ${safeFileBase(doc.meta.title, "карта")}`);
    } catch (err) {
      deps.say(err instanceof Error ? err.message : "Не удалось сохранить снапшот");
    }
  }

  async function restoreSnapshot(id: string): Promise<void> {
    try {
      const record = await loadSnapshot(id);
      if (!record) {
        deps.say("Снапшот не найден");
        return;
      }
      deps.replaceDoc(record.doc);
      deps.clearSelection();
      deps.say(`Восстановлен снапшот «${record.label}»`);
      await refreshSnapshots();
    } catch (err) {
      deps.say(err instanceof Error ? err.message : "Не удалось открыть снапшот");
    }
  }

  return {
    snapshots,
    refreshSnapshots,
    backupLibraryZip,
    restoreLibraryZip,
    createSnapshot,
    restoreSnapshot,
  };
}
