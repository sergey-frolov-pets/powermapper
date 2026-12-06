/**
 * Сессия документа: текущая карта, undo/redo, автосохранение в IndexedDB (R1a / BL-170).
 * Без DOM и без Vue-компонентов — только refs и вызовы `data/idb`.
 */
import { computed, onScopeDispose, ref, shallowRef, watch, type Ref, type ShallowRef } from "vue";
import { DocHistory } from "@/core/history";
import type { PowerMapDoc } from "@/core/model/doc";
import { listDocs, loadDoc, maybeAutoSnapshot, saveDoc, type DocListItem } from "@/data/idb/store";

export type SaveState = "idle" | "saving" | "saved";
export type { DocListItem };

export interface DocumentSession {
  doc: ShallowRef<PowerMapDoc | null>;
  docs: Ref<DocListItem[]>;
  saveState: Ref<SaveState>;
  historyTick: Ref<number>;
  canUndo: Ref<boolean>;
  canRedo: Ref<boolean>;
  undoLabel: Ref<string | null>;
  redoLabel: Ref<string | null>;
  /** Правка с записью шага в историю. */
  applyDoc: (next: PowerMapDoc, label: string) => void;
  /** Заменить документ без шага истории (импорт, открытие, пример). */
  replaceDoc: (next: PowerMapDoc | null) => void;
  undo: () => boolean;
  redo: () => boolean;
  openDoc: (id: string) => Promise<boolean>;
  refreshDocs: () => Promise<void>;
}

export function useDocumentSession(options: { autosaveMs?: number; historyLimit?: number } = {}): DocumentSession {
  const autosaveMs = options.autosaveMs ?? 600;
  const historyLimit = options.historyLimit ?? 100;

  const doc = shallowRef<PowerMapDoc | null>(null);
  const docs = ref<DocListItem[]>([]);
  const saveState = ref<SaveState>("idle");
  const history = new DocHistory<PowerMapDoc>(historyLimit);
  const historyTick = ref(0);

  const canUndo = computed(() => (historyTick.value, history.canUndo));
  const canRedo = computed(() => (historyTick.value, history.canRedo));
  const undoLabel = computed(() => (historyTick.value, history.undoLabel));
  const redoLabel = computed(() => (historyTick.value, history.redoLabel));

  function applyDoc(next: PowerMapDoc, label: string): void {
    if (!doc.value) return;
    history.commit(doc.value, label);
    doc.value = next;
    historyTick.value += 1;
  }

  function replaceDoc(next: PowerMapDoc | null): void {
    doc.value = next;
    history.reset();
    historyTick.value += 1;
  }

  function undo(): boolean {
    if (!doc.value) return false;
    const entry = history.undo(doc.value);
    if (!entry) return false;
    doc.value = entry.doc;
    historyTick.value += 1;
    return true;
  }

  function redo(): boolean {
    if (!doc.value) return false;
    const entry = history.redo(doc.value);
    if (!entry) return false;
    doc.value = entry.doc;
    historyTick.value += 1;
    return true;
  }

  async function refreshDocs(): Promise<void> {
    try {
      docs.value = await listDocs();
    } catch {
      docs.value = [];
    }
  }

  async function openDoc(id: string): Promise<boolean> {
    const record = await loadDoc(id);
    if (!record) return false;
    replaceDoc(record.doc);
    return true;
  }

  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  watch(
    doc,
    (next) => {
      if (!next) return;
      saveState.value = "saving";
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(async () => {
        const record = await saveDoc(next, { keepFolder: true });
        // Уникальное имя могло поправить title — синхронизируем сессию.
        if (doc.value?.meta.id === record.doc.meta.id && doc.value.meta.title !== record.doc.meta.title) {
          doc.value = record.doc;
        }
        saveState.value = "saved";
        void refreshDocs();
        void maybeAutoSnapshot(record.doc).catch(() => undefined);
      }, autosaveMs);
    },
    { flush: "post" },
  );

  onScopeDispose(() => {
    if (saveTimer) clearTimeout(saveTimer);
  });

  void refreshDocs();

  return {
    doc,
    docs,
    saveState,
    historyTick,
    canUndo,
    canRedo,
    undoLabel,
    redoLabel,
    applyDoc,
    replaceDoc,
    undo,
    redo,
    openDoc,
    refreshDocs,
  };
}
