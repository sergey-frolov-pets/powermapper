<script setup lang="ts">
/**
 * Дерево библиотеки: папки/карты + кастомные модалки (имя / перенос / удаление).
 */
import { computed, onUnmounted, ref, watch } from "vue";
import ConfirmDialog from "@/components/ConfirmDialog.vue";
import NameDialog from "@/components/NameDialog.vue";
import PickFolderDialog from "@/components/PickFolderDialog.vue";
import LibraryFolderNode from "@/components/shell/LibraryFolderNode.vue";
import type { LibraryFolder, LibraryTreeNode } from "@/core/library/folders";
import type { DocListItem } from "@/data/idb/store";

const MODAL_BODY_CLASS = "pm-library-modal";

const props = defineProps<{
  tree: LibraryTreeNode[];
  rootMaps: DocListItem[];
  folders: LibraryFolder[];
  activeDocId: string | null;
}>();

const emit = defineEmits<{
  openDoc: [id: string];
  addFolder: [parentId: string | null, name?: string];
  renameFolder: [id: string, name: string];
  deleteFolder: [id: string];
  moveFolder: [id: string, parentId: string | null];
  moveDoc: [docId: string, folderId: string | null];
  renameDoc: [docId: string, title: string];
  deleteDoc: [docId: string];
}>();

const openFolders = ref<Record<string, boolean>>({});
const selectedDocId = ref<string | null>(null);

type NameDlg =
  | { kind: "rename-doc"; doc: DocListItem }
  | { kind: "rename-folder"; folder: LibraryFolder }
  | { kind: "create-folder"; parentId: string | null };
type MoveDlg =
  | { kind: "move-doc"; doc: DocListItem }
  | { kind: "move-folder"; folder: LibraryFolder };
type ConfirmDlg =
  | { kind: "delete-doc"; doc: DocListItem }
  | { kind: "delete-folder"; folder: LibraryFolder };

const nameDlg = ref<NameDlg | null>(null);
const moveDlg = ref<MoveDlg | null>(null);
const confirmDlg = ref<ConfirmDlg | null>(null);

/** Пока модалка открыта — прячем скролл сайдбара (native scrollbar иначе поверх fixed). */
const modalOpen = computed(
  () => Boolean(nameDlg.value || moveDlg.value || confirmDlg.value),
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

function isOpen(id: string): boolean {
  return openFolders.value[id] !== false;
}

function toggleFolder(id: string): void {
  openFolders.value = { ...openFolders.value, [id]: !isOpen(id) };
  selectedDocId.value = null;
}

function selectDoc(id: string): void {
  selectedDocId.value = selectedDocId.value === id ? null : id;
}

const nameTitle = computed(() => {
  const d = nameDlg.value;
  if (!d) return "";
  if (d.kind === "rename-doc") return "Имя карты";
  if (d.kind === "rename-folder") return "Имя папки";
  return "Новая папка";
});

const nameInitial = computed(() => {
  const d = nameDlg.value;
  if (!d) return "";
  if (d.kind === "rename-doc") return d.doc.title;
  if (d.kind === "rename-folder") return d.folder.name;
  return "Новая папка";
});

const nameHint = computed(() =>
  nameDlg.value?.kind === "rename-doc" ? "Имя должно быть уникальным" : "Название",
);

const moveTitle = computed(() => {
  const d = moveDlg.value;
  if (!d) return "";
  if (d.kind === "move-doc") return `Куда перенести «${d.doc.title}»?`;
  return `Родитель для «${d.folder.name}»?`;
});

const moveOptions = computed(() => {
  const d = moveDlg.value;
  if (!d) return [] as { id: string; name: string }[];
  if (d.kind === "move-doc") {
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
  return d.folder.parentId ?? null;
});

const confirmTitle = computed(() =>
  confirmDlg.value?.kind === "delete-folder" ? "Удалить папку?" : "Удалить карту?",
);

const confirmMessage = computed(() => {
  const d = confirmDlg.value;
  if (!d) return "";
  if (d.kind === "delete-doc") return `Карта «${d.doc.title}» будет удалена без возможности восстановления.`;
  return `Папка «${d.folder.name}» будет удалена. Карты останутся у родителя.`;
});

function onNameSave(name: string): void {
  const d = nameDlg.value;
  nameDlg.value = null;
  if (!d) return;
  if (d.kind === "rename-doc") emit("renameDoc", d.doc.id, name);
  else if (d.kind === "rename-folder") emit("renameFolder", d.folder.id, name);
  else emit("addFolder", d.parentId, name);
}

function onMoveSave(folderId: string | null): void {
  const d = moveDlg.value;
  moveDlg.value = null;
  if (!d) return;
  if (d.kind === "move-doc") emit("moveDoc", d.doc.id, folderId);
  else emit("moveFolder", d.folder.id, folderId);
}

function onConfirm(): void {
  const d = confirmDlg.value;
  if (!d) return;
  if (d.kind === "delete-doc") {
    emit("deleteDoc", d.doc.id);
    if (selectedDocId.value === d.doc.id) selectedDocId.value = null;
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
        @click="nameDlg = { kind: 'create-folder', parentId: null }"
      >
        + папка
      </button>
    </div>

    <div class="library-tree" role="tree" aria-label="Библиотека карт">
      <LibraryFolderNode
        v-for="node in tree"
        :key="node.folder.id"
        :node="node"
        :active-doc-id="activeDocId"
        :selected-doc-id="selectedDocId"
        :depth="0"
        :is-open="isOpen"
        @toggle="toggleFolder"
        @select-doc="selectDoc"
        @open-doc="emit('openDoc', $event)"
        @add-folder="nameDlg = { kind: 'create-folder', parentId: $event }"
        @rename-folder="nameDlg = { kind: 'rename-folder', folder: $event }"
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
        :class="{ on: d.id === activeDocId, selected: d.id === selectedDocId }"
        :aria-selected="d.id === selectedDocId"
      >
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
    <p class="hint">Тап по карте — действия; ↗ открыть, × удалить.</p>

    <NameDialog
      :open="Boolean(nameDlg)"
      :title="nameTitle"
      :label="nameHint"
      :initial="nameInitial"
      :confirm-label="nameDlg?.kind === 'create-folder' ? 'Создать' : 'Сохранить'"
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
