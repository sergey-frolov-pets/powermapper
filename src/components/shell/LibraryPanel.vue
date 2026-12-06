<script setup lang="ts">
/**
 * Дерево библиотеки: мультивыбор, пароль папок, Teleport-модалки.
 */
import { computed, onUnmounted, ref, watch } from "vue";
import ConfirmDialog from "@/components/ConfirmDialog.vue";
import FolderDialog from "@/components/FolderDialog.vue";
import FolderUnlockDialog from "@/components/FolderUnlockDialog.vue";
import NameDialog from "@/components/NameDialog.vue";
import PickFolderDialog from "@/components/PickFolderDialog.vue";
import LibraryFolderNode from "@/components/shell/LibraryFolderNode.vue";
import type { FolderSavePayload } from "@/composables/useLibraryTree";
import { folderHasPassword } from "@/core/library/folder-password";
import type { LibraryFolder, LibraryTreeNode } from "@/core/library/folders";
import {
  clearSelection as emptySelection,
  collectDocIds,
  toggleId,
} from "@/core/library/selection";
import type { DocListItem } from "@/data/idb/store";

const MODAL_BODY_CLASS = "pm-library-modal";

const props = defineProps<{
  tree: LibraryTreeNode[];
  rootMaps: DocListItem[];
  folders: LibraryFolder[];
  activeDocId: string | null;
  unlockedFolderIds: readonly string[];
  unlockFolder: (id: string, password: string) => Promise<boolean>;
}>();

const emit = defineEmits<{
  openDoc: [id: string];
  saveFolder: [payload: FolderSavePayload];
  deleteFolder: [id: string];
  moveFolder: [id: string, parentId: string | null];
  moveDoc: [docId: string, folderId: string | null];
  moveDocs: [docIds: string[], folderId: string | null];
  renameDoc: [docId: string, title: string];
  deleteDoc: [docId: string];
  deleteDocs: [docIds: string[]];
}>();

const openFolders = ref<Record<string, boolean>>({});
const selectedDocId = ref<string | null>(null);
const selectedIds = ref<string[]>([]);

const folderDialog = ref<{
  mode: "create" | "edit";
  parentId: string | null;
  folder: LibraryFolder | null;
} | null>(null);

const unlockDialog = ref<{ folder: LibraryFolder } | null>(null);
const unlockError = ref("");
const unlockBusy = ref(false);

type NameDlg = { kind: "rename-doc"; doc: DocListItem };
type MoveDlg =
  | { kind: "move-doc"; doc: DocListItem }
  | { kind: "move-docs"; docIds: string[] }
  | { kind: "move-folder"; folder: LibraryFolder };
type ConfirmDlg =
  | { kind: "delete-doc"; doc: DocListItem }
  | { kind: "delete-docs"; docIds: string[] }
  | { kind: "delete-folder"; folder: LibraryFolder };

const nameDlg = ref<NameDlg | null>(null);
const moveDlg = ref<MoveDlg | null>(null);
const confirmDlg = ref<ConfirmDlg | null>(null);

/** Пока модалка открыта — прячем скролл сайдбара (native scrollbar иначе поверх fixed). */
const modalOpen = computed(
  () =>
    Boolean(
      nameDlg.value ||
        moveDlg.value ||
        confirmDlg.value ||
        folderDialog.value ||
        unlockDialog.value,
    ),
);
watch(
  modalOpen,
  (open) => {
    if (typeof document === "undefined") return;
    document.body.classList.toggle(MODAL_BODY_CLASS, open);
  },
  { immediate: true },
);
onUnmounted(() => {
  if (typeof document === "undefined") return;
  document.body.classList.remove(MODAL_BODY_CLASS);
});

const selectedCount = computed(() => selectedIds.value.length);
const allDocIds = computed(() => collectDocIds(props.rootMaps, props.tree));
const allSelected = computed(
  () => allDocIds.value.length > 0 && allDocIds.value.every((id) => selectedIds.value.includes(id)),
);

function isOpen(id: string): boolean {
  return openFolders.value[id] !== false;
}

function isUnlocked(folder: LibraryFolder): boolean {
  return !folderHasPassword(folder) || props.unlockedFolderIds.includes(folder.id);
}

function requestToggle(id: string): void {
  const folder = props.folders.find((f) => f.id === id);
  if (!folder) return;
  selectedDocId.value = null;
  if (isOpen(id)) {
    openFolders.value = { ...openFolders.value, [id]: false };
    return;
  }
  if (!isUnlocked(folder)) {
    unlockError.value = "";
    unlockDialog.value = { folder };
    return;
  }
  openFolders.value = { ...openFolders.value, [id]: true };
}

function selectDoc(id: string): void {
  selectedDocId.value = selectedDocId.value === id ? null : id;
}

function toggleDoc(id: string): void {
  selectedIds.value = toggleId(selectedIds.value, id);
}

function clearSelected(): void {
  selectedIds.value = emptySelection();
}

function selectAll(): void {
  selectedIds.value = allDocIds.value.slice();
}

function openCreate(parentId: string | null): void {
  folderDialog.value = { mode: "create", parentId, folder: null };
}

function openEdit(folder: LibraryFolder): void {
  folderDialog.value = { mode: "edit", parentId: folder.parentId, folder };
}

function onFolderSave(payload: FolderSavePayload): void {
  emit("saveFolder", payload);
  folderDialog.value = null;
}

async function onUnlock(password: string): Promise<void> {
  const folder = unlockDialog.value?.folder;
  if (!folder) return;
  unlockBusy.value = true;
  unlockError.value = "";
  try {
    const ok = await props.unlockFolder(folder.id, password);
    if (ok) {
      unlockDialog.value = null;
      openFolders.value = { ...openFolders.value, [folder.id]: true };
    } else {
      unlockError.value = "Неверный пароль";
    }
  } finally {
    unlockBusy.value = false;
  }
}

const nameTitle = computed(() => (nameDlg.value ? "Имя карты" : ""));
const nameInitial = computed(() => nameDlg.value?.doc.title ?? "");
const nameHint = computed(() => "Имя должно быть уникальным");

const moveTitle = computed(() => {
  const d = moveDlg.value;
  if (!d) return "";
  if (d.kind === "move-doc") return `Куда перенести «${d.doc.title}»?`;
  if (d.kind === "move-docs") {
    return d.docIds.length === 1
      ? "Куда перенести выделенную карту?"
      : `Куда перенести карты (${d.docIds.length})?`;
  }
  return `Родитель для «${d.folder.name}»?`;
});

const moveOptions = computed(() => {
  const d = moveDlg.value;
  if (!d) return [] as { id: string; name: string }[];
  if (d.kind === "move-doc" || d.kind === "move-docs") {
    return props.folders.map((f) => ({ id: f.id, name: f.name }));
  }
  return props.folders
    .filter((f) => f.id !== d.folder.id)
    .map((f) => ({ id: f.id, name: f.name }));
});

const moveInitial = computed(() => {
  const d = moveDlg.value;
  if (!d) return null;
  if (d.kind === "move-doc") return d.doc.folderId ?? null;
  if (d.kind === "move-docs") return null;
  return d.folder.parentId ?? null;
});

const confirmTitle = computed(() => {
  const d = confirmDlg.value;
  if (!d) return "";
  if (d.kind === "delete-folder") return "Удалить папку?";
  if (d.kind === "delete-docs") {
    return d.docIds.length === 1 ? "Удалить карту?" : `Удалить карты (${d.docIds.length})?`;
  }
  return "Удалить карту?";
});

const confirmMessage = computed(() => {
  const d = confirmDlg.value;
  if (!d) return "";
  if (d.kind === "delete-doc") {
    return `Карта «${d.doc.title}» будет удалена без возможности восстановления.`;
  }
  if (d.kind === "delete-docs") {
    return d.docIds.length === 1
      ? "Выделенная карта будет удалена без возможности восстановления."
      : `Будут удалены карты (${d.docIds.length}) без возможности восстановления.`;
  }
  return `Папка «${d.folder.name}» будет удалена. Карты останутся у родителя.`;
});

function onNameSave(name: string): void {
  const d = nameDlg.value;
  nameDlg.value = null;
  if (!d) return;
  emit("renameDoc", d.doc.id, name);
}

function onMoveSave(folderId: string | null): void {
  const d = moveDlg.value;
  moveDlg.value = null;
  if (!d) return;
  if (d.kind === "move-doc") emit("moveDoc", d.doc.id, folderId);
  else if (d.kind === "move-docs") {
    emit("moveDocs", d.docIds, folderId);
    clearSelected();
  } else emit("moveFolder", d.folder.id, folderId);
}

function onConfirm(): void {
  const d = confirmDlg.value;
  if (!d) return;
  if (d.kind === "delete-doc") {
    emit("deleteDoc", d.doc.id);
    if (selectedDocId.value === d.doc.id) selectedDocId.value = null;
    selectedIds.value = selectedIds.value.filter((id) => id !== d.doc.id);
  } else if (d.kind === "delete-docs") {
    emit("deleteDocs", d.docIds);
    clearSelected();
    if (selectedDocId.value && d.docIds.includes(selectedDocId.value)) {
      selectedDocId.value = null;
    }
  } else {
    emit("deleteFolder", d.folder.id);
  }
  // Снимаем оверлей после тика: иначе touch ghost-click попадает в scrim drawer.
  queueMicrotask(() => {
    if (confirmDlg.value === d) confirmDlg.value = null;
  });
}
</script>

<template>
  <section class="panel library" data-keep-drawer>
    <div class="library-head">
      <h2 class="panel-title">Библиотека</h2>
      <button
        type="button"
        class="btn btn-quiet btn-tiny"
        data-testid="library-add-folder"
        title="Новая папка в корне"
        @click="openCreate(null)"
      >
        + папка
      </button>
    </div>

    <div
      v-if="selectedCount"
      class="library-sel"
      role="toolbar"
      aria-label="Действия с выделенными картами"
    >
      <span class="library-sel-count">Выделено: {{ selectedCount }}</span>
      <button
        type="button"
        class="btn btn-quiet btn-tiny"
        data-testid="library-move-selected"
        @click="moveDlg = { kind: 'move-docs', docIds: selectedIds.slice() }"
      >
        Переместить
      </button>
      <button
        type="button"
        class="btn btn-quiet btn-tiny danger"
        data-testid="library-delete-selected"
        @click="confirmDlg = { kind: 'delete-docs', docIds: selectedIds.slice() }"
      >
        Удалить
      </button>
      <button
        type="button"
        class="btn btn-quiet btn-tiny"
        data-testid="library-clear-selected"
        @click="clearSelected"
      >
        Снять
      </button>
    </div>
    <div v-else class="library-sel library-sel-idle">
      <button
        type="button"
        class="btn btn-quiet btn-tiny"
        data-testid="library-select-all"
        :disabled="!allDocIds.length"
        @click="selectAll"
      >
        Выделить все
      </button>
      <span v-if="allSelected" class="hint-inline">все карты</span>
    </div>

    <div class="library-tree" role="tree" aria-label="Библиотека карт">
      <LibraryFolderNode
        v-for="node in tree"
        :key="node.folder.id"
        :node="node"
        :active-doc-id="activeDocId"
        :selected-doc-id="selectedDocId"
        :selected-ids="selectedIds"
        :unlocked-folder-ids="unlockedFolderIds"
        :depth="0"
        :is-open="isOpen"
        @toggle="requestToggle"
        @select-doc="selectDoc"
        @toggle-doc="toggleDoc"
        @open-doc="emit('openDoc', $event)"
        @add-folder="openCreate"
        @edit-folder="openEdit"
        @delete-folder="confirmDlg = { kind: 'delete-folder', folder: $event }"
        @move-folder="moveDlg = { kind: 'move-folder', folder: $event }"
        @rename-doc="nameDlg = { kind: 'rename-doc', doc: $event }"
        @move-doc="moveDlg = { kind: 'move-doc', doc: $event }"
        @delete-doc="confirmDlg = { kind: 'delete-doc', doc: $event }"
      />

      <div
        v-for="d in rootMaps"
        :key="d.id"
        class="doc lib-doc"
        role="treeitem"
        :class="{
          on: d.id === activeDocId,
          selected: d.id === selectedDocId || selectedIds.includes(d.id),
          checked: selectedIds.includes(d.id),
        }"
        :aria-selected="d.id === selectedDocId || selectedIds.includes(d.id)"
      >
        <label class="doc-check" :title="selectedIds.includes(d.id) ? 'Снять' : 'Выделить'">
          <input
            type="checkbox"
            :checked="selectedIds.includes(d.id)"
            :aria-label="`Выделить «${d.title}»`"
            :data-testid="`library-select-${d.id}`"
            @click.stop
            @change="toggleDoc(d.id)"
          />
        </label>
        <button
          type="button"
          class="doc-name"
          :data-testid="`library-doc-${d.id}`"
          @click="selectDoc(d.id)"
          @dblclick="emit('openDoc', d.id)"
        >
          <span class="doc-title">{{ d.title }}</span>
          <span
            v-if="d.hasPresentation"
            class="pres-badge"
            title="Есть треки презентации"
            aria-label="Презентация"
          >▶</span>
        </button>
        <div class="doc-acts">
          <button
            type="button"
            class="act"
            title="Открыть"
            data-close-drawer
            data-testid="library-doc-open"
            @click.stop="emit('openDoc', d.id)"
          >
            ↗
          </button>
          <button
            type="button"
            class="act"
            title="Переименовать"
            data-testid="library-doc-rename"
            @click.stop="nameDlg = { kind: 'rename-doc', doc: d }"
          >
            ✎
          </button>
          <button
            type="button"
            class="act"
            title="Перенести"
            data-testid="library-doc-move"
            @click.stop="moveDlg = { kind: 'move-doc', doc: d }"
          >
            ↕
          </button>
          <button
            type="button"
            class="act danger"
            title="Удалить"
            data-testid="library-doc-delete"
            @click.stop="confirmDlg = { kind: 'delete-doc', doc: d }"
          >
            ×
          </button>
        </div>
      </div>
    </div>
    <p class="hint">Чекбокс — выделить; 🔒 — пароль; тап — действия; ↗ открыть.</p>

    <FolderDialog
      :open="Boolean(folderDialog)"
      :mode="folderDialog?.mode ?? 'create'"
      :folder="folderDialog?.folder ?? null"
      :parent-id="folderDialog?.parentId ?? null"
      @save="onFolderSave"
      @close="folderDialog = null"
    />
    <FolderUnlockDialog
      :open="Boolean(unlockDialog)"
      :folder="unlockDialog?.folder ?? null"
      :busy="unlockBusy"
      :error="unlockError"
      @unlock="onUnlock"
      @close="unlockDialog = null; unlockError = ''"
    />
    <NameDialog
      :open="Boolean(nameDlg)"
      :title="nameTitle"
      :label="nameHint"
      :initial="nameInitial"
      confirm-label="Сохранить"
      test-id="library-name-dialog"
      @save="onNameSave"
      @close="nameDlg = null"
    />
    <PickFolderDialog
      :open="Boolean(moveDlg)"
      :title="moveTitle"
      :options="moveOptions"
      :initial-id="moveInitial"
      test-id="library-move-dialog"
      @save="onMoveSave"
      @close="moveDlg = null"
    />
    <ConfirmDialog
      :open="Boolean(confirmDlg)"
      :title="confirmTitle"
      :message="confirmMessage"
      test-id="library-confirm-dialog"
      @confirm="onConfirm"
      @close="confirmDlg = null"
    />
  </section>
</template>

<style scoped>
.library-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}
.library-head .panel-title {
  margin: 0;
}
.btn-tiny {
  height: 22px;
  padding: 0 8px;
  font-size: 10px;
}
.btn-tiny.danger {
  color: var(--ui-danger);
}
.library-sel {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px;
  margin: 0 0 4px;
}
.library-sel-idle {
  min-height: 22px;
}
.library-sel-count {
  font-size: 10px;
  color: var(--ui-ink-2);
  margin-right: 2px;
}
.hint-inline {
  font-size: 10px;
  color: var(--ui-ink-3);
}
.library-tree {
  display: flex;
  flex-direction: column;
  gap: 1px;
  max-height: 240px;
  overflow-x: hidden;
  overflow-y: auto;
}
.lib-doc {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
  color: var(--ui-ink);
  padding: 2px 4px;
  border-radius: var(--ui-r-sm);
  min-height: 26px;
}
.lib-doc:hover,
.lib-doc.selected {
  background: var(--ui-surface-2);
}
.lib-doc.on {
  background: var(--ui-accent-soft);
  color: var(--ui-accent);
}
.lib-doc.checked {
  outline: 1px solid color-mix(in srgb, var(--ui-accent) 45%, transparent);
  outline-offset: -1px;
}
.doc-check {
  flex: none;
  display: grid;
  place-items: center;
  width: 18px;
  height: 22px;
  margin: 0;
  cursor: pointer;
}
.doc-check input {
  margin: 0;
  accent-color: var(--ui-accent);
  cursor: pointer;
}
.doc-name {
  flex: 1;
  min-width: 0;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  justify-content: space-between;
  border: none;
  background: transparent;
  color: inherit;
  font: var(--ui-text-sm) / 1.3 var(--ui-font);
  text-align: left;
  cursor: pointer;
  padding: 2px 0;
}
.doc-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.doc-acts {
  display: none;
  gap: 1px;
  flex: none;
}
.lib-doc:hover .doc-acts,
.lib-doc:focus-within .doc-acts,
.lib-doc.selected .doc-acts {
  display: inline-flex;
}
.act {
  width: 20px;
  height: 20px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--ui-ink-2);
  cursor: pointer;
  font-size: 11px;
  padding: 0;
}
.act:hover {
  background: var(--ui-surface-2);
  color: var(--ui-ink);
}
.act.danger:hover {
  color: var(--ui-danger);
  background: var(--ui-danger-soft);
}
.pres-badge {
  flex: none;
  width: 16px;
  height: 16px;
  display: grid;
  place-items: center;
  border-radius: 4px;
  background: var(--ui-accent-soft);
  color: var(--ui-accent);
  font-size: 8px;
  line-height: 1;
}
.hint {
  margin: 4px 0 0;
}
</style>
