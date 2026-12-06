import type { PowerMapDoc } from "@/core/model/doc";

const DB_NAME = "powermapper";
const DB_VERSION = 2;
const DOCS = "docs";
const ASSETS = "assets";
const SNAPSHOTS = "snapshots";

export interface DocRecord {
  id: string;
  title: string;
  updatedAt: number;
  doc: PowerMapDoc;
}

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
    };
    open.onsuccess = () => resolve(open.result);
    open.onerror = () => reject(open.error ?? new Error("Не удалось открыть IndexedDB"));
  });
  return dbPromise;
}

export async function saveDoc(doc: PowerMapDoc): Promise<DocRecord> {
  const db = await openDb();
  const record: DocRecord = {
    id: doc.meta.id,
    title: doc.meta.title,
    updatedAt: Date.now(),
    doc,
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
  return record;
}

export async function listDocs(): Promise<Omit<DocRecord, "doc">[]> {
  const db = await openDb();
  const tx = db.transaction(DOCS, "readonly");
  const all = await req(tx.objectStore(DOCS).getAll() as IDBRequest<DocRecord[]>);
  return all
    .map(({ id, title, updatedAt }) => ({ id, title, updatedAt }))
    .sort((a, b) => b.updatedAt - a.updatedAt);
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
  return { docs: records.map((r) => r.doc), assets };
}

export async function importLibrary(lib: Library): Promise<void> {
  const db = await openDb();
  const tx = db.transaction([DOCS, ASSETS], "readwrite");
  const now = Date.now();
  for (const doc of lib.docs) {
    tx.objectStore(DOCS).put({ id: doc.meta.id, title: doc.meta.title, updatedAt: now, doc });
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
