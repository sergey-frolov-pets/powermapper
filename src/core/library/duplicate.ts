/**
 * Дубли карты и папки библиотеки: новые id, имена «(2)», дерево папки целиком.
 */
import type { PowerMapDoc } from "@/core/model/doc";
import {
  uniqueFolderName,
  type LibraryFolder,
} from "@/core/library/folders";
import { uniqueTitle } from "@/core/library/titles";

export interface LibraryDocName {
  id: string;
  title: string;
  folderId: string | null;
}

export interface FolderDuplicatePlan {
  folders: LibraryFolder[];
  /** Карты внутри скопированного дерева: исходный id → новая папка и имя. */
  docs: { sourceId: string; folderId: string; title: string }[];
}

export function cloneMapDoc(doc: PowerMapDoc, newId: string, title: string): PowerMapDoc {
  const copy = JSON.parse(JSON.stringify(doc)) as PowerMapDoc;
  copy.meta = { ...copy.meta, id: newId, title };
  return copy;
}

function subtree(folders: readonly LibraryFolder[], rootId: string): LibraryFolder[] {
  const out: LibraryFolder[] = [];
  const queue = [rootId];
  while (queue.length) {
    const id = queue.shift();
    if (!id) continue;
    for (const folder of folders) {
      if (folder.parentId !== id) continue;
      out.push(folder);
      queue.push(folder.id);
    }
  }
  return out;
}

/**
 * Копия папки рядом с исходной: подпапки, карты, пароль.
 * `newFolderId` вызывается по одному разу на каждую новую папку (корень первым).
 */
export function planFolderDuplicate(
  folders: readonly LibraryFolder[],
  docs: readonly LibraryDocName[],
  rootId: string,
  newFolderId: () => string,
  now = Date.now(),
): FolderDuplicatePlan | null {
  const root = folders.find((folder) => folder.id === rootId);
  if (!root) return null;

  const branch = [root, ...subtree(folders, rootId)];
  const idMap = new Map<string, string>();
  const planned: LibraryFolder[] = [];
  const known = folders.slice();

  for (const source of branch) {
    const id = newFolderId();
    idMap.set(source.id, id);
    const parentId = source.id === rootId ? source.parentId : (idMap.get(source.parentId ?? "") ?? null);
    const name = uniqueFolderName(source.name, known, parentId);
    const copy: LibraryFolder = {
      id,
      name,
      parentId,
      createdAt: now,
      passwordSalt: source.passwordSalt ?? null,
      passwordHash: source.passwordHash ?? null,
    };
    planned.push(copy);
    known.push(copy);
  }

  const titles: { id: string; title: string }[] = docs.map((doc) => ({ id: doc.id, title: doc.title }));
  const copiedDocs: FolderDuplicatePlan["docs"] = [];
  for (const doc of docs) {
    if (!doc.folderId || !idMap.has(doc.folderId)) continue;
    const title = uniqueTitle(doc.title, titles);
    const copyId = `copy:${doc.id}`;
    titles.push({ id: copyId, title });
    copiedDocs.push({
      sourceId: doc.id,
      folderId: idMap.get(doc.folderId) ?? "",
      title,
    });
  }

  return { folders: planned, docs: copiedDocs };
}
