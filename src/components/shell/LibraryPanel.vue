<script setup lang="ts">
/**
 * Дерево библиотеки: папки/подпапки, карты, значок презентации.
 */
import { ref } from "vue";
import LibraryFolderNode from "@/components/shell/LibraryFolderNode.vue";
import type { LibraryFolder, LibraryTreeNode } from "@/core/library/folders";
import type { DocListItem } from "@/data/idb/store";

const props = defineProps<{
  tree: LibraryTreeNode[];
  rootMaps: DocListItem[];
  folders: LibraryFolder[];
  activeDocId: string | null;
}>();

const emit = defineEmits<{
  openDoc: [id: string];
  addFolder: [parentId: string | null];
  renameFolder: [id: string, name: string];
  deleteFolder: [id: string];
  moveFolder: [id: string, parentId: string | null];
  moveDoc: [docId: string, folderId: string | null];
  renameDoc: [docId: string, title: string];
}>();

const openFolders = ref<Record<string, boolean>>({});

function isOpen(id: string): boolean {
  return openFolders.value[id] !== false;
}

function toggleFolder(id: string): void {
  openFolders.value = { ...openFolders.value, [id]: !isOpen(id) };
}

function askName(message: string, initial: string): string | null {
  const raw = window.prompt(message, initial);
  if (raw === null) return null;
  const next = raw.trim();
  return next || null;
}

function onRenameFolder(folder: LibraryFolder): void {
  const name = askName("Имя папки", folder.name);
  if (name) emit("renameFolder", folder.id, name);
}

function onRenameDoc(doc: DocListItem): void {
  const name = askName("Имя карты (должно быть уникальным)", doc.title);
  if (name) emit("renameDoc", doc.id, name);
}

function onMoveDoc(doc: DocListItem): void {
  const hint = props.folders.map((f, i) => `${i + 1}: ${f.name}`).join("\n");
  const raw = window.prompt(
    `Куда перенести «${doc.title}»?\n0 — корень\n${hint || "(папок нет)"}`,
    "0",
  );
  if (raw === null) return;
  const n = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(n) || n < 0 || n > props.folders.length) return;
  emit("moveDoc", doc.id, n === 0 ? null : props.folders[n - 1]!.id);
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
        @click="emit('addFolder', null)"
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
        :depth="0"
        :is-open="isOpen"
        @toggle="toggleFolder"
        @open-doc="emit('openDoc', $event)"
        @add-folder="emit('addFolder', $event)"
        @rename-folder="onRenameFolder"
        @delete-folder="emit('deleteFolder', $event)"
        @move-folder="onMoveFolder"
        @rename-doc="onRenameDoc"
        @move-doc="onMoveDoc"
      />

      <button
        v-for="d in rootMaps"
        :key="d.id"
        type="button"
        class="doc lib-doc"
        role="treeitem"
        :class="{ on: d.id === activeDocId }"
        :data-testid="`library-doc-${d.id}`"
        @click="emit('openDoc', d.id)"
        @dblclick="onRenameDoc(d)"
        @contextmenu.prevent="onMoveDoc(d)"
      >
        <span class="doc-title">{{ d.title }}</span>
        <span v-if="d.hasPresentation" class="pres-badge" title="Есть треки презентации" aria-label="Презентация">▶</span>
      </button>
    </div>
    <p class="hint">Двойной клик — переименовать, ПКМ — перенести.</p>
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
  overflow: auto;
}
.lib-doc {
  display: flex;
  align-items: center;
  gap: 6px;
  justify-content: space-between;
  width: 100%;
  border: none;
  background: transparent;
  color: var(--ui-ink);
  font: var(--ui-text-sm) / 1.3 var(--ui-font);
  text-align: left;
  cursor: pointer;
  padding: 4px 6px;
  border-radius: var(--ui-r-sm);
}
.lib-doc:hover {
  background: var(--ui-surface-2);
}
.lib-doc.on {
  background: var(--ui-accent-soft);
  color: var(--ui-accent);
}
.doc-title {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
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
