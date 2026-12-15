import { migrateDoc, type PowerMapDoc } from "@/core/model/doc";
import { docHasPresentationTracks } from "@/core/library/presentation-flag";
import {
  newFolderId,
  normalizeFolderName,
  normalizeLibraryFolder,
  uniqueFolderName,
  wouldCreateCycle,
  type LibraryFolder,
} from "@/core/library/folders";
import { sealFolderPassword } from "@/core/library/folder-password";
import { uniqueTitle } from "@/core/library/titles";

const DB_NAME = "powermapper";
/** v4: пароль папки (поля на записи, стор тот же). */
const DB_VERSION = 4;
const DOCS = "docs";
const ASSETS = "assets";
const SNAPSHOTS = "snapshots";
const FOLDERS = "folders";

export interface DocRecord {
  id: string;
  title: string;
  updatedAt: number;
  doc: PowerMapDoc;
  /** Папка библиотеки; null — корень. */
  folderId: string | null;
  /** Денормализация: есть ли треки презентации. */
  hasPresentation: boolean;
}

export type DocListItem = Omit<DocRecord, "doc">;

export interface AssetRecord {
  id: string;
  blob: Blob;
  width: number;
  height: number;
  createdAt: number;
}

/** Снапшот версии карты (BL-114). */
export interface SnapshotRecord {
  id: string;
  docId: string;
  title: string;
  label: string;
  createdAt: number;
  doc: PowerMapDoc;
}

export type { LibraryFolder };

const MAX_SNAPSHOTS_PER_DOC = 12;

let dbPromise: Promise<IDBDatabase> | null = null;

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error("IndexedDB request failed"));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
    tx.onabort = () => reject(tx.error ?? new Error("IndexedDB transaction aborted"));
  });
}

function normalizeDocRecord(raw: DocRecord | (Omit<DocRecord, "folderId" | "hasPresentation"> & Partial<DocRecord>)): DocRecord {
  return {
    id: raw.id,
    title: raw.title,
    updatedAt: raw.updatedAt,
    doc: raw.doc,
    folderId: raw.folderId ?? null,
    hasPresentation: raw.hasPresentation ?? docHasPresentationTracks(raw.doc),
  };
}

export function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const open = indexedDB.open(DB_NAME, DB_VERSION);
    open.onupgradeneeded = () => {
      const db = open.result;
      if (!db.objectStoreNames.contains(DOCS)) {
        const store = db.createObjectStore(DOCS, { keyPath: "id" });
        store.createIndex("updatedAt", "updatedAt");
      }
      if (!db.objectStoreNames.contains(ASSETS)) {
        db.createObjectStore(ASSETS, { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains(SNAPSHOTS)) {
        const snap = db.createObjectStore(SNAPSHOTS, { keyPath: "id" });
        snap.createIndex("docId", "docId", { unique: false });
        snap.createIndex("createdAt", "createdAt", { unique: false });
      }
      if (!db.objectStoreNames.contains(FOLDERS)) {
        const folders = db.createObjectStore(FOLDERS, { keyPath: "id" });
        folders.createIndex("parentId", "parentId", { unique: false });
      }
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error ?? new Error("Не удалось открыть IndexedDB"));
  });
  return dbPromise;
}

export async function saveDoc(
  doc: PowerMapDoc,
  options: { folderId?: string | null; keepFolder?: boolean } = {},
): Promise<DocRecord> {
  const db = await openDb();
  // watch(doc) отдаёт реактивный Proxy — IndexedDB не может его структурно
  // клонировать (DataCloneError). Глубоко снимаем прокси: документ
  // JSON-сериализуем по контракту (импорт/экспорт .mmd / .powermap.json).
  const plainDoc = JSON.parse(JSON.stringify(doc)) as PowerMapDoc;
  const existing = await req(
    db.transaction(DOCS, "readonly").objectStore(DOCS).get(plainDoc.meta.id) as IDBRequest<DocRecord | undefined>,
  );
  const listed = await listDocs();
  const title = uniqueTitle(plainDoc.meta.title || "Карта", listed, plainDoc.meta.id);
  const nextDoc =
    title === plainDoc.meta.title ? plainDoc : { ...plainDoc, meta: { ...plainDoc.meta, title } };

  let folderId: string | null;
  if (options.folderId !== undefined) folderId = options.folderId;
  else if (options.keepFolder !== false && existing) folderId = existing.folderId ?? null;
  else folderId = null;

  const record: DocRecord = {
    id: nextDoc.meta.id,
    title: nextDoc.meta.title,
    updatedAt: Date.now(),
    doc: nextDoc,
    folderId,
    hasPresentation: docHasPresentationTracks(nextDoc),
  };
  const tx = db.transaction(DOCS, "readwrite");
  tx.objectStore(DOCS).put(record);
  await txDone(tx);
  return record;
}

export async function loadDoc(id: string): Promise<DocRecord | undefined> {
  const db = await openDb();
  const tx = db.transaction(DOCS, "readonly");
  const record = await req(tx.objectStore(DOCS).get(id) as IDBRequest<DocRecord | undefined>);
  if (!record) return undefined;
  const normalized = normalizeDocRecord(record);
  // Старые/урезанные записи нормализуем через миграцию + zod (заполняются дефолты, напр. strip.sections).
  const migrated = migrateDoc(normalized.doc);
  return { ...normalized, doc: migrated.doc };
}

export async function listDocs(): Promise<DocListItem[]> {
  const db = await openDb();
  const tx = db.transaction(DOCS, "readonly");
  const all = await req(tx.objectStore(DOCS).getAll() as IDBRequest<DocRecord[]>);
  return all
    .map((raw) => {
      const r = normalizeDocRecord(raw);
      return {
        id: r.id,
        title: r.title,
        updatedAt: r.updatedAt,
        folderId: r.folderId,
        hasPresentation: r.hasPresentation,
      };
    })
    .sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function moveDoc(id: string, folderId: string | null): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(DOCS, "readwrite");
  const store = tx.objectStore(DOCS);
  const raw = await req(store.get(id) as IDBRequest<DocRecord | undefined>);
  if (!raw) {
    await txDone(tx);
    return;
  }
  const record = normalizeDocRecord(raw);
  store.put({ ...record, folderId, updatedAt: Date.now() });
  await txDone(tx);
}

export function closeDb(): Promise<void> {
  if (!dbPromise) return Promise.resolve();
  const pending = dbPromise;
  dbPromise = null;
  return pending.then((db) => db.close());
}

export async function deleteDoc(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(DOCS, "readwrite");
  tx.objectStore(DOCS).delete(id);
  await txDone(tx);
  const rest = await req(db.transaction(DOCS, "readonly").objectStore(DOCS).getAll() as IDBRequest<DocRecord[]>);
  await gcAssets(collectAssetIds(rest.map((r) => r.doc)));
}

export async function listFolders(): Promise<LibraryFolder[]> {
  const db = await openDb();
  const tx = db.transaction(FOLDERS, "readonly");
  const all = await req(tx.objectStore(FOLDERS).getAll() as IDBRequest<LibraryFolder[]>);
  return all
    .map((f) => normalizeLibraryFolder(f))
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name, "ru"));
}

export async function putFolders(folders: readonly LibraryFolder[]): Promise<void> {
  if (!folders.length) return;
  const db = await openDb();
  const tx = db.transaction(FOLDERS, "readwrite");
  for (const folder of folders) tx.objectStore(FOLDERS).put(folder);
  await txDone(tx);
}

export async function createFolder(
  name: string,
  parentId: string | null = null,
  password?: string | null,
): Promise<LibraryFolder> {
  const folders = await listFolders();
  const folder: LibraryFolder = {
    id: newFolderId(),
    name: uniqueFolderName(name, folders, parentId),
    parentId,
    createdAt: Date.now(),
    passwordSalt: null,
    passwordHash: null,
  };
  if (password?.trim()) {
    const seal = await sealFolderPassword(password);
    folder.passwordSalt = seal.salt;
    folder.passwordHash = seal.hash;
  }
  const db = await openDb();
  const tx = db.transaction(FOLDERS, "readwrite");
  tx.objectStore(FOLDERS).put(folder);
  await txDone(tx);
  return folder;
}

export async function renameFolder(id: string, name: string): Promise<LibraryFolder | null> {
  return updateFolder(id, { name });
}

export async function updateFolder(
  id: string,
  patch: {
    name?: string;
    /** Новый пароль; пустая строка / null при clearPassword снимает защиту. */
    password?: string | null;
    clearPassword?: boolean;
  },
): Promise<LibraryFolder | null> {
  const folders = await listFolders();
  const current = folders.find((f) => f.id === id);
  if (!current) return null;
  const nextName = uniqueFolderName(
    normalizeFolderName(patch.name ?? current.name) || current.name,
    folders,
    current.parentId,
    id,
  );
  const folder: LibraryFolder = { ...current, name: nextName };
  if (patch.clearPassword) {
    folder.passwordSalt = null;
    folder.passwordHash = null;
  } else if (typeof patch.password === "string" && patch.password.trim()) {
    const seal = await sealFolderPassword(patch.password);
    folder.passwordSalt = seal.salt;
    folder.passwordHash = seal.hash;
  }
  const db = await openDb();
  const tx = db.transaction(FOLDERS, "readwrite");
  tx.objectStore(FOLDERS).put(folder);
  await txDone(tx);
  return folder;
}

export async function moveFolder(id: string, parentId: string | null): Promise<LibraryFolder | null> {
  const folders = await listFolders();
  const current = folders.find((f) => f.id === id);
  if (!current) return null;
  if (wouldCreateCycle(folders, id, parentId)) {
    throw new Error("Нельзя вложить папку в саму себя");
  }
  const nextName = uniqueFolderName(current.name, folders, parentId, id);
  const folder: LibraryFolder = { ...current, parentId, name: nextName };
  const db = await openDb();
  const tx = db.transaction(FOLDERS, "readwrite");
  tx.objectStore(FOLDERS).put(folder);
  await txDone(tx);
  return folder;
}

/** Удаляет папку; карты и подпапки поднимаются на уровень родителя. */
export async function deleteFolder(id: string): Promise<void> {
  const folders = await listFolders();
  const current = folders.find((f) => f.id === id);
  if (!current) return;
  const parentId = current.parentId;
  const db = await openDb();
  const tx = db.transaction([FOLDERS, DOCS], "readwrite");
  const folderStore = tx.objectStore(FOLDERS);
  const docStore = tx.objectStore(DOCS);
  for (const f of folders) {
    if (f.parentId === id) folderStore.put({ ...f, parentId });
  }
  folderStore.delete(id);
  const docs = await req(docStore.getAll() as IDBRequest<DocRecord[]>);
  for (const raw of docs) {
    const record = normalizeDocRecord(raw);
    if (record.folderId === id) docStore.put({ ...record, folderId: parentId });
  }
  await txDone(tx);
}

export async function putAsset(record: AssetRecord): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(ASSETS, "readwrite");
  tx.objectStore(ASSETS).put(record);
  await txDone(tx);
}

export async function getAsset(id: string): Promise<AssetRecord | undefined> {
  const db = await openDb();
  const tx = db.transaction(ASSETS, "readonly");
  return req(tx.objectStore(ASSETS).get(id) as IDBRequest<AssetRecord | undefined>);
}

export async function deleteAsset(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(ASSETS, "readwrite");
  tx.objectStore(ASSETS).delete(id);
  await txDone(tx);
}

export function collectAssetIds(docs: PowerMapDoc[]): Set<string> {
  const used = new Set<string>();
  for (const doc of docs) {
    for (const p of doc.people) if (p.photo) used.add(p.photo.assetId);
    for (const id of Object.keys(doc.assets)) used.add(id);
  }
  return used;
}

/** Удаляет Blob, на которые никто не ссылается. Возвращает число удалённых. */
export async function gcAssets(used: Set<string>): Promise<number> {
  const db = await openDb();
  const tx = db.transaction(ASSETS, "readwrite");
  const keys = await req(tx.objectStore(ASSETS).getAllKeys() as IDBRequest<string[]>);
  const orphans = keys.filter((k) => !used.has(k));
  for (const k of orphans) tx.objectStore(ASSETS).delete(k);
  await txDone(tx);
  return orphans.length;
}

export interface Library {
  docs: PowerMapDoc[];
  assets: AssetRecord[];
}

export async function exportLibrary(): Promise<Library> {
  const db = await openDb();
  const tx = db.transaction(DOCS, "readonly");
  const records = await req(tx.objectStore(DOCS).getAll() as IDBRequest<DocRecord[]>);
  const assetTx = db.transaction(ASSETS, "readonly");
  const assets = await req(assetTx.objectStore(ASSETS).getAll() as IDBRequest<AssetRecord[]>);
  return { docs: records.map((r) => normalizeDocRecord(r).doc), assets };
}

export async function importLibrary(lib: Library): Promise<void> {
  const db = await openDb();
  const existing = await listDocs();
  const tx = db.transaction([DOCS, ASSETS], "readwrite");
  const now = Date.now();
  let listed = existing.slice();
  for (const doc of lib.docs) {
    const title = uniqueTitle(doc.meta.title || "Карта", listed, doc.meta.id);
    const next = title === doc.meta.title ? doc : { ...doc, meta: { ...doc.meta, title } };
    const prev = existing.find((d) => d.id === next.meta.id);
    tx.objectStore(DOCS).put({
      id: next.meta.id,
      title: next.meta.title,
      updatedAt: now,
      doc: next,
      folderId: prev?.folderId ?? null,
      hasPresentation: docHasPresentationTracks(next),
    } satisfies DocRecord);
    listed = listed.filter((d) => d.id !== next.meta.id);
    listed.push({
      id: next.meta.id,
      title: next.meta.title,
      updatedAt: now,
      folderId: prev?.folderId ?? null,
      hasPresentation: docHasPresentationTracks(next),
    });
  }
  for (const a of lib.assets) tx.objectStore(ASSETS).put(a);
  await txDone(tx);
}

function newSnapshotId(docId: string): string {
  return `${docId}:${Date.now().toString(36)}:${Math.random().toString(36).slice(2, 8)}`;
}

/** Сохранить снапшот; лишние старые по этому docId удаляются. */
export async function saveSnapshot(
  doc: PowerMapDoc,
  label = "авто",
): Promise<SnapshotRecord> {
  const record: SnapshotRecord = {
    id: newSnapshotId(doc.meta.id),
    docId: doc.meta.id,
    title: doc.meta.title,
    label,
    createdAt: Date.now(),
    doc,
  };
  const db = await openDb();
  const tx = db.transaction(SNAPSHOTS, "readwrite");
  const store = tx.objectStore(SNAPSHOTS);
  store.put(record);
  await txDone(tx);
  await trimSnapshots(doc.meta.id, MAX_SNAPSHOTS_PER_DOC);
  return record;
}

export async function listSnapshots(docId: string): Promise<Omit<SnapshotRecord, "doc">[]> {
  const db = await openDb();
  const tx = db.transaction(SNAPSHOTS, "readonly");
  const index = tx.objectStore(SNAPSHOTS).index("docId");
  const all = await req(index.getAll(docId) as IDBRequest<SnapshotRecord[]>);
  return all
    .map(({ id, docId: d, title, label, createdAt }) => ({ id, docId: d, title, label, createdAt }))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function loadSnapshot(id: string): Promise<SnapshotRecord | undefined> {
  const db = await openDb();
  const tx = db.transaction(SNAPSHOTS, "readonly");
  return req(tx.objectStore(SNAPSHOTS).get(id) as IDBRequest<SnapshotRecord | undefined>);
}

export async function deleteSnapshot(id: string): Promise<void> {
  const db = await openDb();
  const tx = db.transaction(SNAPSHOTS, "readwrite");
  tx.objectStore(SNAPSHOTS).delete(id);
  await txDone(tx);
}

async function trimSnapshots(docId: string, keep: number): Promise<void> {
  const listed = await listSnapshots(docId);
  if (listed.length <= keep) return;
  const drop = listed.slice(keep);
  const db = await openDb();
  const tx = db.transaction(SNAPSHOTS, "readwrite");
  const store = tx.objectStore(SNAPSHOTS);
  for (const s of drop) store.delete(s.id);
  await txDone(tx);
}

/**
 * Авто-снапшот не чаще `minIntervalMs`. Возвращает запись или null, если пропущен.
 */
export async function maybeAutoSnapshot(
  doc: PowerMapDoc,
  options: { minIntervalMs?: number } = {},
): Promise<SnapshotRecord | null> {
  const minIntervalMs = options.minIntervalMs ?? 5 * 60_000;
  const recent = await listSnapshots(doc.meta.id);
  const last = recent[0];
  if (last && Date.now() - last.createdAt < minIntervalMs) return null;
  return saveSnapshot(doc, "авто");
}
