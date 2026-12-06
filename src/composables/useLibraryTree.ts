/**
 * Библиотека карт: папки, перенос, массовое удаление/перенос (BL-185 / BL-206).
 */
import { computed, ref, type Ref } from "vue";
import {
  buildFolderTree,
  rootDocs,
  type LibraryFolder,
  type LibraryTreeNode,
} from "@/core/library/folders";
import { isTitleTaken, normalizeTitle, uniqueTitle } from "@/core/library/titles";
import type { PowerMapDoc } from "@/core/model/doc";
import {
  createFolder,
  deleteDoc,
  deleteFolder as idbDeleteFolder,
  listDocs,
  listFolders,
  moveDoc,
  moveFolder,
  renameFolder,
  saveDoc,
  type DocListItem,
} from "@/data/idb/store";

export interface LibraryTreeApi {
  folders: Ref<LibraryFolder[]>;
  tree: Ref<LibraryTreeNode[]>;
  rootMaps: Ref<DocListItem[]>;
  refresh: () => Promise<void>;
  addFolder: (parentId: string | null, name?: string) => Promise<LibraryFolder | null>;
  renameFolderItem: (id: string, name: string) => Promise<boolean>;
  removeFolder: (id: string) => Promise<void>;
  moveFolderItem: (id: string, parentId: string | null) => Promise<boolean>;
  moveMap: (docId: string, folderId: string | null) => Promise<void>;
  moveMaps: (docIds: string[], folderId: string | null) => Promise<void>;
  removeMap: (docId: string) => Promise<boolean>;
  removeMaps: (docIds: string[]) => Promise<string[]>;
  renameMap: (doc: PowerMapDoc, title: string) => Promise<PowerMapDoc | null>;
}

export function useLibraryTree(
  docs: Ref<DocListItem[]>,
  options: {
    refreshDocs: () => Promise<void>;
    say: (text: string) => void;
    applyDoc?: (next: PowerMapDoc, label: string) => void;
    /** Id открытой карты — при удалении сессия сбрасывается. */
    activeDocId?: Ref<string | null | undefined>;
    clearActiveDoc?: () => void;
  },
): LibraryTreeApi {
  const folders = ref<LibraryFolder[]>([]);

  const tree = computed(() => buildFolderTree(folders.value, docs.value));
  const rootMaps = computed(() => rootDocs(docs.value));

  async function refreshFolders(): Promise<void> {
    try {
      folders.value = await listFolders();
    } catch {
      folders.value = [];
    }
  }

  async function refresh(): Promise<void> {
    await refreshFolders();
    await options.refreshDocs();
  }

  async function addFolder(parentId: string | null, name = "Новая папка"): Promise<LibraryFolder | null> {
    try {
      const folder = await createFolder(name, parentId);
      await refresh();
      options.say(`Папка «${folder.name}»`);
      return folder;
    } catch {
      options.say("Не удалось создать папку");
      return null;
    }
  }

  async function renameFolderItem(id: string, name: string): Promise<boolean> {
    const next = normalizeTitle(name);
    if (!next) {
      options.say("Имя папки пустое");
      return false;
    }
    try {
      const folder = await renameFolder(id, next);
      if (!folder) return false;
      await refresh();
      return true;
    } catch {
      options.say("Не удалось переименовать папку");
      return false;
    }
  }

  async function removeFolder(id: string): Promise<void> {
    try {
      await idbDeleteFolder(id);
      await refresh();
      options.say("Папка удалена");
    } catch {
      options.say("Не удалось удалить папку");
    }
  }

  async function moveFolderItem(id: string, parentId: string | null): Promise<boolean> {
    try {
      await moveFolder(id, parentId);
      await refresh();
      return true;
    } catch (err) {
      options.say(err instanceof Error ? err.message : "Не удалось перенести папку");
      return false;
    }
  }

  async function moveMap(docId: string, folderId: string | null): Promise<void> {
    try {
      await moveDoc(docId, folderId);
      await refresh();
    } catch {
      options.say("Не удалось перенести карту");
    }
  }

  async function moveMaps(docIds: string[], folderId: string | null): Promise<void> {
    const ids = [...new Set(docIds.filter(Boolean))];
    if (!ids.length) return;
    try {
      for (const id of ids) await moveDoc(id, folderId);
      await refresh();
      options.say(ids.length === 1 ? "Карта перенесена" : `Перенесено карт: ${ids.length}`);
    } catch {
      options.say("Не удалось перенести карты");
    }
  }

  async function removeMaps(docIds: string[]): Promise<string[]> {
    const ids = [...new Set(docIds.filter(Boolean))];
    if (!ids.length) return [];
    const deleted: string[] = [];
    try {
      for (const id of ids) {
        await deleteDoc(id);
        deleted.push(id);
      }
      const active = options.activeDocId?.value;
      if (active && deleted.includes(active)) {
        options.clearActiveDoc?.();
      }
      await refresh();
      options.say(deleted.length === 1 ? "Карта удалена" : `Удалено карт: ${deleted.length}`);
      return deleted;
    } catch {
      options.say("Не удалось удалить карты");
      await refresh();
      return deleted;
    }
  }

  async function removeMap(docId: string): Promise<boolean> {
    const deleted = await removeMaps([docId]);
    return deleted.includes(docId);
  }

  async function renameMap(doc: PowerMapDoc, title: string): Promise<PowerMapDoc | null> {
    const desired = normalizeTitle(title);
    if (!desired) {
      options.say("Имя карты пустое");
      return null;
    }
    const listed = await listDocs();
    if (isTitleTaken(desired, listed, doc.meta.id)) {
      const free = uniqueTitle(desired, listed, doc.meta.id);
      options.say(`Имя занято — сохранено как «${free}»`);
      const next = { ...doc, meta: { ...doc.meta, title: free } };
      options.applyDoc?.(next, "имя карты");
      await saveDoc(next, { keepFolder: true });
      await refresh();
      return next;
    }
    const next = { ...doc, meta: { ...doc.meta, title: desired } };
    options.applyDoc?.(next, "имя карты");
    await saveDoc(next, { keepFolder: true });
    await refresh();
    return next;
  }

  void refresh();

  return {
    folders,
    tree,
    rootMaps,
    refresh,
    addFolder,
    renameFolderItem,
    removeFolder,
    moveFolderItem,
    moveMap,
    moveMaps,
    removeMap,
    removeMaps,
    renameMap,
  };
}
