<script setup lang="ts">
import { folderHasPassword } from "@/core/library/folder-password";
import type { LibraryFolder, LibraryTreeNode } from "@/core/library/folders";
import type { DocListItem } from "@/data/idb/store";
import LibraryFolderNode from "@/components/shell/LibraryFolderNode.vue";

const props = defineProps<{
  node: LibraryTreeNode;
  activeDocId: string | null;
  selectedDocId: string | null;
  selectedIds: readonly string[];
  unlockedFolderIds: readonly string[];
  depth: number;
  isOpen: (id: string) => boolean;
}>();

const emit = defineEmits<{
  toggle: [id: string];
  selectDoc: [id: string];
  toggleDoc: [id: string];
  openDoc: [id: string];
  addFolder: [parentId: string];
  editFolder: [folder: LibraryFolder];
  deleteFolder: [folder: LibraryFolder];
  moveFolder: [folder: LibraryFolder];
  renameDoc: [doc: DocListItem];
  moveDoc: [doc: DocListItem];
  deleteDoc: [doc: DocListItem];
}>();

function hasPassword(folder: LibraryFolder): boolean {
  return folderHasPassword(folder);
}

function locked(folder: LibraryFolder): boolean {
  return hasPassword(folder) && !props.unlockedFolderIds.includes(folder.id);
}
</script>

<template>
  <div class="folder-block" role="treeitem" :aria-expanded="isOpen(node.folder.id)">
    <div class="folder-row">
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
        @dblclick="emit('editFolder', node.folder)"
      >
        <span
          class="folder-ico"
          aria-hidden="true"
          :title="hasPassword(node.folder) ? (locked(node.folder) ? 'Закрыта паролем' : 'Пароль задан') : undefined"
        >{{ hasPassword(node.folder) ? "🔒" : "📁" }}</span>
        <span>{{ node.folder.name }}</span>
      </button>
      <div class="folder-acts">
        <button type="button" class="act" title="Подпапка" @click.stop="emit('addFolder', node.folder.id)">+</button>
        <button type="button" class="act" title="Свойства" @click.stop="emit('editFolder', node.folder)">✎</button>
        <button type="button" class="act" title="Перенести" @click.stop="emit('moveFolder', node.folder)">↕</button>
        <button type="button" class="act danger" title="Удалить папку" @click.stop="emit('deleteFolder', node.folder)">×</button>
      </div>
    </div>
    <!-- Один небольшой сдвиг на уровень: дети ближе к строке названия папки -->
    <div v-if="isOpen(node.folder.id) && !locked(node.folder)" class="folder-body" role="group">
      <LibraryFolderNode
        v-for="child in node.children"
        :key="child.folder.id"
        :node="child"
        :active-doc-id="activeDocId"
        :selected-doc-id="selectedDocId"
        :selected-ids="selectedIds"
        :unlocked-folder-ids="unlockedFolderIds"
        :depth="depth + 1"
        :is-open="isOpen"
        @toggle="emit('toggle', $event)"
        @select-doc="emit('selectDoc', $event)"
        @toggle-doc="emit('toggleDoc', $event)"
        @open-doc="emit('openDoc', $event)"
        @add-folder="emit('addFolder', $event)"
        @edit-folder="emit('editFolder', $event)"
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
        :class="{
          on: d.id === activeDocId,
          selected: d.id === selectedDocId || selectedIds.includes(d.id),
          checked: selectedIds.includes(d.id),
        }"
        role="treeitem"
        :aria-selected="d.id === selectedDocId || selectedIds.includes(d.id)"
      >
        <label class="doc-check" :title="selectedIds.includes(d.id) ? 'Снять' : 'Выделить'">
          <input
            type="checkbox"
            :checked="selectedIds.includes(d.id)"
            :aria-label="`Выделить «${d.title}»`"
            :data-testid="`library-select-${d.id}`"
            @click.stop
            @change="emit('toggleDoc', d.id)"
          />
        </label>
        <button
          type="button"
          class="doc-name"
          :data-testid="`library-doc-${d.id}`"
          @click="emit('selectDoc', d.id)"
          @dblclick="emit('openDoc', d.id)"
        >
          <span class="doc-title">{{ d.title }}</span>
          <span v-if="d.hasPresentation" class="pres-badge" title="Есть треки презентации">▶</span>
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
          <button type="button" class="act" title="Переименовать" @click.stop="emit('renameDoc', d)">✎</button>
          <button type="button" class="act" title="Перенести" @click.stop="emit('moveDoc', d)">↕</button>
          <button
            type="button"
            class="act danger"
            title="Удалить"
            data-testid="library-doc-delete"
            @click.stop="emit('deleteDoc', d)"
          >
            ×
          </button>
        </div>
      </div>
    </div>
    <p
      v-else-if="isOpen(node.folder.id) && locked(node.folder)"
      class="locked-hint"
    >
      Введите пароль, чтобы открыть
    </p>
  </div>
</template>

<style scoped>
.folder-row {
  display: flex;
  align-items: center;
  gap: 2px;
  min-height: 22px;
  max-width: 100%;
  min-width: 0;
}
.folder-body {
  /* Под названием: чуть правее шеврона, без лишнего depth*10 */
  padding-left: 14px;
  margin-top: 0;
  display: flex;
  flex-direction: column;
  gap: 0;
}
.folder-toggle {
  flex: none;
  width: 16px;
  height: 20px;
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
  max-width: 100%;
  min-width: 0;
  box-sizing: border-box;
  color: var(--ui-ink);
  padding: 1px 4px 1px 0;
  border-radius: var(--ui-r-sm);
  min-height: 22px;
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
.locked-hint {
  margin: 0 0 4px;
  padding-left: 18px;
  font-size: 10px;
  color: var(--ui-ink-3);
}
</style>
