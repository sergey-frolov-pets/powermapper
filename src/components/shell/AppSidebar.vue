<script setup lang="ts">
import LinkStylesEditor from "@/components/LinkStylesEditor.vue";
import { CARD_VIEWS, CARD_VIEW_LABELS, type CardView } from "@/core/layout";
import type { LinkStyleDef, PowerMapDoc } from "@/core/model/doc";
import { THEMES, THEME_NAMES, type ThemeName } from "@/core/theme";
import type { DocListItem, SaveState } from "@/composables/useDocumentSession";
import type { SnapshotListItem } from "@/composables/useLibraryBackup";

defineProps<{
  doc: PowerMapDoc | null;
  docs: DocListItem[];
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
  shortcuts: { id: string; combo: string; label: string }[];
  appVersion: string;
  appVersionTitle: string;
  showInstall: boolean;
  iosTipOpen: boolean;
}>();

const emit = defineEmits<{
  sidebarAct: [e: MouseEvent];
  closeDrawer: [];
  startSample: [];
  toggleImport: [];
  openExcel: [];
  openPhotos: [];
  downloadSvg: [];
  downloadPng: [];
  present: [];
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
  toggleLegend: [e: Event];
  openStripBuilder: [];
  addLinkType: [];
  patchLinkType: [name: string, patch: Partial<LinkStyleDef>];
  deleteLinkType: [name: string];
  relayout: [keepPins: boolean];
  openDoc: [id: string];
  installPwa: [];
  dismissIosTip: [];
}>();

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
            class="save-dot"
            :data-state="saveState"
            :title="saveState === 'saved' ? 'Сохранено' : saveState === 'saving' ? 'Сохраняю…' : 'Автосохранение'"
          />
        </p>
      </div>
      <button type="button" class="drawer-close" aria-label="Закрыть меню" @click="emit('closeDrawer')">×</button>
    </header>

    <section class="panel">
      <h2 class="panel-title">Файл</h2>
      <button type="button" class="btn btn-primary" data-testid="open-sample" @click="emit('startSample')">
        Открыть пример
      </button>
      <div class="field">
        <span class="field-label">Импорт</span>
        <div class="btn-grid cols-3" role="group" aria-label="Импорт">
          <button type="button" class="btn btn-compact" @click="emit('toggleImport')">Mermaid</button>
          <button type="button" class="btn btn-compact" data-testid="open-excel" @click="emit('openExcel')">Excel</button>
          <button type="button" class="btn btn-compact" data-testid="open-photos" @click="emit('openPhotos')">Фото</button>
          <button type="button" class="btn btn-compact" data-testid="open-json" @click="emit('openJson')">JSON</button>
          <button type="button" class="btn btn-compact" data-testid="restore-zip" @click="emit('restoreZip')">Из ZIP</button>
        </div>
      </div>
      <div class="field">
        <span class="field-label">Экспорт</span>
        <div class="btn-grid cols-3" role="group" aria-label="Экспорт">
          <button type="button" class="btn btn-compact" :disabled="!doc" @click="emit('downloadSvg')">SVG@2x</button>
          <button type="button" class="btn btn-compact" data-testid="download-png" :disabled="!doc" @click="emit('downloadPng')">PNG@2x</button>
          <button type="button" class="btn btn-compact" data-testid="open-present" :disabled="!doc" title="Презентация" @click="emit('present')">Презентация</button>
          <button type="button" class="btn btn-compact" data-testid="save-mmd" :disabled="!doc" @click="emit('saveMmd')">.mmd</button>
          <button type="button" class="btn btn-compact" data-testid="save-json" :disabled="!doc" @click="emit('saveJson')">JSON</button>
          <button type="button" class="btn btn-compact" data-testid="backup-zip" @click="emit('backupZip')">ZIP</button>
          <button type="button" class="btn btn-compact" data-testid="save-snapshot" :disabled="!doc" @click="emit('snapshot')">Снапшот</button>
        </div>
      </div>
    </section>

    <section v-if="doc" class="panel">
      <h2 class="panel-title">История</h2>
      <div class="actions-history" role="group" aria-label="История">
        <button type="button" class="btn btn-quiet" :disabled="!canUndo" :title="undoTitle" @click="emit('undo')">↶ Отменить</button>
        <button type="button" class="btn btn-quiet" :disabled="!canRedo" :title="redoTitle" @click="emit('redo')">↷ Повторить</button>
      </div>
    </section>

    <section class="panel">
      <h2 class="panel-title">Оформление</h2>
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
            :title="v === 'full' ? 'Фото, чипы, визави' : 'Компактная строка'"
            @click="emit('update:cardView', v)"
          >
            {{ CARD_VIEW_LABELS[v] }}
          </button>
        </div>
      </div>
    </section>

    <section v-if="doc" class="panel">
      <h2 class="panel-title">Инструменты</h2>
      <button type="button" class="btn" title="L" @click="emit('relayout', true)">Авто-раскладка</button>
      <p v-if="pinnedNow" class="hint">закреплено: {{ pinnedNow }}</p>
      <button type="button" class="link" @click="emit('relayout', false)">Разложить всё заново</button>

      <div class="toggles" role="group" aria-label="Отображение">
        <label class="toggle">
          <input
            type="checkbox"
            data-testid="toggle-legend"
            :checked="doc.legend.on"
            @change="emit('toggleLegend', $event)"
          />
          <span>{{ doc.legend.on ? "Легенда" : "Добавить легенду" }}</span>
        </label>
        <label class="toggle">
          <input type="checkbox" :checked="doc.comms" @change="emit('toggleComms', $event)" />
          <span>Таблица коммуникаций</span>
        </label>
      </div>

      <button
        type="button"
        class="btn"
        data-testid="open-strip-builder"
        title="Состав чипов на карточках и легенда"
        @click="emit('openStripBuilder')"
      >
        Полоса свойств…
      </button>
      <LinkStylesEditor
        :doc="doc"
        @add="emit('addLinkType')"
        @update="(name, patch) => emit('patchLinkType', name, patch)"
        @remove="emit('deleteLinkType', $event)"
      />
    </section>

    <section v-if="docs.length" class="panel">
      <h2 class="panel-title">Сохранённые</h2>
      <div class="doc-list">
        <button v-for="d in docs" :key="d.id" type="button" class="doc" @click="emit('openDoc', d.id)">
          {{ d.title }}
        </button>
      </div>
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
