/**
 * Дерево папок библиотеки: чистые функции без DOM/IDB.
 */

export interface LibraryFolder {
  id: string;
  name: string;
  /** null — корень библиотеки. */
  parentId: string | null;
  createdAt: number;
  /** PBKDF2 salt (hex); вместе с passwordHash защищает содержимое папки. */
  passwordSalt?: string | null;
  /** PBKDF2 hash (hex); plaintext не храним. */
  passwordHash?: string | null;
}

/** Нормализация записи из IDB (старые папки без пароля). */
export function normalizeLibraryFolder(raw: LibraryFolder | Record<string, unknown>): LibraryFolder {
  const r = raw as LibraryFolder;
  return {
    id: String(r.id ?? ""),
    name: String(r.name ?? ""),
    parentId: (r.parentId as string | null | undefined) ?? null,
    createdAt: typeof r.createdAt === "number" ? r.createdAt : Date.now(),
    passwordSalt: r.passwordSalt ?? null,
    passwordHash: r.passwordHash ?? null,
  };
}

export interface LibraryDocRef {
  id: string;
  title: string;
  folderId: string | null;
  updatedAt: number;
  hasPresentation: boolean;
}

export interface LibraryTreeNode {
  folder: LibraryFolder;
  children: LibraryTreeNode[];
  docs: LibraryDocRef[];
}

export function newFolderId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return `fld-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function normalizeFolderName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

/** Имя папки уникально среди соседей (один parentId). */
export function isFolderNameTaken(
  name: string,
  folders: readonly LibraryFolder[],
  parentId: string | null,
  excludeId?: string,
): boolean {
  const needle = normalizeFolderName(name).toLocaleLowerCase("ru");
  if (!needle) return true;
  return folders.some(
    (f) =>
      f.id !== excludeId &&
      f.parentId === parentId &&
      normalizeFolderName(f.name).toLocaleLowerCase("ru") === needle,
  );
}

export function uniqueFolderName(
  desired: string,
  folders: readonly LibraryFolder[],
  parentId: string | null,
  excludeId?: string,
): string {
  const base = normalizeFolderName(desired) || "Папка";
  if (!isFolderNameTaken(base, folders, parentId, excludeId)) return base;
  for (let n = 2; n < 10_000; n += 1) {
    const candidate = `${base} (${n})`;
    if (!isFolderNameTaken(candidate, folders, parentId, excludeId)) return candidate;
  }
  return `${base} (${Date.now().toString(36)})`;
}

/** Защита от циклов: нельзя сделать папку предком самой себя. */
export function wouldCreateCycle(
  folders: readonly LibraryFolder[],
  folderId: string,
  nextParentId: string | null,
): boolean {
  if (nextParentId === null) return false;
  if (nextParentId === folderId) return true;
  const byId = new Map(folders.map((f) => [f.id, f]));
  let cursor: string | null = nextParentId;
  const seen = new Set<string>();
  while (cursor) {
    if (cursor === folderId) return true;
    if (seen.has(cursor)) return true;
    seen.add(cursor);
    cursor = byId.get(cursor)?.parentId ?? null;
  }
  return false;
}

export function buildFolderTree(
  folders: readonly LibraryFolder[],
  docs: readonly LibraryDocRef[],
  parentId: string | null = null,
): LibraryTreeNode[] {
  const kids = folders
    .filter((f) => f.parentId === parentId)
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  return kids.map((folder) => ({
    folder,
    children: buildFolderTree(folders, docs, folder.id),
    docs: docs
      .filter((d) => d.folderId === folder.id)
      .slice()
      .sort((a, b) => a.title.localeCompare(b.title, "ru")),
  }));
}

export function rootDocs(docs: readonly LibraryDocRef[]): LibraryDocRef[] {
  return docs
    .filter((d) => d.folderId === null)
    .slice()
    .sort((a, b) => a.title.localeCompare(b.title, "ru"));
}
