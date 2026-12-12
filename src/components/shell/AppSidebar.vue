<script setup lang="ts">
import { useAppLocale } from "@/composables/useAppLocale";
import { tt } from "@/constants/tooltipMessages";
import ActionIcon from "@/components/icons/ActionIcon.vue";
import LinkStylesEditor from "@/components/LinkStylesEditor.vue";
import LibraryPanel from "@/components/shell/LibraryPanel.vue";
import SidebarIconButton from "@/components/shell/SidebarIconButton.vue";
import SidebarMenu from "@/components/shell/SidebarMenu.vue";
import ExportSizeControls from "@/components/shell/ExportSizeControls.vue";
import { CARD_VIEWS, type CardView } from "@/core/layout";
import type { FolderSavePayload } from "@/composables/useLibraryTree";
import type { LibraryFolder, LibraryTreeNode } from "@/core/library/folders";
import type { LinkStyleDef, PowerMapDoc } from "@/core/model/doc";
import { THEME_NAMES, type ThemeName } from "@/core/theme";
import type { SaveState } from "@/composables/useDocumentSession";
import type { ImageSize } from "@/composables/useImageSize";
import type { SnapshotListItem } from "@/composables/useLibraryBackup";
import type { DocListItem } from "@/data/idb/store";

defineProps<{
  doc: PowerMapDoc | null;
  docs: DocListItem[];
  libraryTree: LibraryTreeNode[];
  libraryRootMaps: DocListItem[];
  libraryFolders: LibraryFolder[];
  unlockedFolderIds: readonly string[];
  unlockFolder: (id: string, password: string) => Promise<boolean>;
  snapshots: SnapshotListItem[];
  theme: ThemeName;
  cardView: CardView;
  saveState: SaveState;
  canUndo: boolean;
  canRedo: boolean;
  undoLabel: string | null;
  redoLabel: string | null;
  undoTitle: string;
  redoTitle: string;
  pinnedNow: number;
  presentOpen: boolean;
  hasPresentationTracks: boolean;
  shortcuts: { id: string; combo: string; label: string }[];
  appVersion: string;
  appVersionTitle: string;
  showInstall: boolean;
  iosTipOpen: boolean;
  activeSize: ImageSize;
  sizeCustom: boolean;
  sizeLock: boolean;
  sizeTransparent: boolean;
}>();

const emit = defineEmits<{
  sidebarAct: [e: MouseEvent];
  closeDrawer: [];
  startNew: [];
  toggleImport: [];
  openExcel: [];
  openPhotos: [];
  downloadSvg: [];
  downloadPng: [];
  exportSizeWidth: [value: number];
  exportSizeHeight: [value: number];
  exportSizeLock: [value: boolean];
  exportSizeTransparent: [value: boolean];
  exportSizeReset: [];
  present: [];
  presentEdit: [];
  presentStop: [];
  presentExportGif: [];
  presentExportHtml: [];
  presentRebuild: [];
  saveMmd: [];
  saveJson: [];
  openJson: [];
  backupZip: [];
  restoreZip: [];
  snapshot: [];
  restoreSnapshot: [id: string];
  undo: [];
  redo: [];
  "update:theme": [name: ThemeName];
  "update:cardView": [view: CardView];
  toggleComms: [];
  toggleLegend: [];
  openStripBuilder: [];
  openMapProps: [];
  addLinkType: [];
  patchLinkType: [name: string, patch: Partial<LinkStyleDef>];
  deleteLinkType: [name: string];
  relayout: [keepPins: boolean];
  openDoc: [id: string];
  saveFolder: [payload: FolderSavePayload];
  deleteFolder: [id: string];
  moveFolder: [id: string, parentId: string | null];
  moveDoc: [docId: string, folderId: string | null];
  moveDocs: [docIds: string[], folderId: string | null];
  renameDoc: [docId: string, title: string];
  deleteDoc: [docId: string];
  deleteDocs: [docIds: string[]];
  installPwa: [];
  dismissIosTip: [];
}>();

const { locale } = useAppLocale();
function ttT(key: string): string {
  return tt(key, locale.value);
}

function formatSnap(ts: number): string {
  try {
    return new Date(ts).toLocaleString("ru-RU", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return String(ts);
  }
}
</script>

<template>
  <aside class="sidebar" @click="emit('sidebarAct', $event)">
    <header class="brand">
      <span class="logo" aria-hidden="true">PM</span>
      <div class="brand-text">
        <p class="brand-name">PowerMap Studio</p>
        <h1 class="map-title">
          <template v-if="doc">{{ doc.meta.title || "Карта" }}</template>
          <template v-else>Карта не открыта</template>
        </h1>
        <p v-if="doc" class="brand-sub">
          {{ doc.people.length }} чел. · {{ doc.relations.length }} связей
          <span
            v-if="hasPresentationTracks"
            class="pres-dot"
            :title="ttT('sidebar.hasTracks')"
            :aria-label="ttT('sidebar.hasTracks')"
          >▶</span>
          <span
            class="save-dot"
            :data-state="saveState"
            :title="saveState === 'saved' ? ttT('sidebar.saveState.saved') : saveState === 'saving' ? ttT('sidebar.saveState.saving') : ttT('sidebar.saveState.auto')"
          />
        </p>
      </div>
      <button type="button" class="drawer-close" :aria-label="ttT('sidebar.closeMenu')" @click="emit('closeDrawer')">
        <ActionIcon name="close" />
      </button>
    </header>

    <!-- Primary: карта и обмен файлами -->
    <section class="panel">
      <h2 class="panel-title">Карта</h2>
      <div class="icon-row" role="toolbar" aria-label="Карта">
        <SidebarIconButton
          primary
          name="file-plus"
          :label="ttT('sidebar.newMap')"
          test-id="new-map"
          @click="emit('startNew')"
        />
        <SidebarMenu icon="import" :label="ttT('sidebar.import')" :title="ttT('sidebar.import')" test-id="menu-import">
          <template #default="{ close }">
            <div class="menu-icons" role="menu">
              <SidebarIconButton name="file-code" :label="ttT('sidebar.import.mermaid')" @click="emit('toggleImport'); close()" />
              <SidebarIconButton name="sheet" :label="ttT('sidebar.import.excel')" test-id="open-excel" @click="emit('openExcel'); close()" />
              <SidebarIconButton name="image" :label="ttT('sidebar.import.photos')" test-id="open-photos" @click="emit('openPhotos'); close()" />
              <SidebarIconButton name="code" :label="ttT('sidebar.import.json')" test-id="open-json" @click="emit('openJson'); close()" />
              <SidebarIconButton name="archive" :label="ttT('sidebar.import.zip')" test-id="restore-zip" @click="emit('restoreZip'); close()" />
            </div>
          </template>
        </SidebarMenu>
        <SidebarMenu icon="export" :label="ttT('sidebar.export')" :title="ttT('sidebar.export')" :disabled="!doc" test-id="menu-export">
          <template #default="{ close }">
            <ExportSizeControls
              :active-size="activeSize"
              :is-custom="sizeCustom"
              :lock="sizeLock"
              :transparent="sizeTransparent"
              data-testid="export-size"
              @set-width="emit('exportSizeWidth', $event)"
              @set-height="emit('exportSizeHeight', $event)"
              @set-lock="emit('exportSizeLock', $event)"
              @set-transparent="emit('exportSizeTransparent', $event)"
              @reset="emit('exportSizeReset')"
            />
            <div class="menu-icons" role="menu">
              <SidebarIconButton name="file-image" :label="ttT('sidebar.export.svg')" :disabled="!doc" @click="emit('downloadSvg'); close()" />
              <SidebarIconButton name="image-down" :label="ttT('sidebar.export.png')" test-id="download-png" :disabled="!doc" @click="emit('downloadPng'); close()" />
              <SidebarIconButton name="file-text" :label="ttT('sidebar.export.mmd')" test-id="save-mmd" :disabled="!doc" @click="emit('saveMmd'); close()" />
              <SidebarIconButton name="code" :label="ttT('sidebar.export.json')" test-id="save-json" :disabled="!doc" @click="emit('saveJson'); close()" />
              <SidebarIconButton name="archive" :label="ttT('sidebar.export.zip')" test-id="backup-zip" @click="emit('backupZip'); close()" />
              <SidebarIconButton name="camera" :label="ttT('sidebar.export.snapshot')" test-id="save-snapshot" :disabled="!doc" @click="emit('snapshot'); close()" />
            </div>
          </template>
        </SidebarMenu>
        <SidebarIconButton
          v-if="doc"
          name="undo"
          :label="undoTitle || ttT('sidebar.undo')"
          :disabled="!canUndo"
          @click="emit('undo')"
        />
        <SidebarIconButton
          v-if="doc"
          name="redo"
          :label="redoTitle || ttT('sidebar.redo')"
          :disabled="!canRedo"
          @click="emit('redo')"
        />
      </div>
    </section>

    <!-- Library: folders / unique names -->
    <LibraryPanel
      :tree="libraryTree"
      :root-maps="libraryRootMaps"
      :folders="libraryFolders"
      :active-doc-id="doc?.meta.id ?? null"
      :unlocked-folder-ids="unlockedFolderIds"
      :unlock-folder="unlockFolder"
      @open-doc="emit('openDoc', $event)"
      @save-folder="emit('saveFolder', $event)"
      @delete-folder="emit('deleteFolder', $event)"
      @move-folder="(id, parentId) => emit('moveFolder', id, parentId)"
      @move-doc="(docId, folderId) => emit('moveDoc', docId, folderId)"
      @move-docs="(docIds, folderId) => emit('moveDocs', docIds, folderId)"
      @rename-doc="(docId, title) => emit('renameDoc', docId, title)"
      @delete-doc="emit('deleteDoc', $event)"
      @delete-docs="emit('deleteDocs', $event)"
    />

    <!-- Presentation: own zone, not mixed with file export -->
    <section v-if="doc" class="panel panel-present">
      <h2 class="panel-title">Презентация</h2>
      <div class="icon-row" role="toolbar" aria-label="Презентация">
        <SidebarIconButton
          :primary="!presentOpen"
          :pressed="presentOpen"
          :name="presentOpen ? 'stop' : 'play'"
          :label="presentOpen ? ttT('sidebar.presentStop') : ttT('sidebar.presentStart')"
          test-id="open-present"
          @click="presentOpen ? emit('presentStop') : emit('present')"
        />
        <SidebarIconButton
          name="edit"
          :label="ttT('sidebar.presentEdit')"
          :disabled="!doc"
          test-id="present-edit"
          @click="emit('presentEdit')"
        />
        <SidebarIconButton
          name="rotate"
          :label="ttT('sidebar.presentRebuild')"
          test-id="present-rebuild"
          @click="emit('presentRebuild')"
        />
        <SidebarIconButton
          name="film"
          :label="ttT('sidebar.presentGif')"
          test-id="present-gif"
          :disabled="!hasPresentationTracks"
          @click="emit('presentExportGif')"
        />
        <SidebarIconButton
          name="file-code"
          :label="ttT('sidebar.presentHtml')"
          test-id="present-html"
          :disabled="!hasPresentationTracks"
          @click="emit('presentExportHtml')"
        />
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">Вид</h2>
      <div class="field">
        <span class="field-label">Тема</span>
        <div class="icon-row" role="group" aria-label="Тема холста">
          <SidebarIconButton
            v-for="name in THEME_NAMES"
            :key="name"
            :name="name === 'light' ? 'sun' : name === 'dark' ? 'moon' : 'contrast'"
            :pressed="theme === name"
            :label="name === 'light' ? ttT('sidebar.theme.light') : name === 'dark' ? ttT('sidebar.theme.dark') : ttT('sidebar.theme.mono')"
            :test-id="`sidebar-theme-${name}`"
            @click="emit('update:theme', name)"
          />
        </div>
      </div>
      <div class="field">
        <span class="field-label">Карточки</span>
        <div class="icon-row" role="group" aria-label="Вид карточек">
          <SidebarIconButton
            v-for="v in CARD_VIEWS"
            :key="v"
            :name="v === 'full' ? 'id-card' : 'rows'"
            :pressed="cardView === v"
            :label="v === 'full' ? ttT('sidebar.viewFull') : ttT('sidebar.viewCompact')"
            :test-id="`sidebar-cards-${v}`"
            @click="emit('update:cardView', v)"
          />
        </div>
      </div>
      <div v-if="doc" class="icon-row">
        <SidebarIconButton
          v-if="cardView === 'full'"
          name="list"
          :pressed="doc.legend.on"
          :label="doc.legend.on ? ttT('sidebar.legend.hide') : ttT('sidebar.legend.show')"
          test-id="toggle-legend"
          @click="emit('toggleLegend')"
        />
        <SidebarIconButton
          name="table-paste"
          :pressed="doc.comms"
          :label="doc.comms ? ttT('sidebar.comms.hide') : ttT('sidebar.comms.show')"
          test-id="toggle-comms"
          @click="emit('toggleComms')"
        />
      </div>
    </section>

    <section v-if="doc" class="panel">
      <h2 class="panel-title">Инструменты</h2>
      <div class="icon-row" role="toolbar" aria-label="Инструменты">
        <SidebarIconButton
          name="center-line"
          :label="ttT('sidebar.align')"
          test-id="sidebar-align"
          @click="emit('relayout', true)"
        />
        <SidebarIconButton
          name="layout"
          :label="ttT('sidebar.relayout')"
          test-id="sidebar-relayout"
          @click="emit('relayout', false)"
        />
        <SidebarIconButton
          name="settings"
          :label="ttT('sidebar.mapProps')"
          test-id="open-map-props"
          @click="emit('openMapProps')"
        />
        <SidebarIconButton
          name="builder"
          :label="ttT('sidebar.chips')"
          test-id="open-strip-builder"
          @click="emit('openStripBuilder')"
        />
      </div>
      <LinkStylesEditor
        :doc="doc"
        @add="emit('addLinkType')"
        @update="(name, patch) => emit('patchLinkType', name, patch)"
        @remove="emit('deleteLinkType', $event)"
      />
    </section>

    <section v-if="doc && snapshots.length" class="panel">
      <h2 class="panel-title">Снапшоты</h2>
      <div class="doc-list">
        <button
          v-for="s in snapshots"
          :key="s.id"
          type="button"
          class="doc snap-btn"
          :title="ttT('sidebar.snap.restore')"
          :aria-label="`${ttT('sidebar.snap.restore')}: ${formatSnap(s.createdAt)} ${s.label}`"
          @click="emit('restoreSnapshot', s.id)"
        >
          <ActionIcon name="history" size="sm" />
          <span>{{ formatSnap(s.createdAt) }} · {{ s.label }}</span>
        </button>
      </div>
    </section>

    <div class="sidebar-foot">
      <div v-if="showInstall" class="icon-row">
        <SidebarIconButton
          name="smartphone"
          :label="ttT('sidebar.install')"
          extra-class="btn-install"
          test-id="install-pwa"
          @click="emit('installPwa')"
        />
      </div>
      <p v-if="iosTipOpen" class="ios-tip" role="status">
        На iPhone/iPad: «Поделиться» → «На экран „Домой“».
        <SidebarIconButton
          name="check"
          size="sm"
          :label="ttT('sidebar.dismissTip')"
          @click="emit('dismissIosTip')"
        />
      </p>
      <details class="shortcuts">
        <summary>Горячие клавиши</summary>
        <dl>
          <template v-for="sc in shortcuts" :key="sc.id">
            <dt>{{ sc.combo }}</dt>
            <dd>{{ sc.label }}</dd>
          </template>
        </dl>
      </details>
      <p class="app-ver-line" :title="appVersionTitle">{{ appVersion }}</p>
    </div>
  </aside>
</template>
