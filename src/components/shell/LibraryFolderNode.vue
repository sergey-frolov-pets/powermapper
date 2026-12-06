<script setup lang="ts">
import type { LibraryFolder, LibraryTreeNode } from "@/core/library/folders";
import type { DocListItem } from "@/data/idb/store";
import LibraryFolderNode from "@/components/shell/LibraryFolderNode.vue";

defineProps<{
  node: LibraryTreeNode;
  activeDocId: string | null;
  selectedIds: readonly string[];
  depth: number;
  isOpen: (id: string) => boolean;
}>();

const emit = defineEmits<{
  toggle: [id: string];
  openDoc: [id: string];
  toggleDoc: [id: string];
  addFolder: [parentId: string];
  renameFolder: [folder: LibraryFolder];
  deleteFolder: [id: string];
  moveFolder: [folder: LibraryFolder];
  renameDoc: [doc: DocListItem];
  moveDoc: [doc: DocListItem];
  deleteDoc: [doc: DocListItem];
}>();
</script>

<template>
  <div class="folder-block" role="treeitem" :aria-expanded="isOpen(node.folder.id)">
    <div class="folder-row" :style="{ paddingLeft: `${depth * 10}px` }">
      <button
        type="button"
        class="folder-toggle"
        :aria-label="isOpen(node.folder.id) ? 'Свернуть' : 'Развернуть'"
        @click="emit('toggle', node.folder.id)"
      >
        {{ isOpen(node.folder.id) ? "▾" : "▸" }}
      </button>
      <button
        type="button"
        class="folder-name"
        @click="emit('toggle', node.folder.id)"
        @dblclick="emit('renameFolder', node.folder)"
      >
        <span class="folder-ico" aria-hidden="true">📁</span>
        <span>{{ node.folder.name }}</span>
      </button>
      <div class="folder-acts">
        <button type="button" class="act" title="Подпапка" @click.stop="emit('addFolder', node.folder.id)">+</button>
        <button type="button" class="act" title="Переименовать" @click.stop="emit('renameFolder', node.folder)">✎</button>
        <button type="button" class="act" title="Перенести" @click.stop="emit('moveFolder', node.folder)">↕</button>
        <button type="button" class="act danger" title="Удалить папку" @click.stop="emit('deleteFolder', node.folder.id)">×</button>
      </div>
    </div>
    <div v-if="isOpen(node.folder.id)" class="folder-body" role="group">
      <LibraryFolderNode
        v-for="child in node.children"
        :key="child.folder.id"
        :node="child"
        :active-doc-id="activeDocId"
        :selected-ids="selectedIds"
        :depth="depth + 1"
        :is-open="isOpen"
        @toggle="emit('toggle', $event)"
        @open-doc="emit('openDoc', $event)"
        @toggle-doc="emit('toggleDoc', $event)"
        @add-folder="emit('addFolder', $event)"
        @rename-folder="emit('renameFolder', $event)"
        @delete-folder="emit('deleteFolder', $event)"
        @move-folder="emit('moveFolder', $event)"
        @rename-doc="emit('renameDoc', $event)"
        @move-doc="emit('moveDoc', $event)"
        @delete-doc="emit('deleteDoc', $event)"
      />
      <div
        v-for="d in node.docs"
        :key="d.id"
        class="doc lib-doc"
        :class="{ on: d.id === activeDocId, selected: selectedIds.includes(d.id) }"
        :style="{ paddingLeft: `${(depth + 1) * 10 + 6}px` }"
      >
        <label class="doc-check" :title="selectedIds.includes(d.id) ? 'Снять' : 'Выделить'">
          <input
            type="checkbox"
            :checked="selectedIds.includes(d.id)"
            :aria-label="`Выделить «${d.title}»`"
            @click.stop
            @change="emit('toggleDoc', d.id)"
          />
        </label>
        <button
          type="button"
          class="doc-open"
          @click="emit('openDoc', d.id)"
          @dblclick="emit('renameDoc', d)"
        >
          <span class="doc-title">{{ d.title }}</span>
          <span v-if="d.hasPresentation" class="pres-badge" title="Есть треки презентации">▶</span>
        </button>
        <div class="doc-acts">
          <button type="button" class="act" title="Перенести" @click.stop="emit('moveDoc', d)">↕</button>
          <button type="button" class="act danger" title="Удалить" @click.stop="emit('deleteDoc', d)">×</button>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.folder-row {
  display: flex;
  align-items: center;
  gap: 2px;
  min-height: 26px;
}
.folder-toggle {
  flex: none;
  width: 18px;
  height: 22px;
  border: none;
  background: transparent;
  color: var(--ui-ink-3);
  cursor: pointer;
  padding: 0;
}
.folder-name {
  flex: 1;
  min-width: 0;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: none;
  background: transparent;
  color: var(--ui-ink);
  font: 500 var(--ui-text-sm) / 1.2 var(--ui-font);
  text-align: left;
  cursor: pointer;
  padding: 2px 0;
  overflow: hidden;
}
.folder-name span:last-child {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.folder-ico {
  flex: none;
  font-size: 11px;
}
.folder-acts,
.doc-acts {
  display: none;
  gap: 1px;
  flex: none;
}
.folder-row:hover .folder-acts,
.folder-row:focus-within .folder-acts,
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
.lib-doc {
  display: flex;
  align-items: center;
  gap: 4px;
  width: 100%;
  color: var(--ui-ink);
  font: var(--ui-text-sm) / 1.3 var(--ui-font);
  padding: 2px 4px 2px 0;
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
</style>
