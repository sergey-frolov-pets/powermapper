<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch, watchEffect } from "vue";
import PowerCanvas from "@/components/PowerCanvas.vue";
import { parseMermaid } from "@/core/parse/adapter";
import type { ExtParseError } from "@/vendor/code2graph/types";
import ImportDialog from "@/components/ImportDialog.vue";
import InspectorPanel from "@/components/InspectorPanel.vue";
import StripBuilder from "@/components/StripBuilder.vue";
import ContextMenu from "@/components/ContextMenu.vue";
import TeamDialog from "@/components/TeamDialog.vue";
import GroupImportDialog from "@/components/GroupImportDialog.vue";
import type { MenuItem } from "@/components/context-menu";
import {
  addPerson,
  addRelation,
  addRelative,
  assignTeam,
  copySelection,
  createTeam,
  dissolveTeam,
  duplicatePeople,
  expandTeamLevel,
  duplicateTeam,
  groupCards,
  importGroups,
  pasteClipboard,
  removePeople,
  removeRelations,
  routePatch,
  updatePerson,
  updateRelation,
  updateTeam,
  type ClipboardPayload,
  type RelativeKind,
} from "@/core/edit/ops";
import type { ImportGroupOption, PanelAction, PanelSpec } from "@/core/edit/panel";
import { exportMermaid } from "@/core/parse/mermaid-export";
import { computeLayout, withPinned, withUnpinned } from "@/core/layout/layout";
import { CARD_VIEWS, CARD_VIEW_LABELS, type CardView } from "@/core/layout/card";
import { processPhoto } from "@/core/photo/process";
import { autoRelayout, pinnedCount } from "@/core/layout/relayout";
import { renderSvg } from "@/core/render/svg";
import { listDocs, loadDoc, putAsset, saveDoc } from "@/data/idb/store";
import { DocHistory } from "@/core/history";
import { ShortcutRegistry } from "@/core/shortcuts";
import { applyTheme, resolveTheme, THEMES, THEME_NAMES, type ThemeName } from "@/core/theme";
import type { Person, PowerMapDoc, Relation } from "@/core/model/doc";
import { SAMPLE_TEAMS } from "@/samples";
import {
  describeSelection,
  emptySelection,
  isSelectionEmpty,
  commonTeam,
  filterCardsByTeam,
  mergeSelection,
  setSingle,
  toggleTarget,
  type Selection,
  type Target,
} from "@/core/selection";

const doc = shallowRef<PowerMapDoc | null>(null);
/** Версия сборки — подставляется Vite (define): `v0.1.0·48`, меняется на каждой заливке. */
const appVersion = __APP_VERSION__;
/** Расшифровка для подсказки: номер сборки, коммит, дата по Москве. */
const appVersionTitle = `сборка ${__APP_BUILD__.build} · коммит ${__APP_BUILD__.sha} · ${__APP_BUILD__.date} МСК`;

const canvasRef = ref<InstanceType<typeof PowerCanvas> | null>(null);
const selection = ref<Selection>(emptySelection());
/** Выделенный узел связи: связь остаётся выбранной, узел подсвечен в панели. */
const pickedWaypoint = ref<{ edge: string; index: number } | null>(null);
/**
 * Панель свойств. На мыши открывается сама при выборе (привычно), на тач-экране —
 * только вторым тапом, кнопкой «Свойства» или после долгого нажатия-меню.
 * Иначе нижний лист накрывает холст и перетаскивать нечем.
 */
const panelOpen = ref(false);
const coarsePointer = ref(false);
const coarseMq = typeof window !== "undefined" && window.matchMedia ? window.matchMedia("(pointer: coarse)") : null;
function syncCoarse(): void {
  coarsePointer.value = Boolean(coarseMq?.matches);
}
const issues = ref<ExtParseError[]>([]);
const importOpen = ref(false);
/** Мобильный режим: сайдбар выезжает поверх холста (≤900 px). */
const drawerOpen = ref(false);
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

const CARD_VIEW_KEY = "powermapper.cardView";

function loadCardView(): CardView {
  try {
    const saved = localStorage.getItem(CARD_VIEW_KEY);
    if (saved && (CARD_VIEWS as readonly string[]).includes(saved)) return saved as CardView;
  } catch {
    // приватный режим — вид не сохраняется
  }
  return "full";
}

/** Вид карточки: полный как в code2graph или прежняя компактная строка. */
const cardView = ref<CardView>(loadCardView());
watch(cardView, (next) => {
  try {
    localStorage.setItem(CARD_VIEW_KEY, next);
  } catch {
    // нет хранилища — не критично
  }
});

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

const layout = computed(() =>
  doc.value ? computeLayout(doc.value, themeTokens.value, cardView.value) : null,
);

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

/** Конструктор полосы свойств: состав секций хранится на документе (BL-167). */
function onStripUpdate(strip: PowerMapDoc["strip"]): void {
  if (!doc.value) return;
  applyDoc({ ...doc.value, strip }, "полоса свойств");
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

/** Ручные изгибы связи: пустой массив убирает поле из документа и возвращает авто-роутинг. */
function onRoute(id: string, via: { x: number; y: number }[]): void {
  const relation = doc.value?.relations.find((r) => r.id === id);
  patchRelation(id, relation ? routePatch(relation, via) : { via: via.length ? via : undefined });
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

/** Индекс выбранного узла у открытой связи; null — узел не выбран. */
const inspectorWaypoint = computed<number | null>(() => {
  const picked = pickedWaypoint.value;
  const relation = inspectorRelation.value;
  if (!picked || !relation || picked.edge !== relation.id) return null;
  return picked.index < (relation.via?.length ?? 0) ? picked.index : null;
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
  const next = autoRelayout(doc.value, themeTokens.value, { keepPins, view: cardView.value });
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
  pickedWaypoint.value = null;
  const d = doc.value;
  if (!d || !additive || !target) {
    selection.value = setSingle(target);
    return;
  }
  if (target.kind === "card") {
    const current = selection.value;
    if (current.cards.includes(target.id)) {
      selection.value = { ...current, cards: current.cards.filter((id) => id !== target.id) };
      return;
    }
    // Правило: в одном выделении — карточки одной группы (или вложенных друг в друга).
    const res = filterCardsByTeam(d, current.cards, [target.id]);
    if (res.dropped) say("нельзя выделять карточки из разных групп");
    selection.value = { ...current, cards: res.cards };
    return;
  }
  selection.value = toggleTarget(selection.value, target);
}

/** Клик по узлу связи: выделяем связь и сам узел — в панели появляется его блок. */
function onWaypointPick(edge: string, index: number): void {
  selection.value = setSingle({ kind: "edge", id: edge });
  pickedWaypoint.value = { edge, index };
  panelOpen.value = true;
}

/** Удаление узла из панели свойств (и двойным кликом по холсту). */
function onWaypointDelete(edge: string, index: number): void {
  const relation = doc.value?.relations.find((r) => r.id === edge);
  if (!relation?.via?.length) return;
  const via = relation.via.filter((_, i) => i !== index);
  patchRelation(edge, routePatch(relation, via));
  const left = pickedWaypoint.value;
  pickedWaypoint.value = left && left.edge === edge ? (via.length ? { edge, index: Math.min(index, via.length - 1) } : null) : left;
}

/** Мышь — панель по выбору; тач — только по явному запросу (иначе лист закрывает холст). */
watch([selection, coarsePointer], () => {
  if (isSelectionEmpty(selection.value)) panelOpen.value = false;
  else if (!coarsePointer.value) panelOpen.value = true;
});

/** Единственный выделенный объект, у которого есть свойства. */
const inspectTarget = computed<Target | null>(() => {
  const s = selection.value;
  if (s.teams.length || s.cards.length + s.edges.length !== 1) return null;
  if (s.cards.length === 1) return { kind: "card", id: s.cards[0] };
  return { kind: "edge", id: s.edges[0] };
});

function openInspector(): void {
  if (inspectTarget.value) panelOpen.value = true;
}

/** Второй тап по выбранному элементу и кнопка «Свойства» приходят сюда. */
function openInspectorFor(target: Target | null): void {
  if (!target) return;
  onPick(target, false);
  panelOpen.value = true;
}

function closeInspector(): void {
  panelOpen.value = false;
  clearSelection();
}

function onMarquee(found: Selection, additive: boolean): void {
  const d = doc.value;
  if (!d) return;
  const base = additive ? selection.value : emptySelection();
  const res = filterCardsByTeam(d, base.cards, found.cards);
  const allowed = new Set(res.cards);
  // Связь в выделении — только если оба конца тоже выделены.
  const edges = found.cards.length
    ? found.edges.filter((id) => {
        const rel = d.relations.find((r) => r.id === id);
        return Boolean(rel && allowed.has(rel.from) && allowed.has(rel.to));
      })
    : found.edges;
  const teams = additive ? [...new Set([...base.teams, ...found.teams])] : found.teams;
  selection.value = { cards: res.cards, edges, teams };
  if (res.dropped) say("в рамку попали карточки из разных групп — оставлены карточки одной группы");
}

// ─── Панель действий у карточки и группы (BL-166) ───────────────────────────

const clipboard = ref<ClipboardPayload | null>(null);
const teamDialog = ref<{ mode: "create" | "edit"; teamId?: string; parent?: string } | null>(null);
const teamDelete = ref<string | null>(null);
const importAt = ref<{ x: number; y: number } | null>(null);
const groupFile = ref<HTMLInputElement | null>(null);
const pendingGroups = ref<{ fileName: string; parsed: PowerMapDoc; options: ImportGroupOption[] } | null>(null);

const panel = computed<PanelSpec | null>(() => {
  const d = doc.value;
  const l = layout.value;
  if (!d || !l) return null;
  const s = selection.value;

  // Группа: свойства, вложенная группа, дубль и роспуск.
  if (s.teams.length === 1 && !s.cards.length && !s.edges.length) {
    const frame = l.frames.find((f) => f.id === s.teams[0]);
    if (!frame) return null;
    const actions: PanelAction[] = [
      { id: "team-props", title: "Свойства группы", icon: "props" },
      { id: "team-subgroup", title: "Вложенная группа", icon: "subgroup" },
      { id: "team-duplicate", title: "Дублировать группу", icon: "duplicate" },
      { id: "team-delete", title: "Удалить группу", icon: "trash", danger: true },
    ];
    return { at: { x: frame.x + frame.width, y: frame.y + frame.height / 2 }, actions };
  }

  if (!s.cards.length || s.edges.length || s.teams.length) return null;
  const first = l.cards.find((c) => c.id === s.cards[0]);
  if (!first) return null;
  const single = s.cards.length === 1;
  const actions: PanelAction[] = [];
  if (single) {
    actions.push(
      { id: "boss", title: "Добавить начальника (над карточкой)", icon: "boss" },
      { id: "colleague", title: "Добавить коллегу (справа)", icon: "colleague" },
      { id: "subordinate", title: "Добавить подчинённого (под карточкой)", icon: "subordinate" },
    );
  }
  actions.push(
    { id: "duplicate", title: "Дублировать", icon: "duplicate" },
    { id: "copy", title: "Скопировать", icon: "copy" },
    { id: "group", title: "Создать группу из выделенных", icon: "group" },
    { id: "delete", title: "Удалить", icon: "trash", danger: true },
  );
  if (single) actions.push({ id: "props", title: "Свойства", icon: "props" });
  return {
    at: single
      ? { x: first.x + first.width, y: first.y + first.height / 2 }
      : { x: first.x + first.width, y: first.y },
    actions,
  };
});

function onPanelAction(id: string): void {
  if (id === "boss" || id === "colleague" || id === "subordinate") addRelativeCard(id);
  else if (id === "duplicate") duplicateSelection();
  else if (id === "copy") copySelected();
  else if (id === "group") createGroupFromSelection();
  else if (id === "delete") askDelete();
  else if (id === "props") openInspector();
  else if (id === "team-props") teamDialog.value = { mode: "edit", teamId: selection.value.teams[0] };
  else if (id === "team-subgroup") {
    teamDialog.value = { mode: "create", parent: selection.value.teams[0] };
  } else if (id === "team-duplicate") duplicateGroup(selection.value.teams[0]);
  else if (id === "team-delete") teamDelete.value = selection.value.teams[0];
}

const RELATIVE_TITLES: Record<RelativeKind, string> = {
  boss: "начальник",
  colleague: "коллега",
  subordinate: "подчинённый",
};

function addRelativeCard(kind: RelativeKind): void {
  const d = doc.value;
  const l = layout.value;
  const id = selection.value.cards[0];
  if (!d || !l || !id) return;
  const card = l.cards.find((c) => c.id === id);
  if (!card) return;
  const res = addRelative(d, id, kind, {
    x: card.x,
    y: card.y,
    width: card.width,
    height: card.height,
  });
  if (!res) return;
  applyDoc(res.doc, `новый ${RELATIVE_TITLES[kind]}`);
  selection.value = { cards: [res.id], edges: [], teams: [] };
}

function copySelected(): void {
  if (!doc.value || !selection.value.cards.length) return;
  clipboard.value = copySelection(doc.value, selection.value.cards);
  say(`скопировано карточек: ${clipboard.value.people.length}`);
}

function pasteHere(): void {
  const d = doc.value;
  const payload = clipboard.value;
  if (!d || !payload) return;
  const at = canvasRef.value?.pointerWorld?.() ?? layout.value?.origin ?? { x: 40, y: 40 };
  const res = pasteClipboard(d, payload, at);
  if (!res.ids.length) return;
  applyDoc(res.doc, `вставка (${res.ids.length})`);
  selection.value = { cards: res.ids, edges: [], teams: [] };
}

/** Группа из выделенных карточек: вложенная в их общую группу. */
function createGroupFromSelection(): void {
  const d = doc.value;
  const ids = [...selection.value.cards];
  if (!d || !ids.length) return;
  const parent = commonTeam(d, ids);
  const res = groupCards(d, ids, { parent });
  if (!res.id) return;
  applyDoc(res.doc, `группа из выделенных (${ids.length})`);
  selection.value = { cards: [], edges: [], teams: [res.id] };
  teamDialog.value = { mode: "edit", teamId: res.id };
}

/** Пустая точка холста: группа с одной карточкой, чтобы рамка была видна сразу. */
async function createGroupAt(at: { x: number; y: number }): Promise<void> {
  const d = doc.value;
  if (!d) return;
  const team = createTeam(d, {});
  const card = addPerson(team.doc, { name: "Новая карточка", at, team: team.id });
  applyDoc(card.doc, "новая группа");
  selection.value = { cards: [], edges: [], teams: [team.id] };
  await nextTick();
  teamDialog.value = { mode: "edit", teamId: team.id };
}

function expandTeam(teamId: string): void {
  const d = doc.value;
  if (!d || !teamId) return;
  const next = expandTeamLevel(d, teamId);
  if (next !== d) applyDoc(next, "раскрыт уровень группы");
}

function saveTeam(value: { label: string; parent?: string; levels?: number }): void {
  const d = doc.value;
  const dialog = teamDialog.value;
  if (!d || !dialog) return;
  if (dialog.mode === "edit" && dialog.teamId) {
    const next = updateTeam(d, dialog.teamId, value);
    if (next !== d) applyDoc(next, "правка группы");
  } else {
    const res = createTeam(d, { ...value, parent: value.parent ?? dialog.parent });
    applyDoc(res.doc, "новая группа");
    selection.value = { cards: [], edges: [], teams: [res.id] };
  }
  teamDialog.value = null;
}

function duplicateGroup(teamId: string): void {
  const d = doc.value;
  if (!d || !teamId) return;
  const positions: Record<string, { x: number; y: number }> = {};
  for (const card of layout.value?.cards ?? []) positions[card.id] = { x: card.x, y: card.y };
  const res = duplicateTeam(d, teamId, { positions });
  if (!res.teamId) return;
  applyDoc(res.doc, `дублирование группы (${res.ids.length})`);
  selection.value = { cards: [], edges: [], teams: [res.teamId] };
}

function deleteGroup(mode: "keep" | "people"): void {
  const d = doc.value;
  const id = teamDelete.value;
  teamDelete.value = null;
  if (!d || !id) return;
  const next = dissolveTeam(d, id, mode);
  if (next === d) return;
  applyDoc(next, mode === "people" ? "удаление группы с людьми" : "роспуск группы");
  clearSelection();
}

/** Выбор .mmd для вставки групп: разбираем и показываем список команд. */
async function onGroupFile(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  const text = await file.text();
  const res = parseMermaid(text);
  if (!res.ok || !res.doc) {
    say(`файл не разобран: ошибок ${res.errors.length}`);
    return;
  }
  const parsed = res.doc;
  const options: ImportGroupOption[] = parsed.teams
    .map((t) => ({
      id: t.id,
      label: t.label || t.id,
      parent: t.parent,
      count: parsed.people.filter((p) => p.team === t.id).length,
    }))
    .filter((g) => g.count > 0);
  if (!options.length) {
    say("в файле нет групп, к которым приписаны люди");
    return;
  }
  pendingGroups.value = { fileName: file.name, parsed, options };
}

function insertGroups(ids: string[]): void {
  const d = doc.value;
  const pending = pendingGroups.value;
  pendingGroups.value = null;
  if (!d || !pending) return;
  const at = importAt.value ?? layout.value?.origin ?? { x: 0, y: 0 };
  const res = importGroups(d, pending.parsed, ids, at);
  if (!res.teams) {
    say("в выбранных группах нет людей");
    return;
  }
  applyDoc(res.doc, `импорт групп (${res.teams})`);
  selection.value = { cards: [], edges: [], teams: res.teamId ? [res.teamId] : [] };
  say(`вставлено групп: ${res.teams}, карточек: ${res.ids.length}`);
}

function clearSelection(): void {
  selection.value = emptySelection();
  pickedWaypoint.value = null;
}

const ctxMenu = ref<{
  x: number;
  y: number;
  target: Target | null;
  point: { x: number; y: number };
  /** Меню открыто тапом по пустому месту: пункты про создание. */
  spot?: boolean;
} | null>(null);

function onContext(target: Target | null, point: { x: number; y: number }, screen: { x: number; y: number }): void {
  if (target) onPick(target, false);
  ctxMenu.value = { x: screen.x, y: screen.y, target, point };
}

/** Короткая строка статуса под холстом: почему действие не сработало. */
const notice = ref("");
let noticeTimer: ReturnType<typeof setTimeout> | undefined;
function say(text: string): void {
  notice.value = text;
  if (noticeTimer) clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => (notice.value = ""), 4000);
}

/** Тап по пустому месту: меню создания в этой точке. */
function onSpotMenu(point: { x: number; y: number }, screen: { x: number; y: number }): void {
  clearSelection();
  ctxMenu.value = { x: screen.x, y: screen.y, target: null, point, spot: true };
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
    const relation = doc.value?.relations.find((r) => r.id === target.id);
    const items: MenuItem[] = [];
    const shape = relation?.line ?? (relation?.kind === "reports" ? "elbow" : "curve");
    const mark = (value: string): string => (shape === value ? "✓ " : "   ");
    items.push({ id: "line-straight", label: `${mark("straight")}Прямая линия` });
    items.push({ id: "line-elbow", label: `${mark("elbow")}Ломаная (обход карточек)` });
    items.push({ id: "line-curve", label: `${mark("curve")}Кривая линия` });
    // Пункт только когда изгибы действительно есть — пустое меню не показываем.
    if (relation?.via?.length) items.push({ id: "straighten", label: "Убрать изгибы", before: true });
    items.push({ id: "delete-edge", label: "Удалить связь", before: !relation?.via?.length });
    items.push({ id: "new", label: "Новая карточка здесь", before: true });
    return items;
  }
  if (ctxMenu.value?.spot) {
    return [
      { id: "new", label: "Новая карточка" },
      { id: "new-group", label: "Новая группа" },
      { id: "group-import", label: "Группа из .mmd…" },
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
  const target = ctxMenu.value?.target;
  ctxMenu.value = null;
  if (id === "duplicate") duplicateSelection();
  else if (id === "delete") askDelete();
  else if (id === "delete-edge") {
    pendingDelete.value = { cards: [], edges: [...selection.value.edges] };
    doDelete();
  } else if (id === "straighten" && target?.kind === "edge") onRoute(target.id, []);
  else if (id.startsWith("line-") && target?.kind === "edge") {
    const line = id.replace("line-", "") as Relation["line"];
    patchRelation(target.id, { line });
  }
  else if (id === "new" && at) void createAt(at);
  else if (id === "new-group" && at) void createGroupAt(at);
  else if (id === "group-import" && at) {
    importAt.value = at;
    groupFile.value?.click();
  }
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
shortcuts.register({ id: "copy", label: "Скопировать карточки", combo: "Ctrl+C", run: () => copySelected() });
shortcuts.register({ id: "paste", label: "Вставить карточки", combo: "Ctrl+V", run: () => pasteHere() });
shortcuts.register({
  id: "escape",
  label: "Снять выделение / закрыть импорт",
  combo: "Escape",
  run: () => {
    if (ctxMenu.value) {
      ctxMenu.value = null;
      return;
    }
    if (drawerOpen.value) {
      drawerOpen.value = false;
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

onMounted(() => {
  window.addEventListener("keydown", onKeyDown);
  syncCoarse();
  coarseMq?.addEventListener("change", syncCoarse);
});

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
  coarseMq?.removeEventListener("change", syncCoarse);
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

/** На телефоне меню закрывается после действия: кнопки внутри drawer ведут на холст. */
function onSidebarAct(e: MouseEvent): void {
  if (!drawerOpen.value) return;
  const el = e.target as HTMLElement | null;
  if (el?.closest("button:not(.drawer-close)")) drawerOpen.value = false;
}

/** Загрузка фото в панели свойств: мини-снимок в IndexedDB и dataUrl в документ. */
async function uploadPhoto(file: File): Promise<void> {
  if (!doc.value) return;
  const id = inspectorPeople.value[0]?.id;
  if (!id) return;
  try {
    const shot = await processPhoto(file);
    const assetId = newAssetId();
    await putAsset({
      id: assetId,
      blob: shot.blob,
      width: shot.width,
      height: shot.height,
      createdAt: Date.now(),
    });
    const person = doc.value.people.find((p) => p.id === id);
    const assets = { ...doc.value.assets };
    // Старый снимок из документа убираем: blob останется в IndexedDB для undo.
    if (person?.photo) delete assets[person.photo.assetId];
    assets[assetId] = { kind: "photo", width: shot.width, height: shot.height, dataUrl: shot.dataUrl };
    applyDoc(
      updatePerson({ ...doc.value, assets }, id, {
        photo: { assetId, mode: "photo" },
        photoUrl: undefined,
      }),
      "фото карточки",
    );
    photoError.value = null;
  } catch (err) {
    photoError.value = err instanceof Error ? err.message : "Не удалось загрузить фото";
  }
}

/**
 * Сброс фото: карточка возвращается к силуэту. Запись ассета из документа убираем,
 * а Blob в IndexedDB оставляем — иначе undo вернул бы ссылку на удалённый файл.
 * Сироту подберёт gcAssets при удалении карты.
 */
function resetPhoto(): void {
  if (!doc.value) return;
  const id = inspectorPeople.value[0]?.id;
  if (!id) return;
  const person = doc.value.people.find((p) => p.id === id);
  const assets = { ...doc.value.assets };
  if (person?.photo) delete assets[person.photo.assetId];
  photoError.value = null;
  applyDoc(
    updatePerson({ ...doc.value, assets }, id, { photo: undefined, photoUrl: undefined }),
    "сброс фото",
  );
}

const photoError = ref<string | null>(null);

function newAssetId(): string {
  const c = globalThis.crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `ph-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function downloadSvg(): void {
  if (!doc.value || !layout.value) return;
  const svg = renderSvg(doc.value, layout.value, {
    theme: themeTokens.value,
    padding: 24,
    background: true,
    selection: selection.value,
    view: cardView.value,
    legend: true,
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
  <main class="app" :class="{ 'drawer-open': drawerOpen }">
    <header class="mobile-bar">
      <button type="button" class="mb-btn" aria-label="Меню" @click="drawerOpen = true">☰</button>
      <span class="mb-title">
        {{ doc ? doc.meta.title || "Карта" : "PowerMap Studio" }}
        <span class="app-ver" :title="appVersionTitle">{{ appVersion }}</span>
      </span>
      <button type="button" class="mb-btn" aria-label="Отменить" :disabled="!canUndo" @click="undo">↶</button>
      <button type="button" class="mb-btn" aria-label="Повторить" :disabled="!canRedo" @click="redo">↷</button>
    </header>
    <div v-if="drawerOpen" class="scrim" @click="drawerOpen = false" />
    <aside class="sidebar" @click="onSidebarAct">
      <header class="brand">
        <span class="logo" aria-hidden="true">PM</span>
        <div class="brand-text">
          <h1>PowerMap Studio <span class="app-ver" :title="appVersionTitle">{{ appVersion }}</span></h1>
          <p class="brand-sub">
            <template v-if="doc">{{ doc.meta.title || "Карта" }} · {{ doc.people.length }} чел. · {{ doc.relations.length }} связей</template>
            <template v-else>карта не открыта</template>
          </p>
        </div>
        <button type="button" class="drawer-close" aria-label="Закрыть меню" @click="drawerOpen = false">×</button>
      </header>

      <section class="panel">
        <h2 class="panel-title">Карта</h2>
        <div class="actions">
          <button type="button" class="btn btn-primary" @click="startSample">Пример</button>
          <button type="button" class="btn" @click="toggleImport">Импорт</button>
          <button type="button" class="btn" :disabled="!doc" @click="downloadSvg">SVG</button>
        </div>
        <div v-if="doc" class="actions">
          <button type="button" class="btn btn-block" :disabled="!canUndo" :title="undoLabel ? `Отменить: ${undoLabel} (${shortcuts.comboLabel('undo')})` : 'Нечего отменять'" @click="undo">↶ Отменить</button>
          <button type="button" class="btn btn-block" :disabled="!canRedo" :title="redoLabel ? `Повторить: ${redoLabel} (${shortcuts.comboLabel('redo')})` : 'Нечего повторять'" @click="redo">↷ Повторить</button>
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
            @click="theme = name"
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
            @click="cardView = v"
          >
            {{ CARD_VIEW_LABELS[v] }}
          </button>
        </div>
        <label v-if="doc" class="toggle">
          <input type="checkbox" :checked="doc.comms" @change="toggleComms" />
          <span>Таблица коммуникаций</span>
        </label>
        <StripBuilder v-if="doc" :doc="doc" @update="onStripUpdate" />
      </section>

      <section v-if="doc" class="panel">
        <h2 class="panel-title">Раскладка</h2>
        <button type="button" class="btn btn-block" title="L" @click="relayoutAll(true)">Авто-раскладка</button>
        <p v-if="pinnedNow" class="hint">закреплено: {{ pinnedNow }} — останутся на месте</p>
        <button type="button" class="link" @click="relayoutAll(false)">Разложить всё заново</button>
      </section>

      <section v-if="docs.length" class="panel">
        <h2 class="panel-title">Сохранённые</h2>
        <div class="doc-list">
          <button v-for="d in docs" :key="d.id" type="button" class="doc" @click="openDoc(d.id)">
            {{ d.title }}
          </button>
        </div>
      </section>

      <details class="panel shortcuts">
        <summary>Горячие клавиши</summary>
        <dl>
          <template v-for="sc in shortcuts.list()" :key="sc.id">
            <dt>{{ sc.combo }}</dt>
            <dd>{{ sc.label }}</dd>
          </template>
        </dl>
      </details>
    </aside>

    <section class="stage">
      <div class="canvas-wrap">
        <PowerCanvas
          ref="canvasRef"
          v-if="doc && layout"
          :doc="doc"
          :layout="layout"
          :view="cardView"
          :mono="theme === 'mono'"
          :selection="selection"
          :panel="panel"
          @panel-action="onPanelAction"
          @spot-menu="onSpotMenu"
          @move="onMove"
          @move-many="onMoveMany"
          @expand-team="expandTeam"
          @pick="onPick"
          @inspect="openInspectorFor"
          @marquee="onMarquee"
          @context="onContext"
          @link="(from, to) => addLink(from, to, 'influence')"
          @route="onRoute"
          @waypoint="onWaypointPick"
          @waypoint-remove="onWaypointDelete"
        />
        <p v-if="notice" class="notice" role="status">{{ notice }}</p>
        <div v-if="!isSelectionEmpty(selection)" class="selection-bar">
          <span>{{ describeSelection(selection) }}</span>
          <button v-if="inspectTarget" type="button" :class="{ primary: coarsePointer }" @click="openInspector">
            Свойства
          </button>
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
          <div class="empty-card">
            <p class="empty-title">Карта не загружена</p>
            <p class="empty-note">Откройте пример или вставьте Mermaid-схему во вкладке импорта.</p>
            <div class="empty-actions">
              <button type="button" class="btn btn-primary" @click="startSample">Открыть пример</button>
              <button type="button" class="btn" @click="importOpen = true">Импорт</button>
            </div>
          </div>
        </div>
      </div>

      <InspectorPanel
        ref="inspectorRef"
        v-if="doc && panelOpen && (inspectorPeople.length || inspectorRelation)"
        :doc="doc"
        :people="inspectorPeople"
        :relation="inspectorRelation"
        :at="inspectorAt"
        :waypoint="inspectorWaypoint"
        :photo-error="photoError"
        @patch="patchPerson"
        @patch-many="patchMany"
        @relation-patch="patchRelation"
        @waypoint-remove="(i) => inspectorRelation && onWaypointDelete(inspectorRelation.id, i)"
        @waypoint-pick="(i) => inspectorRelation && onWaypointPick(inspectorRelation.id, i)"
        @select-relation="(id) => (selection = { cards: [], edges: [id], teams: [] })"
        @delete-relations="deleteRelationsOnly"
        @delete="askDelete"
        @duplicate="duplicateSelection"
        @unpin="unpin"
        @add-relation="addLink"
        @photo-upload="uploadPhoto"
        @photo-reset="resetPhoto"
        @close="closeInspector"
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

    <input
      ref="groupFile"
      type="file"
      accept=".mmd,.mermaid,.txt,.md"
      class="visually-hidden"
      @change="onGroupFile"
    />

    <TeamDialog
      :open="Boolean(teamDialog)"
      :doc="doc"
      :mode="teamDialog?.mode ?? 'create'"
      :team-id="teamDialog?.teamId"
      @save="saveTeam"
      @close="teamDialog = null"
    />

    <GroupImportDialog
      :open="Boolean(pendingGroups)"
      :file-name="pendingGroups?.fileName ?? ''"
      :groups="pendingGroups?.options ?? []"
      @confirm="insertGroups"
      @close="pendingGroups = null"
    />

    <div v-if="teamDelete" class="overlay" @pointerdown.self="teamDelete = null">
      <div class="dialog">
        <h2>Удалить группу</h2>
        <p class="dialog-note">Карточки внутри: {{ doc?.people.filter((p) => p.team === teamDelete).length ?? 0 }}.</p>
        <div class="dialog-actions">
          <button type="button" class="primary" @click="deleteGroup('keep')">Распустить, люди остаются</button>
          <button type="button" class="danger" @click="deleteGroup('people')">Удалить с людьми</button>
          <button type="button" @click="teamDelete = null">Отмена</button>
        </div>
      </div>
    </div>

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
/* Обвязка приложения: сетка, сайдбар, плашки поверх холста.
   Цвета, отступы и радиусы — из src/styles/tokens.css (BL-161). */
.app {
  background: var(--ui-bg);
  color: var(--ui-ink);
  display: grid;
  grid-template-columns: 268px 1fr;
  grid-template-rows: 1fr auto;
  gap: var(--ui-s3);
  height: 100vh;
  height: 100dvh;
  padding: var(--ui-s3);
  box-sizing: border-box;
  font: var(--ui-text-md) / 1.45 var(--ui-font);
}

/* --- Мобильная шапка и выезжающее меню (≤900 px, см. медиа-блок в конце) --- */
.mobile-bar,
.scrim,
.drawer-close {
  display: none;
}

/* --- Сайдбар: шапка + панели с заголовками --- */
.sidebar {
  display: flex;
  flex-direction: column;
  gap: var(--ui-s2);
  padding: var(--ui-s2);
  background: var(--ui-surface);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-r-md);
  box-shadow: var(--ui-shadow-1);
  overflow: auto;
}
.brand {
  display: flex;
  align-items: center;
  gap: var(--ui-s2);
  padding: var(--ui-s1) var(--ui-s1) var(--ui-s3);
  border-bottom: 1px solid var(--ui-border);
}
.logo {
  flex: none;
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  border-radius: 9px;
  background: var(--ui-accent);
  color: var(--ui-accent-ink);
  font-size: var(--ui-text-sm);
  font-weight: 700;
  letter-spacing: 0.02em;
}
.brand-text {
  min-width: 0;
}
h1 {
  margin: 0;
  font-size: var(--ui-text-lg);
  font-weight: 650;
  line-height: 1.2;
}
.app-ver {
  margin-left: 6px;
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.02em;
  opacity: 0.55;
  vertical-align: baseline;
}
.brand-sub {
  margin: 2px 0 0;
  font-size: var(--ui-text-xs);
  color: var(--ui-ink-2);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.panel {
  display: flex;
  flex-direction: column;
  gap: var(--ui-s2);
  padding: var(--ui-s2);
  border-radius: var(--ui-r-sm);
}
.panel + .panel {
  border-top: 1px solid var(--ui-border);
  border-radius: 0;
  padding-top: var(--ui-s3);
}
.panel-title {
  margin: 0;
  font-size: var(--ui-text-xs);
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--ui-ink-3);
}
.actions {
  display: flex;
  gap: var(--ui-s1);
}
.actions .btn {
  flex: 1;
  min-width: 0;
}

/* --- Кнопки --- */
.btn {
  height: var(--ui-control);
  padding: 0 10px;
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--ui-r-sm);
  background: var(--ui-surface);
  color: var(--ui-ink);
  font: 500 var(--ui-text-sm) / 1 var(--ui-font);
  cursor: pointer;
  transition: background var(--ui-transition), border-color var(--ui-transition), color var(--ui-transition);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.btn:hover:not(:disabled) {
  background: var(--ui-surface-2);
  border-color: var(--ui-ink-3);
}
.btn:active:not(:disabled) {
  background: var(--ui-surface-3);
}
.btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.btn-primary {
  background: var(--ui-accent);
  border-color: var(--ui-accent);
  color: var(--ui-accent-ink);
}
.btn-primary:hover:not(:disabled) {
  background: var(--ui-accent-hover);
  border-color: var(--ui-accent-hover);
}
.btn-block {
  flex: 1;
  width: 100%;
  height: var(--ui-control-sm);
}
.hint {
  margin: 0;
  font-size: var(--ui-text-xs);
  color: var(--ui-ink-3);
}
.link {
  align-self: flex-start;
  padding: 0;
  border: none;
  background: none;
  font: var(--ui-text-xs) / 1.4 var(--ui-font);
  color: var(--ui-ink-2);
  text-decoration: underline;
  text-underline-offset: 2px;
  cursor: pointer;
}
.link:hover {
  color: var(--ui-accent);
}

/* --- Сегментный переключатель темы --- */
.seg {
  display: flex;
  padding: 2px;
  gap: 2px;
  background: var(--ui-surface-2);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-r-sm);
}
.seg-btn {
  flex: 1;
  height: var(--ui-control-sm);
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--ui-ink-2);
  font: 500 var(--ui-text-xs) var(--ui-font);
  cursor: pointer;
}
.seg-btn:hover {
  color: var(--ui-ink);
}
.seg-btn.on {
  background: var(--ui-surface);
  color: var(--ui-ink);
  box-shadow: inset 0 0 0 1px var(--ui-border), var(--ui-shadow-1);
}
.toggle {
  display: flex;
  gap: var(--ui-s2);
  align-items: center;
  font-size: var(--ui-text-sm);
  color: var(--ui-ink);
  cursor: pointer;
}
.toggle input {
  accent-color: var(--ui-accent);
}
.doc-list {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.doc {
  width: 100%;
  height: var(--ui-control-sm);
  padding: 0 var(--ui-s2);
  text-align: left;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--ui-ink);
  font: var(--ui-text-sm) var(--ui-font);
  cursor: pointer;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.doc:hover {
  background: var(--ui-surface-2);
}

/* --- Горячие клавиши --- */
.shortcuts {
  padding: 0;
  font-size: var(--ui-text-xs);
  color: var(--ui-ink-2);
}
.shortcuts summary {
  padding: var(--ui-s1) var(--ui-s2);
  cursor: pointer;
  color: var(--ui-ink-2);
  font-weight: 500;
}
.shortcuts dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 3px var(--ui-s2);
  margin: var(--ui-s1) 0 0;
  padding: 0 var(--ui-s2) var(--ui-s2);
}
.shortcuts dt {
  font-family: var(--ui-font-mono);
  font-size: 10.5px;
  white-space: nowrap;
  align-self: baseline;
  color: var(--ui-ink);
}
.shortcuts dd {
  margin: 0;
  align-self: baseline;
}

/* --- Сцена: холст и боковая панель свойств --- */
.stage {
  position: relative;
  display: flex;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  gap: var(--ui-s3);
}
.canvas-wrap {
  position: relative;
  container-type: inline-size;
  flex: 1;
  min-width: 0;
  overflow: hidden;
  background: var(--ui-surface);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-r-md);
  box-shadow: var(--ui-shadow-1);
}

/* --- Плашки поверх холста --- */
.selection-bar,
.confirm-bar {
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: var(--ui-s2);
  padding: var(--ui-s1) var(--ui-s1) var(--ui-s1) var(--ui-s3);
  background: var(--ui-surface);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-r-sm);
  box-shadow: var(--ui-shadow-2);
  font-size: var(--ui-text-sm);
  color: var(--ui-ink);
  white-space: nowrap;
}
.selection-bar {
  top: var(--ui-s3);
}
.confirm-bar {
  bottom: var(--ui-s3);
  border-color: var(--ui-danger);
  background: var(--ui-surface);
}
.confirm-bar button {
  height: var(--ui-control-sm);
  padding: 0 var(--ui-s2);
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--ui-r-sm);
  background: var(--ui-surface);
  color: var(--ui-ink);
  font: 500 var(--ui-text-xs) var(--ui-font);
  cursor: pointer;
}
.confirm-bar button:hover {
  background: var(--ui-surface-2);
}
.confirm-bar button.danger {
  background: var(--ui-danger);
  border-color: var(--ui-danger);
  color: #fff;
}
.selection-bar button {
  height: var(--ui-control-sm);
  padding: 0 var(--ui-s2);
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--ui-r-sm);
  background: var(--ui-surface-2);
  color: var(--ui-ink);
  font: 500 var(--ui-text-xs) var(--ui-font);
  cursor: pointer;
}
.selection-bar button:hover {
  background: var(--ui-surface-3);
}
/* На телефоне «Свойства» — главное действие плашки: панель сама больше не всплывает. */
.selection-bar button.primary {
  background: var(--ui-accent);
  border-color: var(--ui-accent);
  color: #fff;
}

/* --- Пустое состояние --- */
.empty {
  height: 100%;
  display: grid;
  place-items: center;
  padding: var(--ui-s5);
  text-align: center;
}
.empty-card {
  max-width: 340px;
  display: grid;
  justify-items: center;
  gap: var(--ui-s2);
  padding: var(--ui-s4) var(--ui-s5);
  border: 1px dashed var(--ui-border-strong);
  border-radius: var(--ui-r-lg);
  background: var(--ui-surface-2);
}
.empty-title {
  margin: 0;
  font-size: var(--ui-text-md);
  font-weight: 600;
  color: var(--ui-ink);
}
.empty-note {
  margin: 0;
  font-size: var(--ui-text-sm);
  color: var(--ui-ink-muted);
  line-height: 1.45;
}
.empty-actions {
  display: flex;
  gap: var(--ui-s2);
  margin-top: var(--ui-s1);
}

/* --- Исходник Mermaid внизу --- */
.source {
  grid-column: 1 / -1;
  font-size: var(--ui-text-sm);
  background: var(--ui-surface);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-r-md);
  padding: 0 var(--ui-s3);
}
.source summary {
  padding: var(--ui-s2) 0;
  cursor: pointer;
  color: var(--ui-ink-2);
  font-size: var(--ui-text-sm);
}
.source pre {
  max-height: 220px;
  overflow: auto;
  margin: 0 0 var(--ui-s3);
  padding: var(--ui-s3);
  background: var(--ui-surface-2);
  color: var(--ui-ink);
  border-radius: var(--ui-r-sm);
  font-family: var(--ui-font-mono);
  font-size: var(--ui-text-xs);
  line-height: 1.55;
}


/* --- Адаптив обвязки (остаток BL-161) ---
   Тесно становится раньше, чем «мобильно»: сайдбар уже, инспектор — поверх холста. */
@media (max-width: 1280px) {
  .app {
    grid-template-columns: 244px 1fr;
    gap: var(--ui-s2);
    padding: var(--ui-s2);
  }
}
@media (max-width: 1100px) {
  .app {
    grid-template-columns: 224px 1fr;
  }
  /* Три кнопки в ряд перестают влезать в узкий сайдбар — пусть переносятся по ширине текста. */
  .actions {
    flex-wrap: wrap;
  }
  .actions .btn {
    flex: 0 1 auto;
  }
}
/* Инспектор — выезжающая панель над холстом: холст не сжимается до нечитаемого.
   Только планшетный диапазон: ниже 900 px панель уходит в bottom sheet (InspectorPanel). */
@media (min-width: 901px) and (max-width: 1100px) {
  .stage > .inspector {
    position: absolute;
    inset: 0 0 0 auto;
    width: min(320px, calc(100% - var(--ui-s2)));
    z-index: 30;
    box-shadow: var(--ui-shadow-2);
  }
}

/* --- Телефон и планшет (≤900 px): холст на весь экран, панели поверх ---
   Сайдбар уезжает в drawer, панель свойств — в bottom sheet (InspectorPanel),
   тулбар холста получает тач-размеры (PowerCanvas). */
@media (max-width: 900px) {
  .app {
    grid-template-columns: 1fr;
    grid-template-rows: auto minmax(0, 1fr);
    gap: 0;
    padding: 0;
    padding-top: env(safe-area-inset-top);
    overflow: hidden;
  }

  .mobile-bar {
    display: flex;
    align-items: center;
    gap: var(--ui-s1);
    height: 52px;
    padding: 0 calc(var(--ui-s2) + env(safe-area-inset-right)) 0 calc(var(--ui-s2) + env(safe-area-inset-left));
    background: var(--ui-surface);
    border-bottom: 1px solid var(--ui-border);
    z-index: 20;
  }
  .mb-btn {
    flex: none;
    width: 44px;
    height: 44px;
    display: grid;
    place-items: center;
    border: 1px solid transparent;
    border-radius: var(--ui-r-sm);
    background: none;
    color: var(--ui-ink);
    font: 600 18px / 1 var(--ui-font);
    cursor: pointer;
  }
  .mb-btn:active:not(:disabled) {
    background: var(--ui-surface-2);
  }
  .mb-btn:disabled {
    opacity: 0.35;
  }
  .mb-title {
    flex: 1;
    min-width: 0;
    font-size: var(--ui-text-sm);
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .scrim {
    display: block;
    position: fixed;
    inset: 0;
    background: rgba(13, 17, 23, 0.45);
    z-index: 40;
  }

  .sidebar {
    position: fixed;
    top: 0;
    bottom: 0;
    left: 0;
    width: min(86vw, 320px);
    max-width: 320px;
    z-index: 50;
    border-radius: 0 var(--ui-r-md) var(--ui-r-md) 0;
    box-shadow: var(--ui-shadow-2);
    padding-top: calc(var(--ui-s3) + env(safe-area-inset-top));
    padding-bottom: calc(var(--ui-s4) + env(safe-area-inset-bottom));
    transform: translateX(-102%);
    visibility: hidden;
    transition: transform 180ms ease, visibility 0s linear 180ms;
    -webkit-overflow-scrolling: touch;
  }
  .drawer-open .sidebar {
    transform: none;
    visibility: visible;
    transition: transform 180ms ease;
  }
  .drawer-close {
    display: grid;
    place-items: center;
    flex: none;
    width: 40px;
    height: 40px;
    margin-left: auto;
    border: none;
    border-radius: 50%;
    background: var(--ui-surface-2);
    color: var(--ui-ink);
    font: 400 22px / 1 var(--ui-font);
    cursor: pointer;
  }

  /* Крупные тач-таргеты: 44 px — минимум для пальца. */
  .btn,
  .seg-btn,
  .doc {
    height: 44px;
    min-height: 44px;
    font-size: var(--ui-text-md);
  }
  .toggle {
    min-height: 44px;
    font-size: var(--ui-text-md);
  }
  .link {
    min-height: 44px;
    display: inline-flex;
    align-items: center;
    font-size: var(--ui-text-sm);
  }
  .shortcuts summary {
    min-height: 44px;
    display: flex;
    align-items: center;
  }

  .stage {
    padding: var(--ui-s2) calc(var(--ui-s2) + env(safe-area-inset-right)) calc(var(--ui-s2) + env(safe-area-inset-bottom))
      calc(var(--ui-s2) + env(safe-area-inset-left));
    gap: 0;
  }
  .canvas-wrap {
    border-radius: var(--ui-r-sm);
  }

  /* Плашки — во всю ширину, текст переносится вместо обрезки. */
  .selection-bar,
  .confirm-bar {
    left: var(--ui-s2);
    right: var(--ui-s2);
    transform: none;
    width: auto;
    white-space: normal;
    flex-wrap: wrap;
    padding: var(--ui-s2);
  }
  .selection-bar {
    top: var(--ui-s2);
  }
  .confirm-bar {
    bottom: calc(64px + env(safe-area-inset-bottom));
  }
  .selection-bar button,
  .confirm-bar button {
    min-height: 40px;
    padding: 0 var(--ui-s3);
    font-size: var(--ui-text-sm);
  }

  .empty {
    padding: var(--ui-s4) var(--ui-s3);
  }
  .empty-card {
    padding: var(--ui-s4);
  }
  .empty-actions {
    flex-wrap: wrap;
    justify-content: center;
    width: 100%;
  }
  .empty-actions .btn {
    flex: 1 1 140px;
  }

  .source {
    display: none;
  }

  /* iOS: без подсветки и «увеличения» по долгому тапу на обвязке. */
  .mobile-bar,
  .sidebar {
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
  }
}

.notice {
  position: absolute;
  left: 50%;
  bottom: 92px;
  transform: translateX(-50%);
  z-index: 7;
  margin: 0;
  padding: 7px 12px;
  max-width: min(440px, calc(100% - 24px));
  border-radius: 8px;
  background: rgba(22, 26, 34, 0.82);
  color: #eef2f8;
  font-size: var(--ui-text-sm);
  text-align: center;
  pointer-events: none;
}

.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}

.overlay {
  position: fixed;
  inset: 0;
  z-index: 30;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(10, 14, 20, 0.42);
}

.overlay .dialog {
  width: min(380px, 100%);
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px;
  border-radius: 14px;
  background: var(--ui-bg, #fff);
  color: var(--ui-ink, #161a22);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.28);
}

.overlay .dialog h2 {
  margin: 0;
  font-size: 16px;
}

.dialog-note {
  margin: 0;
  font-size: 13px;
  opacity: 0.8;
}

.dialog-actions {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dialog-actions button {
  padding: 8px 14px;
  border: 1px solid rgba(127, 127, 127, 0.4);
  border-radius: 8px;
  background: transparent;
  color: inherit;
  cursor: pointer;
}

.dialog-actions .primary {
  background: #2f6fed;
  border-color: #2f6fed;
  color: #fff;
}

.dialog-actions .danger {
  border-color: rgba(214, 68, 68, 0.7);
  color: #d64444;
}
</style>
