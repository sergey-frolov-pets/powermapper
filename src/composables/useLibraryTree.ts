/**
 * Библиотека карт: папки, пароль, массовое удаление/перенос (BL-206 / BL-207).
 */
import { computed, ref, type Ref } from "vue";
import {
  buildFolderTree,
  newFolderId,
  rootDocs,
  type LibraryFolder,
  type LibraryTreeNode,
} from "@/core/library/folders";
import { folderHasPassword, verifyFolderPassword } from "@/core/library/folder-password";
import { cloneMapDoc, planFolderDuplicate } from "@/core/library/duplicate";
import { isTitleTaken, normalizeTitle, uniqueTitle } from "@/core/library/titles";
import { newDocId, type PowerMapDoc } from "@/core/model/doc";
import {
  createFolder,
  deleteDoc,
  deleteFolder as idbDeleteFolder,
  listDocs,
  listFolders,
  loadDoc,
  moveDoc,
  moveFolder,
  putFolders,
  saveDoc,
  updateFolder,
  type DocListItem,
} from "@/data/idb/store";

export interface FolderSavePayload {
  name: string;
  parentId: string | null;
  folderId?: string;
  password?: string | null;
  clearPassword?: boolean;
}

export interface LibraryTreeApi {
  folders: Ref<LibraryFolder[]>;
  tree: Ref<LibraryTreeNode[]>;
  rootMaps: Ref<DocListItem[]>;
  unlockedFolderIds: Ref<string[]>;
  refresh: () => Promise<void>;
  saveFolder: (payload: FolderSavePayload) => Promise<LibraryFolder | null>;
  removeFolder: (id: string) => Promise<void>;
  moveFolderItem: (id: string, parentId: string | null) => Promise<boolean>;
  moveMap: (docId: string, folderId: string | null) => Promise<void>;
  moveMaps: (docIds: string[], folderId: string | null) => Promise<void>;
  removeMap: (docId: string) => Promise<boolean>;
  removeMaps: (docIds: string[]) => Promise<string[]>;
  duplicateMaps: (docIds: string[]) => Promise<void>;
  duplicateFolder: (id: string) => Promise<void>;
  renameMap: (doc: PowerMapDoc, title: string) => Promise<PowerMapDoc | null>;
  lockFolder: (id: string) => void;
  unlockFolder: (id: string, password: string) => Promise<boolean>;
  isFolderUnlocked: (id: string) => boolean;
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
  const unlockedFolderIds = ref<string[]>([]);

  const tree = computed(() => buildFolderTree(folders.value, docs.value));
  const rootMaps = computed(() => rootDocs(docs.value));

  function isFolderUnlocked(id: string): boolean {
    const folder = folders.value.find((f) => f.id === id);
    if (!folder || !folderHasPassword(folder)) return true;
    return unlockedFolderIds.value.includes(id);
  }

  async function refreshFolders(): Promise<void> {
    try {
      folders.value = await listFolders();
      const valid = new Set(folders.value.map((f) => f.id));
      unlockedFolderIds.value = unlockedFolderIds.value.filter((id) => valid.has(id));
    } catch {
      folders.value = [];
    }
  }

  async function refresh(): Promise<void> {
    await refreshFolders();
    await options.refreshDocs();
  }

  async function saveFolder(payload: FolderSavePayload): Promise<LibraryFolder | null> {
    const name = normalizeTitle(payload.name);
    if (!name) {
      options.say("Имя папки пустое");
      return null;
    }
    try {
      if (payload.folderId) {
        const folder = await updateFolder(payload.folderId, {
          name,
          password: payload.password,
          clearPassword: payload.clearPassword,
        });
        if (!folder) return null;
        if (payload.clearPassword) {
          unlockedFolderIds.value = unlockedFolderIds.value.filter((id) => id !== folder.id);
        } else if (payload.password?.trim()) {
          unlockedFolderIds.value = [...new Set([...unlockedFolderIds.value, folder.id])];
        }
        await refresh();
        options.say(`Папка «${folder.name}»`);
        return folder;
      }
      const folder = await createFolder(name, payload.parentId, payload.password);
      if (payload.password?.trim()) {
        unlockedFolderIds.value = [...new Set([...unlockedFolderIds.value, folder.id])];
      }
      await refresh();
      options.say(`Папка «${folder.name}»`);
      return folder;
    } catch (err) {
      options.say(err instanceof Error ? err.message : "Не удалось сохранить папку");
      return null;
    }
  }

  async function removeFolder(id: string): Promise<void> {
    try {
      await idbDeleteFolder(id);
      unlockedFolderIds.value = unlockedFolderIds.value.filter((x) => x !== id);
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

  async function duplicateMaps(docIds: string[]): Promise<void> {
    const ids = [...new Set(docIds.filter(Boolean))];
    if (!ids.length) return;
    try {
      const listed = await listDocs();
      const titles = listed.map((item) => ({ id: item.id, title: item.title }));
      let copied = 0;
      for (const id of ids) {
        const record = await loadDoc(id);
        if (!record) continue;
        const title = uniqueTitle(record.title, titles);
        const copy = cloneMapDoc(record.doc, newDocId(), title);
        const saved = await saveDoc(copy, { folderId: record.folderId });
        titles.push({ id: saved.id, title: saved.title });
        copied += 1;
      }
      await refresh();
      options.say(copied === 1 ? "Карта скопирована" : `Скопировано карт: ${copied}`);
    } catch {
      options.say("Не удалось скопировать карты");
      await refresh();
    }
  }

  async function duplicateFolder(id: string): Promise<void> {
    try {
      const listed = await listDocs();
      const plan = planFolderDuplicate(folders.value, listed, id, newFolderId);
      if (!plan) {
        options.say("Папка не найдена");
        return;
      }
      await putFolders(plan.folders);
      for (const item of plan.docs) {
        const record = await loadDoc(item.sourceId);
        if (!record) continue;
        const copy = cloneMapDoc(record.doc, newDocId(), item.title);
        await saveDoc(copy, { folderId: item.folderId });
      }
      await refresh();
      const name = plan.folders[0]?.name ?? "";
      options.say(name ? `Папка «${name}»` : "Папка скопирована");
    } catch {
      options.say("Не удалось скопировать папку");
      await refresh();
    }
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

  function lockFolder(id: string): void {
    unlockedFolderIds.value = unlockedFolderIds.value.filter((x) => x !== id);
  }

  async function unlockFolder(id: string, password: string): Promise<boolean> {
    const folder = folders.value.find((f) => f.id === id);
    if (!folder) return false;
    if (!folderHasPassword(folder)) {
      unlockedFolderIds.value = [...new Set([...unlockedFolderIds.value, id])];
      return true;
    }
    const ok = await verifyFolderPassword(password, {
      salt: folder.passwordSalt!,
      hash: folder.passwordHash!,
    });
    if (!ok) {
      options.say("Неверный пароль");
      return false;
    }
    unlockedFolderIds.value = [...new Set([...unlockedFolderIds.value, id])];
    options.say(`Папка «${folder.name}» открыта`);
    return true;
  }

  void refresh();

  return {
    folders,
    tree,
    rootMaps,
    unlockedFolderIds,
    refresh,
    saveFolder,
    removeFolder,
    moveFolderItem,
    moveMap,
    moveMaps,
    removeMap,
    removeMaps,
    duplicateMaps,
    duplicateFolder,
    renameMap,
    lockFolder,
    unlockFolder,
    isFolderUnlocked,
  };
}
