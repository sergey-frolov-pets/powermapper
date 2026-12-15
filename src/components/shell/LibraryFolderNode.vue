<script setup lang="ts">
import { folderHasPassword } from "@/core/library/folder-password";
import type { LibraryFolder, LibraryTreeNode } from "@/core/library/folders";
import type { DocListItem } from "@/data/idb/store";
import { useAppLocale } from "@/composables/useAppLocale";
import { tt } from "@/constants/tooltipMessages";
import ActionIcon from "@/components/icons/ActionIcon.vue";
import SidebarIconButton from "@/components/shell/SidebarIconButton.vue";
import LibraryFolderNode from "@/components/shell/LibraryFolderNode.vue";

const { locale } = useAppLocale();
function tip(key: string, vars?: Record<string, string | number>): string {
  return tt(key, locale.value, vars);
}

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
  duplicateFolder: [folder: LibraryFolder];
  duplicateDoc: [doc: DocListItem];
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
        :aria-label="isOpen(node.folder.id) ? tip('sidebar.lib.collapse') : tip('sidebar.lib.expand')"
        @click="emit('toggle', node.folder.id)"
      >
        <ActionIcon :name="isOpen(node.folder.id) ? 'chevron-down' : 'chevron-right'" size="sm" />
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
          :title="hasPassword(node.folder) ? (locked(node.folder) ? tip('sidebar.lib.locked') : tip('sidebar.lib.passwordSet')) : undefined"
        >
          <ActionIcon
            :name="hasPassword(node.folder) ? (locked(node.folder) ? 'lock' : 'lock-open') : 'folder'"
            size="sm"
          />
        </span>
        <span>{{ node.folder.name }}</span>
      </button>
      <div class="folder-acts">
        <SidebarIconButton name="folder-plus" size="sm" extra-class="act" :label="tip('sidebar.lib.subfolder')" @click.stop="emit('addFolder', node.folder.id)" />
        <SidebarIconButton name="settings" size="sm" extra-class="act" :label="tip('sidebar.lib.props')" @click.stop="emit('editFolder', node.folder)" />
        <SidebarIconButton name="copy" size="sm" extra-class="act" :label="tip('sidebar.lib.duplicate')" test-id="library-folder-duplicate" @click.stop="emit('duplicateFolder', node.folder)" />
        <SidebarIconButton name="folder-input" size="sm" extra-class="act" :label="tip('sidebar.lib.moveOne')" @click.stop="emit('moveFolder', node.folder)" />
        <SidebarIconButton name="trash" size="sm" danger extra-class="act" :label="tip('sidebar.lib.deleteFolder')" @click.stop="emit('deleteFolder', node.folder)" />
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
        @duplicate-folder="emit('duplicateFolder', $event)"
        @duplicate-doc="emit('duplicateDoc', $event)"
        @rename-doc="emit('renameDoc', $event)"
        @move-doc="emit('moveDoc', $event)"
        @delete-doc="emit('deleteDoc', $event)"
      />
      <div
        v-for="d in node.docs"
        :key="d.id"
        class="lib-doc"
        :class="{
          on: d.id === activeDocId,
          selected: d.id === selectedDocId || selectedIds.includes(d.id),
          checked: selectedIds.includes(d.id),
        }"
        role="treeitem"
        :aria-selected="d.id === selectedDocId || selectedIds.includes(d.id)"
      >
        <label class="doc-check" :title="selectedIds.includes(d.id) ? tip('sidebar.lib.deselect') : tip('sidebar.lib.select')">
          <input
            type="checkbox"
            :checked="selectedIds.includes(d.id)"
            :aria-label="tip('sidebar.lib.selectNamed', { title: d.title })"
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
          <span v-if="d.hasPresentation" class="pres-badge" :title="tip('sidebar.hasTracks')">▶</span>
        </button>
        <div class="doc-acts">
          <SidebarIconButton
            name="open-link"
            size="sm"
            extra-class="act"
            data-close-drawer
            :label="tip('sidebar.lib.open')"
            test-id="library-doc-open"
            @click.stop="emit('openDoc', d.id)"
          />
          <SidebarIconButton name="copy" size="sm" extra-class="act" :label="tip('sidebar.lib.duplicate')" test-id="library-doc-duplicate" @click.stop="emit('duplicateDoc', d)" />
          <SidebarIconButton name="pencil" size="sm" extra-class="act" :label="tip('sidebar.lib.rename')" @click.stop="emit('renameDoc', d)" />
          <SidebarIconButton name="folder-input" size="sm" extra-class="act" :label="tip('sidebar.lib.moveOne')" @click.stop="emit('moveDoc', d)" />
          <SidebarIconButton
            name="trash"
            size="sm"
            danger
            extra-class="act"
            :label="tip('sidebar.lib.deleteMap')"
            test-id="library-doc-delete"
            @click.stop="emit('deleteDoc', d)"
          />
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
  min-height: 28px;
  max-width: 100%;
  min-width: 0;
}
.folder-toggle {
  flex: none;
  width: 20px;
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
.locked-hint {
  margin: 0 0 4px;
  padding-left: 18px;
  font-size: 10px;
  color: var(--ui-ink-3);
}
</style>
