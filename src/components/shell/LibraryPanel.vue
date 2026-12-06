<script setup lang="ts">
/**
 * Дерево библиотеки: папки (модалка + пароль), выделение карт, удаление/перенос.
 */
import { computed, ref } from "vue";
import FolderDialog from "@/components/FolderDialog.vue";
import FolderUnlockDialog from "@/components/FolderUnlockDialog.vue";
import LibraryFolderNode from "@/components/shell/LibraryFolderNode.vue";
import { folderHasPassword } from "@/core/library/folder-password";
import type { LibraryFolder, LibraryTreeNode } from "@/core/library/folders";
import {
  clearSelection as emptySelection,
  collectDocIds,
  toggleId,
} from "@/core/library/selection";
import type { FolderSavePayload } from "@/composables/useLibraryTree";
import type { DocListItem } from "@/data/idb/store";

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
  deleteDocs: [docIds: string[]];
}>();

const openFolders = ref<Record<string, boolean>>({});
const selectedIds = ref<string[]>([]);

const folderDialog = ref<{
  mode: "create" | "edit";
  parentId: string | null;
  folder: LibraryFolder | null;
} | null>(null);

const unlockDialog = ref<{ folder: LibraryFolder } | null>(null);
const unlockError = ref("");
const unlockBusy = ref(false);

const selectedCount = computed(() => selectedIds.value.length);
const allDocIds = computed(() => collectDocIds(props.rootMaps, props.tree));
const allSelected = computed(
  () => allDocIds.value.length > 0 && allDocIds.value.every((id) => selectedIds.value.includes(id)),
);

function isOpen(id: string): boolean {
  return openFolders.value[id] === true;
}

function isUnlocked(folder: LibraryFolder): boolean {
  return !folderHasPassword(folder) || props.unlockedFolderIds.includes(folder.id);
}

function requestToggle(id: string): void {
  const folder = props.folders.find((f) => f.id === id);
  if (!folder) return;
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

function toggleDoc(id: string): void {
  selectedIds.value = toggleId(selectedIds.value, id);
}

function clearSelected(): void {
  selectedIds.value = emptySelection();
}

function selectAll(): void {
  selectedIds.value = allDocIds.value.slice();
}

function askName(message: string, initial: string): string | null {
  const raw = window.prompt(message, initial);
  if (raw === null) return null;
  const next = raw.trim();
  return next || null;
}

function pickFolder(promptTitle: string): string | null | undefined {
  const hint = props.folders.map((f, i) => `${i + 1}: ${f.name}`).join("\n");
  const raw = window.prompt(
    `${promptTitle}\n0 — корень\n${hint || "(папок нет)"}`,
    "0",
  );
  if (raw === null) return undefined;
  const n = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(n) || n < 0 || n > props.folders.length) return undefined;
  return n === 0 ? null : props.folders[n - 1]!.id;
}

function onRenameDoc(doc: DocListItem): void {
  const name = askName("Имя карты (должно быть уникальным)", doc.title);
  if (name) emit("renameDoc", doc.id, name);
}

function onMoveDoc(doc: DocListItem): void {
  const folderId = pickFolder(`Куда перенести «${doc.title}»?`);
  if (folderId === undefined) return;
  emit("moveDoc", doc.id, folderId);
}

function onMoveFolder(folder: LibraryFolder): void {
  const others = props.folders.filter((f) => f.id !== folder.id);
  const hint = others.map((f, i) => `${i + 1}: ${f.name}`).join("\n");
  const raw = window.prompt(
    `Родитель для «${folder.name}»?\n0 — корень\n${hint || "(других папок нет)"}`,
    "0",
  );
  if (raw === null) return;
  const n = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(n) || n < 0 || n > others.length) return;
  emit("moveFolder", folder.id, n === 0 ? null : others[n - 1]!.id);
}

function onDeleteDoc(doc: DocListItem): void {
  if (!window.confirm(`Удалить карту «${doc.title}»?`)) return;
  emit("deleteDocs", [doc.id]);
  selectedIds.value = selectedIds.value.filter((id) => id !== doc.id);
}

function onDeleteSelected(): void {
  const ids = selectedIds.value.slice();
  if (!ids.length) return;
  const label = ids.length === 1 ? "эту карту" : `карты (${ids.length})`;
  if (!window.confirm(`Удалить ${label}?`)) return;
  emit("deleteDocs", ids);
  clearSelected();
}

function onMoveSelected(): void {
  const ids = selectedIds.value.slice();
  if (!ids.length) return;
  const folderId = pickFolder(
    ids.length === 1 ? "Куда перенести выделенную карту?" : `Куда перенести карты (${ids.length})?`,
  );
  if (folderId === undefined) return;
  emit("moveDocs", ids, folderId);
  clearSelected();
}

function onDeleteFolder(id: string): void {
  const folder = props.folders.find((f) => f.id === id);
  const name = folder?.name ?? "папку";
  if (!window.confirm(`Удалить папку «${name}»? Карты останутся у родителя.`)) return;
  emit("deleteFolder", id);
}
</script>

<template>
  <section class="panel library">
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
        @click="onMoveSelected"
      >
        Переместить
      </button>
      <button
        type="button"
        class="btn btn-quiet btn-tiny danger"
        data-testid="library-delete-selected"
        @click="onDeleteSelected"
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
        :selected-ids="selectedIds"
        :unlocked-folder-ids="unlockedFolderIds"
        :depth="0"
        :is-open="isOpen"
        @toggle="requestToggle"
        @open-doc="emit('openDoc', $event)"
        @toggle-doc="toggleDoc"
        @add-folder="openCreate"
        @edit-folder="openEdit"
        @delete-folder="onDeleteFolder"
        @move-folder="onMoveFolder"
        @rename-doc="onRenameDoc"
        @move-doc="onMoveDoc"
        @delete-doc="onDeleteDoc"
      />

      <div
        v-for="d in rootMaps"
        :key="d.id"
        class="doc lib-doc"
        role="treeitem"
        :class="{ on: d.id === activeDocId, selected: selectedIds.includes(d.id) }"
        :data-testid="`library-doc-${d.id}`"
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
          class="doc-open"
          @click="emit('openDoc', d.id)"
          @dblclick="onRenameDoc(d)"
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
            title="Перенести"
            data-testid="library-move-one"
            @click.stop="onMoveDoc(d)"
          >
            ↕
          </button>
          <button
            type="button"
            class="act danger"
            title="Удалить"
            data-testid="library-delete-one"
            @click.stop="onDeleteDoc(d)"
          >
            ×
          </button>
        </div>
      </div>
    </div>
    <p class="hint">Чекбокс — выделить; 🔒 — пароль на папку; ✎ — свойства папки.</p>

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
  overflow: auto;
}
.lib-doc {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  color: var(--ui-ink);
  font: var(--ui-text-sm) / 1.3 var(--ui-font);
  padding: 2px 4px;
  border-radius: var(--ui-r-sm);
  box-sizing: border-box;
}
.lib-doc:hover {
  background: var(--ui-surface-2);
}
.lib-doc.on {
  background: var(--ui-accent-soft);
  color: var(--ui-accent);
}
.lib-doc.selected {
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
.doc-open {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  justify-content: space-between;
  border: none;
  background: transparent;
  color: inherit;
  font: inherit;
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
