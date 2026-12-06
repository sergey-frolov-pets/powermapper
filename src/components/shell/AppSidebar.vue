<script setup lang="ts">
import StripBuilder from "@/components/StripBuilder.vue";
import LinkStylesEditor from "@/components/LinkStylesEditor.vue";
import { CARD_VIEWS, CARD_VIEW_LABELS, type CardView } from "@/core/layout";
import type { LinkStyleDef, PowerMapDoc } from "@/core/model/doc";
import { THEMES, THEME_NAMES, type ThemeName } from "@/core/theme";
import type { DocListItem, SaveState } from "@/composables/useDocumentSession";

defineProps<{
  doc: PowerMapDoc | null;
  docs: DocListItem[];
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
}>();

const emit = defineEmits<{
  sidebarAct: [e: MouseEvent];
  closeDrawer: [];
  startSample: [];
  toggleImport: [];
  downloadSvg: [];
  undo: [];
  redo: [];
  "update:theme": [name: ThemeName];
  "update:cardView": [view: CardView];
  toggleComms: [e: Event];
  stripUpdate: [strip: PowerMapDoc["strip"]];
  addLinkType: [];
  patchLinkType: [name: string, patch: Partial<LinkStyleDef>];
  deleteLinkType: [name: string];
  relayout: [keepPins: boolean];
  openDoc: [id: string];
}>();
</script>

<template>
  <aside class="sidebar" @click="emit('sidebarAct', $event)">
    <header class="brand">
      <span class="logo" aria-hidden="true">PM</span>
      <div class="brand-text">
        <h1>PowerMap Studio <span class="app-ver" :title="appVersionTitle">{{ appVersion }}</span></h1>
        <p class="brand-sub">
          <template v-if="doc">{{ doc.meta.title || "Карта" }} · {{ doc.people.length }} чел. · {{ doc.relations.length }} связей</template>
          <template v-else>карта не открыта</template>
        </p>
      </div>
      <button type="button" class="drawer-close" aria-label="Закрыть меню" @click="emit('closeDrawer')">×</button>
    </header>

    <section class="panel">
      <h2 class="panel-title">Карта</h2>
      <div class="actions" role="group" aria-label="Файл">
        <button type="button" class="btn btn-primary" data-testid="open-sample" @click="emit('startSample')">Пример</button>
        <button type="button" class="btn" @click="emit('toggleImport')">Импорт</button>
        <button type="button" class="btn" :disabled="!doc" @click="emit('downloadSvg')">SVG</button>
      </div>
      <div v-if="doc" class="actions-history" role="group" aria-label="История">
        <button type="button" class="btn btn-quiet" :disabled="!canUndo" :title="undoTitle" @click="emit('undo')">↶ Отменить</button>
        <button type="button" class="btn btn-quiet" :disabled="!canRedo" :title="redoTitle" @click="emit('redo')">↷ Повторить</button>
      </div>
      <p v-if="doc" class="hint">{{ saveState === "saved" ? "Сохранено" : saveState === "saving" ? "Сохраняю…" : "Автосохранение включено" }}</p>
    </section>

    <section class="panel">
      <h2 class="panel-title">Вид</h2>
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
      <div class="seg" role="group" aria-label="Вид карточек">
        <button
          v-for="v in CARD_VIEWS"
          :key="v"
          type="button"
          class="seg-btn"
          :class="{ on: cardView === v }"
          :aria-pressed="cardView === v"
          :title="v === 'full' ? 'Карточка как в code2graph: фото, чипы, визави' : 'Компактная строка'"
          @click="emit('update:cardView', v)"
        >
          {{ CARD_VIEW_LABELS[v] }}
        </button>
      </div>
      <label v-if="doc" class="toggle">
        <input type="checkbox" :checked="doc.comms" @change="emit('toggleComms', $event)" />
        <span>Таблица коммуникаций</span>
      </label>
      <StripBuilder v-if="doc" :doc="doc" @update="emit('stripUpdate', $event)" />
      <LinkStylesEditor
        v-if="doc"
        :doc="doc"
        @add="emit('addLinkType')"
        @update="(name, patch) => emit('patchLinkType', name, patch)"
        @remove="emit('deleteLinkType', $event)"
      />
    </section>

    <section v-if="doc" class="panel">
      <h2 class="panel-title">Раскладка</h2>
      <button type="button" class="btn" title="L" @click="emit('relayout', true)">Авто-раскладка</button>
      <p v-if="pinnedNow" class="hint">закреплено: {{ pinnedNow }} — останутся на месте</p>
      <button type="button" class="link" @click="emit('relayout', false)">Разложить всё заново</button>
    </section>

    <section v-if="docs.length" class="panel">
      <h2 class="panel-title">Сохранённые</h2>
      <div class="doc-list">
        <button v-for="d in docs" :key="d.id" type="button" class="doc" @click="emit('openDoc', d.id)">
          {{ d.title }}
        </button>
      </div>
    </section>

    <details class="panel shortcuts">
      <summary>Горячие клавиши</summary>
      <dl>
        <template v-for="sc in shortcuts" :key="sc.id">
          <dt>{{ sc.combo }}</dt>
          <dd>{{ sc.label }}</dd>
        </template>
      </dl>
    </details>
  </aside>
</template>
