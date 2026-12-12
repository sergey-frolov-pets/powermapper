import type { PowerMapDoc } from "@/core/model/doc";
import {
  openBinaryFile,
  packLibraryZip,
  saveBlobFile,
  unpackLibraryZip,
} from "@/core/files";
import { exportLibrary, importLibrary } from "@/data/idb/store";

/** ZIP-бэкап библиотеки (BL-114). История шагов — undo/redo, не снапшоты. */
export function useLibraryBackup(deps: {
  replaceDoc: (doc: PowerMapDoc) => void;
  clearSelection: () => void;
  refreshDocs: () => Promise<void>;
  say: (msg: string) => void;
}) {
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
    } catch (err) {
      deps.say(err instanceof Error ? err.message : "Не удалось открыть бэкап");
    }
  }

  return {
    backupLibraryZip,
    restoreLibraryZip,
  };
}
