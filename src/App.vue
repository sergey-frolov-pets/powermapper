<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, watchEffect } from "vue";
import PowerCanvas from "@/components/PowerCanvas.vue";
import { parseMermaid } from "@/core/parse/adapter";
import type { ExtParseError } from "@/vendor/code2graph/types";
import ImportDialog from "@/components/ImportDialog.vue";
import InspectorPanel from "@/components/InspectorPanel.vue";
import ContextMenu from "@/components/ContextMenu.vue";
import type { MenuItem } from "@/components/context-menu";
import {
  addPerson,
  addRelation,
  assignTeam,
  duplicatePeople,
  removePeople,
  removeRelations,
  updatePerson,
  updateRelation,
} from "@/core/edit/ops";
import { exportMermaid } from "@/core/parse/mermaid-export";
import { computeLayout, withPinned, withUnpinned } from "@/core/layout/layout";
import { autoRelayout, pinnedCount } from "@/core/layout/relayout";
import { renderSvg } from "@/core/render/svg";
import { listDocs, loadDoc, saveDoc } from "@/data/idb/store";
import { DocHistory } from "@/core/history";
import { ShortcutRegistry } from "@/core/shortcuts";
import { applyTheme, resolveTheme, THEMES, THEME_NAMES, type ThemeName } from "@/core/theme";
import type { Person, PowerMapDoc, Relation } from "@/core/model/doc";
import { SAMPLE_TEAMS } from "@/samples";
import {
  describeSelection,
  emptySelection,
  isSelectionEmpty,
  mergeSelection,
  setSingle,
  toggleTarget,
  type Selection,
  type Target,
} from "@/core/selection";

const doc = shallowRef<PowerMapDoc | null>(null);
const canvasRef = ref<InstanceType<typeof PowerCanvas> | null>(null);
const selection = ref<Selection>(emptySelection());
const issues = ref<ExtParseError[]>([]);
const importOpen = ref(false);
const importText = ref(SAMPLE_TEAMS);
const docs = ref<{ id: string; title: string; updatedAt: number }[]>([]);
const saveState = ref<"idle" | "saving" | "saved">("idle");

/** Стек отмены: 100 шагов, снапшоты документа (BL-97). */
const history = new DocHistory<PowerMapDoc>(100);
// Класс не реактивен сам по себе — тик заставляет пересчитать доступность кнопок.
const historyTick = ref(0);
const canUndo = computed(() => (historyTick.value, history.canUndo));
const canRedo = computed(() => (historyTick.value, history.canRedo));
const undoLabel = computed(() => (historyTick.value, history.undoLabel));
const redoLabel = computed(() => (historyTick.value, history.redoLabel));

const THEME_KEY = "powermapper.theme";

function loadThemeName(): ThemeName {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved && saved in THEMES) return saved as ThemeName;
  } catch {
    // приватный режим — тема не сохраняется, работаем на светлой
  }
  return "light";
}

const theme = ref<ThemeName>(loadThemeName());
const themeTokens = computed(() => resolveTheme(theme.value));
watchEffect(() => applyTheme(themeTokens.value));
watch(theme, (name) => {
  try {
    localStorage.setItem(THEME_KEY, name);
  } catch {
    // нет хранилища — не критично
  }
});

const layout = computed(() => (doc.value ? computeLayout(doc.value, themeTokens.value) : null));

// Новая карта открывается вписанной в окно; перетаскивание и смена темы вид не сбрасывают.
watch(doc, async (next) => {
  if (!next) return;
  await nextTick();
  canvasRef.value?.fit();
});

/** Ошибки пересчитываются по ходу набора — подсветка всегда про текущий текст. */
let validateTimer: ReturnType<typeof setTimeout> | undefined;

function validateNow(): void {
  if (validateTimer) clearTimeout(validateTimer);
  validateTimer = undefined;
  const res = parseMermaid(importText.value);
  issues.value = res.ok || !res.doc ? res.errors : [];
}

function onImportText(value: string): void {
  importText.value = value;
  if (validateTimer) clearTimeout(validateTimer);
  validateTimer = setTimeout(validateNow, 250);
}

function toggleImport(): void {
  importOpen.value = !importOpen.value;
  if (importOpen.value) validateNow();
}

function loadSource(text: string): void {
  const res = parseMermaid(text);
  if (!res.ok || !res.doc) {
    issues.value = res.errors;
    return;
  }
  issues.value = [];
  doc.value = res.doc;
  history.reset();
  historyTick.value += 1;
  selection.value = emptySelection();
  importOpen.value = false;
}

function toggleComms(event: Event): void {
  if (!doc.value) return;
  const on = (event.target as HTMLInputElement).checked;
  applyDoc({ ...doc.value, comms: on }, on ? "показать коммуникации" : "скрыть коммуникации");
}

function startSample(): void {
  loadSource(SAMPLE_TEAMS);
}

function onMove(id: string, x: number, y: number): void {
  if (!doc.value) return;
  applyDoc(withPinned(doc.value, id, x, y), "перемещение карточки");
}

function onMoveMany(moves: { id: string; x: number; y: number }[]): void {
  if (!doc.value) return;
  let next = doc.value;
  for (const m of moves) next = withPinned(next, m.id, m.x, m.y);
  applyDoc(next, `перемещение команды (${moves.length})`);
}

/** Правка документа с записью шага в историю. */
function applyDoc(next: PowerMapDoc, label: string): void {
  if (!doc.value) return;
  history.commit(doc.value, label);
  doc.value = next;
  historyTick.value += 1;
}

function undo(): void {
  if (!doc.value || canvasRef.value?.isDragging()) return;
  const entry = history.undo(doc.value);
  if (!entry) return;
  doc.value = entry.doc;
  historyTick.value += 1;
}

function redo(): void {
  if (!doc.value || canvasRef.value?.isDragging()) return;
  const entry = history.redo(doc.value);
  if (!entry) return;
  doc.value = entry.doc;
  historyTick.value += 1;
}

const inspectorRef = ref<InstanceType<typeof InspectorPanel> | null>(null);

const inspectorPeople = computed(() => {
  if (!doc.value) return [] as Person[];
  return doc.value.people.filter((p) => selection.value.cards.includes(p.id));
});

const inspectorRelation = computed<Relation | null>(() => {
  if (!doc.value) return null;
  if (inspectorPeople.value.length) return null;
  if (selection.value.edges.length !== 1) return null;
  return doc.value.relations.find((r) => r.id === selection.value.edges[0]) ?? null;
});

/** Положение единственной выбранной карточки — для блока «Положение». */
const inspectorAt = computed(() => {
  if (inspectorPeople.value.length !== 1 || !layout.value) return null;
  const card = layout.value.cards.find((c) => c.id === inspectorPeople.value[0].id);
  return card ? { x: card.x, y: card.y } : null;
});

function patchPerson(id: string, patch: Partial<Person>): void {
  if (!doc.value) return;
  const next = updatePerson(doc.value, id, patch);
  if (next !== doc.value) applyDoc(next, "правка карточки");
}

function patchMany(ids: string[], patch: Partial<Person>): void {
  if (!doc.value) return;
  const next = patch.team ? assignTeam(doc.value, ids, patch.team) : doc.value;
  if (next !== doc.value) applyDoc(next, ids.length > 1 ? `правка ${ids.length} карточек` : "правка карточки");
}

function patchRelation(id: string, patch: Partial<Relation>): void {
  if (!doc.value) return;
  const next = updateRelation(doc.value, id, patch);
  if (next !== doc.value) applyDoc(next, "правка связи");
}

/** Что уйдёт при удалении: связанные рёбра убираем вместе с карточками. */
function deleteTargets(): { cards: string[]; edges: string[] } {
  const cards = [...selection.value.cards];
  const edges = new Set(selection.value.edges);
  if (doc.value && cards.length) {
    for (const r of doc.value.relations) {
      if (cards.includes(r.from) || cards.includes(r.to)) edges.add(r.id);
    }
  }
  return { cards, edges: [...edges] };
}

const pendingDelete = ref<{ cards: string[]; edges: string[] } | null>(null);
let deleteTimer: ReturnType<typeof setTimeout> | undefined;

function askDelete(): void {
  const targets = deleteTargets();
  if (!targets.cards.length && !targets.edges.length) return;
  pendingDelete.value = targets;
  if (deleteTimer) clearTimeout(deleteTimer);
  deleteTimer = setTimeout(() => (pendingDelete.value = null), 6000);
}

function doDelete(): void {
  const targets = pendingDelete.value;
  pendingDelete.value = null;
  if (deleteTimer) clearTimeout(deleteTimer);
  if (!doc.value || !targets) return;
  let next = doc.value;
  if (targets.edges.length) next = removeRelations(next, targets.edges);
  if (targets.cards.length) next = removePeople(next, targets.cards);
  if (next === doc.value) return;
  applyDoc(next, targets.cards.length ? `удаление карточек (${targets.cards.length})` : "удаление связей");
  clearSelection();
}

/** Убрать связи, не трогая выделение: панель карточки остаётся открытой. */
function deleteRelationsOnly(ids: string[]): void {
  if (!doc.value || !ids.length) return;
  const next = removeRelations(doc.value, ids);
  if (next === doc.value) return;
  applyDoc(next, ids.length > 1 ? `удаление связей (${ids.length})` : "удаление связи");
  selection.value = { ...selection.value, edges: [] };
}

function duplicateSelection(): void {
  if (!doc.value || !selection.value.cards.length) return;
  const positions: Record<string, { x: number; y: number }> = {};
  for (const card of layout.value?.cards ?? []) positions[card.id] = { x: card.x, y: card.y };
  const res = duplicatePeople(doc.value, selection.value.cards, { positions });
  if (res.doc === doc.value) return;
  applyDoc(res.doc, `дублирование (${res.ids.length})`);
  selection.value = { cards: res.ids, edges: [], teams: [] };
}

async function createAt(point: { x: number; y: number }, team?: string): Promise<void> {
  if (!doc.value) return;
  const res = addPerson(doc.value, { name: "Новая карточка", at: point, team });
  applyDoc(res.doc, "новая карточка");
  selection.value = { cards: [res.id], edges: [], teams: [] };
  await nextTick();
  inspectorRef.value?.focusId();
}

function addLink(from: string, to: string, kind: Relation["kind"]): void {
  if (!doc.value) return;
  const res = addRelation(doc.value, { from, to, kind });
  if (!res) return;
  applyDoc(res.doc, "новая связь");
  selection.value = { cards: [], edges: [res.id], teams: [] };
}

const pinnedNow = computed(() => (doc.value ? pinnedCount(doc.value) : 0));

/** Авто-раскладка: закреплённые карточки остаются, остальные раздвигаются вокруг них. */
async function relayoutAll(keepPins = true): Promise<void> {
  if (!doc.value) return;
  const next = autoRelayout(doc.value, themeTokens.value, { keepPins });
  if (next === doc.value) return;
  applyDoc(next, keepPins ? "авто-раскладка" : "раскладка заново");
  await nextTick();
  canvasRef.value?.fit();
}

function unpin(id: string): void {
  if (!doc.value) return;
  const next = withUnpinned(doc.value, id);
  if (next !== doc.value) applyDoc(next, "возврат в раскладку");
}

function onPick(target: Target | null, additive: boolean): void {
  selection.value = additive && target ? toggleTarget(selection.value, target) : setSingle(target);
}

function onMarquee(found: Selection, additive: boolean): void {
  selection.value = additive ? mergeSelection(selection.value, found) : found;
}

function clearSelection(): void {
  selection.value = emptySelection();
}

const ctxMenu = ref<{ x: number; y: number; target: Target | null; point: { x: number; y: number } } | null>(null);

function onContext(target: Target | null, point: { x: number; y: number }, screen: { x: number; y: number }): void {
  if (target) onPick(target, false);
  ctxMenu.value = { x: screen.x, y: screen.y, target, point };
}

const ctxItems = computed<MenuItem[]>(() => {
  const target = ctxMenu.value?.target;
  if (target?.kind === "card") {
    return [
      { id: "duplicate", label: "Дублировать" },
      { id: "delete", label: "Удалить карточку" },
      { id: "new", label: "Новая карточка здесь", before: true },
    ];
  }
  if (target?.kind === "edge") {
    return [
      { id: "delete-edge", label: "Удалить связь" },
      { id: "new", label: "Новая карточка здесь", before: true },
    ];
  }
  return [
    { id: "new", label: "Новая карточка здесь" },
    { id: "relayout", label: "Авто-раскладка", before: true },
    { id: "fit", label: "Вписать в окно" },
  ];
});

function onCtxPick(id: string): void {
  const at = ctxMenu.value?.point;
  ctxMenu.value = null;
  if (id === "duplicate") duplicateSelection();
  else if (id === "delete") askDelete();
  else if (id === "delete-edge") {
    pendingDelete.value = { cards: [], edges: [...selection.value.edges] };
    doDelete();
  } else if (id === "new" && at) void createAt(at);
  else if (id === "relayout") void relayoutAll(true);
  else if (id === "fit") canvasRef.value?.fit();
}

/** Горячие клавиши: одно место регистрации, дубли и сочетания браузера реестр отсекает. */
const shortcuts = new ShortcutRegistry();
shortcuts.register({ id: "undo", label: "Отменить", combo: "Ctrl+Z", run: () => undo() });
shortcuts.register({ id: "redo", label: "Повторить", combo: "Ctrl+Shift+Z", run: () => redo() });
shortcuts.register({ id: "redo-alt", label: "Повторить (альтернатива)", combo: "Ctrl+Y", run: () => redo() });
shortcuts.register({ id: "delete", label: "Удалить выбранное", combo: "Delete", run: () => askDelete() });
shortcuts.register({ id: "delete-backspace", label: "Удалить выбранное", combo: "Backspace", run: () => askDelete() });
shortcuts.register({ id: "relayout", label: "Авто-раскладка", combo: "L", run: () => void relayoutAll(true) });
shortcuts.register({ id: "duplicate", label: "Дублировать карточку", combo: "Ctrl+D", run: () => duplicateSelection() });
shortcuts.register({
  id: "escape",
  label: "Снять выделение / закрыть импорт",
  combo: "Escape",
  run: () => {
    if (ctxMenu.value) {
      ctxMenu.value = null;
      return;
    }
    if (importOpen.value) {
      importOpen.value = false;
      return;
    }
    if (pendingDelete.value) {
      pendingDelete.value = null;
      return;
    }
    selection.value = emptySelection();
  },
});

function onKeyDown(e: KeyboardEvent): void {
  shortcuts.handle(e);
}

onMounted(() => window.addEventListener("keydown", onKeyDown));

let saveTimer: ReturnType<typeof setTimeout> | null = null;

watch(
  doc,
  (next) => {
    if (!next) return;
    saveState.value = "saving";
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      await saveDoc(next);
      saveState.value = "saved";
      void refreshDocs();
    }, 600);
  },
  { flush: "post" },
);

onBeforeUnmount(() => {
  if (saveTimer) clearTimeout(saveTimer);
  window.removeEventListener("keydown", onKeyDown);
});

async function refreshDocs(): Promise<void> {
  try {
    docs.value = await listDocs();
  } catch {
    docs.value = [];
  }
}

async function openDoc(id: string): Promise<void> {
  const record = await loadDoc(id);
  if (record) {
    doc.value = record.doc;
    history.reset();
    historyTick.value += 1;
    issues.value = [];
  }
}

const sourceText = computed(() => (doc.value ? exportMermaid(doc.value) : ""));

function downloadSvg(): void {
  if (!doc.value || !layout.value) return;
  const svg = renderSvg(doc.value, layout.value, {
    theme: themeTokens.value,
    padding: 24,
    background: true,
    selection: selection.value,
  });
  const blob = new Blob([svg], { type: "image/svg+xml;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${doc.value.meta.title || "powermap"}.svg`;
  link.click();
  URL.revokeObjectURL(url);
}

void refreshDocs();
</script>

<template>
  <main class="app">
    <aside class="sidebar">
      <h1>PowerMap Studio</h1>
      <label class="theme">
        <span>Тема</span>
        <select v-model="theme">
          <option v-for="name in THEME_NAMES" :key="name" :value="name">{{ THEMES[name].label }}</option>
        </select>
      </label>
      <div class="actions">
        <button type="button" class="primary" @click="startSample">Пример</button>
        <button type="button" @click="toggleImport">Импорт</button>
      </div>
      <div v-if="doc" class="actions">
        <button type="button" :disabled="!canUndo" :title="undoLabel ? `Отменить: ${undoLabel} (${shortcuts.comboLabel('undo')})` : 'Нечего отменять'" @click="undo">↩ Отменить</button>
        <button type="button" :disabled="!canRedo" :title="redoLabel ? `Повторить: ${redoLabel} (${shortcuts.comboLabel('redo')})` : 'Нечего повторять'" @click="redo">↷ Повторить</button>
      </div>
      <div v-if="doc" class="actions">
        <button type="button" @click="downloadSvg">Скачать SVG</button>
      </div>
      <details class="shortcuts">
        <summary>Горячие клавиши</summary>
        <dl>
          <template v-for="sc in shortcuts.list()" :key="sc.id">
            <dt>{{ sc.combo }}</dt>
            <dd>{{ sc.label }}</dd>
          </template>
        </dl>
      </details>
      <label v-if="doc" class="toggle">
        <input type="checkbox" :checked="doc.comms" @change="toggleComms" />
        <span>Таблица коммуникаций</span>
      </label>
      <section v-if="docs.length" class="docs">
        <h2>Сохранённые</h2>
        <button v-for="d in docs" :key="d.id" type="button" class="doc" @click="openDoc(d.id)">
          {{ d.title }}
        </button>
      </section>
      <section v-if="doc" class="meta">
        <h2>{{ doc.meta.title }}</h2>
        <p>{{ doc.people.length }} человек · {{ doc.relations.length }} связей</p>
        <p class="state">{{ saveState === "saved" ? "сохранено" : saveState === "saving" ? "сохраняю…" : "" }}</p>
        <button type="button" class="layout-btn" title="L" @click="relayoutAll(true)">
          Авто-раскладка
        </button>
        <p v-if="pinnedNow" class="pin-note">закреплено: {{ pinnedNow }} — останутся на месте</p>
        <button type="button" class="layout-link" @click="relayoutAll(false)">Разложить всё заново</button>
      </section>
    </aside>

    <section class="stage">
      <div class="canvas-wrap">
        <PowerCanvas
          ref="canvasRef"
          v-if="doc && layout"
          :doc="doc"
          :layout="layout"
          :selection="selection"
          @move="onMove"
          @move-many="onMoveMany"
          @pick="onPick"
          @marquee="onMarquee"
          @context="onContext"
          @spot="createAt"
          @link="(from, to) => addLink(from, to, 'influence')"
        />
        <div v-if="!isSelectionEmpty(selection)" class="selection-bar">
          <span>{{ describeSelection(selection) }}</span>
          <button type="button" @click="clearSelection">Снять</button>
        </div>
        <div v-if="pendingDelete" class="confirm-bar">
          <span>
            Удалить{{ pendingDelete.cards.length ? ` карточек: ${pendingDelete.cards.length}` : "" }}{{ pendingDelete.cards.length && pendingDelete.edges.length ? " и" : "" }}{{ pendingDelete.edges.length ? ` связей: ${pendingDelete.edges.length}` : "" }}?
          </span>
          <button type="button" class="danger" @click="doDelete">Удалить</button>
          <button type="button" @click="pendingDelete = null">Отмена</button>
        </div>
        <div v-if="!doc" class="empty">
          <p>Карта не загружена.</p>
          <button type="button" class="primary" @click="startSample">Открыть пример</button>
        </div>
      </div>

      <InspectorPanel
        ref="inspectorRef"
        v-if="doc && (inspectorPeople.length || inspectorRelation)"
        :doc="doc"
        :people="inspectorPeople"
        :relation="inspectorRelation"
        :at="inspectorAt"
        @patch="patchPerson"
        @patch-many="patchMany"
        @relation-patch="patchRelation"
        @select-relation="(id) => (selection = { cards: [], edges: [id], teams: [] })"
        @delete-relations="deleteRelationsOnly"
        @delete="askDelete"
        @duplicate="duplicateSelection"
        @unpin="unpin"
        @add-relation="addLink"
        @close="clearSelection"
      />
    </section>

    <ContextMenu
      v-if="ctxMenu"
      :x="ctxMenu.x"
      :y="ctxMenu.y"
      :items="ctxItems"
      @pick="onCtxPick"
      @close="ctxMenu = null"
    />

    <ImportDialog
      :open="importOpen"
      :text="importText"
      :issues="issues"
      @update:text="onImportText"
      @close="importOpen = false"
      @submit="loadSource(importText)"
    />

    <details v-if="doc" class="source">
      <summary>Mermaid-представление</summary>
      <pre>{{ sourceText }}</pre>
    </details>
  </main>
</template>

<style scoped>
.app {
  background: var(--pm-surface, #fff);
  color: var(--pm-ink, #1f2328);
  display: grid;
  grid-template-columns: 260px 1fr;
  grid-template-rows: 1fr auto;
  gap: 12px;
  height: 100vh;
  padding: 12px;
  box-sizing: border-box;
  font-family: system-ui, sans-serif;
}
.sidebar {
  background: var(--pm-frame-fill, #f6f8fa);
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  border-radius: 10px;
  padding: 12px;
  overflow: auto;
}
h1 {
  font-size: 15px;
  margin: 4px 0 12px;
}
h2 {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: var(--pm-ink-muted, #57606a);
  margin: 16px 0 6px;
}
.actions {
  display: flex;
  gap: 6px;
}

.shortcuts {
  font-size: 11px;
  color: var(--pm-muted, #6b7280);
}
.shortcuts summary {
  cursor: pointer;
  padding: 2px 0;
}
.shortcuts dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 3px 10px;
  margin: 6px 0 0;
}
.shortcuts dt {
  font-family: ui-monospace, monospace;
  font-size: 10.5px;
  white-space: nowrap;
  align-self: baseline;
}
.shortcuts dd {
  margin: 0;
  align-self: baseline;
}
button {
  font: 12px system-ui, sans-serif;
  padding: 5px 10px;
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  border-radius: 6px;
  background: var(--pm-card-fill, #fff);
  color: var(--pm-ink, #1f2328);
  cursor: pointer;
}
button.primary {
  background: #1f883d;
  border-color: #1f883d;
  color: #fff;
}
.doc {
  display: block;
  width: 100%;
  text-align: left;
  margin-bottom: 4px;
}
.layout-btn {
  width: 100%;
  margin-top: 8px;
  padding: 6px 8px;
  font: 12px system-ui, sans-serif;
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  border-radius: 6px;
  background: #fff;
  cursor: pointer;
}
.layout-btn:hover {
  border-color: var(--pm-selection, #0969da);
  color: var(--pm-selection, #0969da);
}
.pin-note {
  margin: 4px 0 0;
  font-size: 11px;
  color: var(--pm-ink-muted, #57606a);
}
.layout-link {
  margin-top: 4px;
  padding: 0;
  border: none;
  background: none;
  font: 11px system-ui, sans-serif;
  color: var(--pm-ink-muted, #57606a);
  text-decoration: underline;
  cursor: pointer;
}
.stage {
  display: flex;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  gap: 10px;
}
.canvas-wrap {
  position: relative;
  flex: 1;
  min-width: 0;
  overflow: hidden;
}
.confirm-bar {
  position: absolute;
  left: 50%;
  bottom: 14px;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  background: #fff;
  border: 1px solid rgba(207, 34, 46, 0.45);
  border-radius: 8px;
  box-shadow: 0 6px 18px rgba(31, 35, 40, 0.16);
  font-size: 12px;
  white-space: nowrap;
}
.confirm-bar button {
  font: 11.5px system-ui, sans-serif;
  padding: 4px 9px;
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  border-radius: 6px;
  background: #fff;
  cursor: pointer;
}
.confirm-bar button.danger {
  background: #cf222e;
  border-color: #cf222e;
  color: #fff;
}
.selection-bar {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  gap: 10px;
  align-items: center;
  background: color-mix(in srgb, var(--pm-surface, #fff) 96%, transparent);
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  border-radius: 8px;
  padding: 5px 8px 5px 12px;
  font: 12px system-ui, sans-serif;
  color: var(--pm-ink, #1f2328);
  box-shadow: 0 2px 8px rgb(31 35 40 / 10%);
}
.selection-bar button {
  font: 12px system-ui, sans-serif;
  padding: 2px 8px;
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  border-radius: 6px;
  background: var(--pm-frame-fill, #f6f8fa);
  color: var(--pm-ink, #1f2328);
  cursor: pointer;
}
.empty {
  height: 100%;
  display: grid;
  place-content: center;
  gap: 10px;
  border: 1px dashed var(--pm-card-stroke, #d0d7de);
  border-radius: 10px;
  color: var(--pm-ink-muted, #57606a);
}


textarea {
  min-height: 260px;
  font: 12px/1.5 ui-monospace, monospace;
  padding: 10px;
  background: var(--pm-surface, #fff);
  color: var(--pm-ink, #1f2328);
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  border-radius: 8px;
}
.row {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}

.state {
  font-size: 11px;
  color: var(--pm-ink-muted, #57606a);
}
.toggle {
  display: flex;
  gap: 8px;
  align-items: center;
  margin: 4px 0 10px;
  font-size: 13px;
  color: var(--pm-ink, #1f2328);
  cursor: pointer;
}
.toggle input {
  accent-color: var(--pm-selection, #0969da);
}
.theme {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 12px;
  color: var(--pm-ink-muted, #57606a);
  margin-bottom: 10px;
}
.theme select {
  font: 12px system-ui, sans-serif;
  padding: 4px 6px;
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  border-radius: 6px;
  background: var(--pm-card-fill, #fff);
  color: var(--pm-ink, #1f2328);
}
.source {
  grid-column: 1 / -1;
  font-size: 12px;
}
.source pre {
  max-height: 220px;
  overflow: auto;
  background: var(--pm-frame-fill, #f6f8fa);
  color: var(--pm-ink, #1f2328);
  padding: 10px;
  border-radius: 8px;
}
</style>
