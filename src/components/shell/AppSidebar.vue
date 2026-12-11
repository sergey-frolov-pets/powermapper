<script setup lang="ts">
import { useAppLocale } from "@/composables/useAppLocale";
import { tt } from "@/constants/tooltipMessages";
import LinkStylesEditor from "@/components/LinkStylesEditor.vue";
import LibraryPanel from "@/components/shell/LibraryPanel.vue";
import SidebarMenu from "@/components/shell/SidebarMenu.vue";
import ExportSizeControls from "@/components/shell/ExportSizeControls.vue";
import { CARD_VIEWS, CARD_VIEW_LABELS, type CardView } from "@/core/layout";
import type { FolderSavePayload } from "@/composables/useLibraryTree";
import type { LibraryFolder, LibraryTreeNode } from "@/core/library/folders";
import type { LinkStyleDef, PowerMapDoc } from "@/core/model/doc";
import { THEMES, THEME_NAMES, type ThemeName } from "@/core/theme";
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
  toggleComms: [e: Event];
  toggleLegend: [];
  openStripBuilder: [];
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
            aria-label="Презентация"
          >▶</span>
          <span
            class="save-dot"
            :data-state="saveState"
            :title="saveState === 'saved' ? ttT('sidebar.saveState.saved') : saveState === 'saving' ? ttT('sidebar.saveState.saving') : ttT('sidebar.saveState.auto')"
          />
        </p>
      </div>
      <button type="button" class="drawer-close" :aria-label="ttT('sidebar.closeMenu')" @click="emit('closeDrawer')">×</button>
    </header>

    <!-- Primary: карта и обмен файлами -->
    <section class="panel">
      <h2 class="panel-title">Карта</h2>
      <button type="button" class="btn btn-primary" data-testid="new-map" @click="emit('startNew')">
        Новая карта
      </button>
      <div class="menu-row" role="group" aria-label="Обмен файлами">
        <SidebarMenu :label="ttT('sidebar.import')" :title="ttT('sidebar.import')" test-id="menu-import">
          <template #icon>↓ Импорт</template>
          <template #default="{ close }">
            <button type="button" role="menuitem" @click="emit('toggleImport'); close()">Mermaid</button>
            <button type="button" role="menuitem" data-testid="open-excel" @click="emit('openExcel'); close()">Excel</button>
            <button type="button" role="menuitem" data-testid="open-photos" @click="emit('openPhotos'); close()">Фото</button>
            <button type="button" role="menuitem" data-testid="open-json" @click="emit('openJson'); close()">JSON</button>
            <button type="button" role="menuitem" data-testid="restore-zip" @click="emit('restoreZip'); close()">Из ZIP</button>
          </template>
        </SidebarMenu>
        <SidebarMenu :label="ttT('sidebar.export')" :title="ttT('sidebar.export')" :disabled="!doc" test-id="menu-export">
          <template #icon>↑ Экспорт</template>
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
            <button type="button" role="menuitem" :disabled="!doc" @click="emit('downloadSvg'); close()">SVG</button>
            <button type="button" role="menuitem" data-testid="download-png" :disabled="!doc" @click="emit('downloadPng'); close()">PNG</button>
            <button type="button" role="menuitem" data-testid="save-mmd" :disabled="!doc" @click="emit('saveMmd'); close()">.mmd</button>
            <button type="button" role="menuitem" data-testid="save-json" :disabled="!doc" @click="emit('saveJson'); close()">JSON</button>
            <button type="button" role="menuitem" data-testid="backup-zip" @click="emit('backupZip'); close()">Бэкап ZIP</button>
            <button type="button" role="menuitem" data-testid="save-snapshot" :disabled="!doc" @click="emit('snapshot'); close()">Снапшот</button>
          </template>
        </SidebarMenu>
      </div>
      <div v-if="doc" class="actions-history" role="group" aria-label="История">
        <button type="button" class="btn btn-quiet" :disabled="!canUndo" :title="undoTitle" @click="emit('undo')">↶ Отменить</button>
        <button type="button" class="btn btn-quiet" :disabled="!canRedo" :title="redoTitle" @click="emit('redo')">↷ Повторить</button>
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
      <button
        type="button"
        class="btn"
        :class="presentOpen ? 'btn-active' : 'btn-primary'"
        data-testid="open-present"
        @click="presentOpen ? emit('presentStop') : emit('present')"
      >
        {{ presentOpen ? "Закрыть презентацию" : "Запустить" }}
      </button>
      <button
        type="button"
        class="btn"
        :disabled="!doc"
        data-testid="present-edit"
        @click="emit('presentEdit')"
      >
        Редактировать презентацию
      </button>
      <div class="menu-row">
        <button type="button" class="btn btn-quiet btn-flex" data-testid="present-rebuild" @click="emit('presentRebuild')">
          Сцены заново
        </button>
      </div>
      <div class="menu-row">
        <button type="button" class="btn btn-quiet btn-flex" data-testid="present-gif" :disabled="!hasPresentationTracks" @click="emit('presentExportGif')">
          GIF
        </button>
        <button type="button" class="btn btn-quiet btn-flex" data-testid="present-html" :disabled="!hasPresentationTracks" @click="emit('presentExportHtml')">
          HTML
        </button>
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">Вид</h2>
      <div class="field">
        <span class="field-label">Тема</span>
        <div class="seg" role="group" aria-label="Тема холста">
          <button
            v-for="name in THEME_NAMES"
            :key="name"
            type="button"
            class="seg-btn"
            :class="{ on: theme === name }"
            :aria-pressed="theme === name"
            @click="emit('update:theme', name)"
          >
            {{ THEMES[name].label }}
          </button>
        </div>
      </div>
      <div class="field">
        <span class="field-label">Карточки</span>
        <div class="seg" role="group" aria-label="Вид карточек">
          <button
            v-for="v in CARD_VIEWS"
            :key="v"
            type="button"
            class="seg-btn"
            :class="{ on: cardView === v }"
            :aria-pressed="cardView === v"
            :title="v === 'full' ? ttT('sidebar.viewFull') : ttT('sidebar.viewCompact')"
            @click="emit('update:cardView', v)"
          >
            {{ CARD_VIEW_LABELS[v] }}
          </button>
        </div>
      </div>
      <template v-if="doc">
        <button
          v-if="cardView === 'full'"
          type="button"
          class="btn"
          :class="{ 'btn-active': doc.legend.on }"
          data-testid="toggle-legend"
          :aria-pressed="doc.legend.on"
          @click="emit('toggleLegend')"
        >
          {{ doc.legend.on ? "✓ Легенда на карте" : "Добавить легенду" }}
        </button>
        <label class="toggle">
          <input type="checkbox" :checked="doc.comms" @change="emit('toggleComms', $event)" />
          <span>Таблица коммуникаций</span>
        </label>
      </template>
    </section>

    <section v-if="doc" class="panel">
      <h2 class="panel-title">Инструменты</h2>
      <button type="button" class="btn" title="L" @click="emit('relayout', true)">{{ ttT('sidebar.align') }}</button>
      <button type="button" class="btn" @click="emit('relayout', false)">Разложить всё заново</button>
      <button
        type="button"
        class="btn"
        data-testid="open-strip-builder"
        title="Состав чипов на карточках и легенда"
        @click="emit('openStripBuilder')"
      >
        {{ ttT('sidebar.chips') }}
      </button>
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
          class="doc"
          :title="s.label"
          @click="emit('restoreSnapshot', s.id)"
        >
          {{ formatSnap(s.createdAt) }} · {{ s.label }}
        </button>
      </div>
    </section>

    <div class="sidebar-foot">
      <button
        v-if="showInstall"
        type="button"
        class="btn btn-install"
        data-testid="install-pwa"
        @click="emit('installPwa')"
      >
        Установить на устройство
      </button>
      <p v-if="iosTipOpen" class="ios-tip" role="status">
        На iPhone/iPad: «Поделиться» → «На экран „Домой“».
        <button type="button" class="link" @click="emit('dismissIosTip')">Понятно</button>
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
