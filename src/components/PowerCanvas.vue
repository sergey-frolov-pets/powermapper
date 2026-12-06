<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import PersonCard from "./PersonCard.vue";
import TeamFrameNode from "./canvas/TeamFrameNode.vue";
import TeamFrameLabel from "./canvas/TeamFrameLabel.vue";
import LinkEdge from "./canvas/LinkEdge.vue";
import EdgeHits from "./canvas/EdgeHits.vue";
import EdgeWaypoints from "./canvas/EdgeWaypoints.vue";
import CanvasLegend from "./canvas/CanvasLegend.vue";
import MiniMap from "./canvas/MiniMap.vue";
import CommsTable from "./canvas/CommsTable.vue";
import ActionPanel from "./ActionPanel.vue";
import type { PanelSpec } from "@/core/edit/panel";
import { usePanZoom } from "@/composables/usePanZoom";
import { buildComms, COMMS_GAP } from "@/core/render/comms";
import {
  computeLink,
  type LayoutResult,
  type LinkPath,
  type Point,
} from "@/core/layout/layout";
import { projectOnPolyline } from "@/core/layout/route";
import { subtreeIds } from "@/core/layout/levels";
import { backgroundIntent, elementIntent, loadLock, saveLock } from "@/core/edit/gestures";
import { snapCard, type Guide } from "@/core/layout/snap";
import { previewLink } from "@/core/layout/preview";
import type { PowerMapDoc, Relation } from "@/core/model/doc";
import { personChips, type CardView } from "@/core/layout/card";
import { photoHref } from "@/core/render/avatar";
import {
  emptySelection,
  hitTest,
  normalizeRect,
  targetsInRect,
  type EdgeGeometry,
  type HitContext,
  type Selection,
  type Target,
} from "@/core/selection";

/** Полоса свойств: своя легенда при заполненных чипах, шкала отношений — если секций нет. */
const legendVisible = computed(() => {
  if (!props.doc.legend.on) return false;
  const strip = props.doc.strip;
  if (strip.sections.length === 0) return props.doc.people.some((p) => Boolean(p.attitude));
  return props.doc.people.some((person) => personChips(person, strip).some(Boolean));
});

const props = defineProps<{
  doc: PowerMapDoc;
  layout: LayoutResult;
  /** Вид карточек: полный (как в code2graph) или компактный. */
  view?: CardView;
  /** Тема mono: чипы и полоса counterpart серые, как в SVG-экспорте. */
  mono?: boolean;
  selection?: Selection;
  /** Выделенный узел связи: подсвечиваем точку и держим её активной в панели. */
  picked?: { edge: string; index: number } | null;
  /** Всплывающие кнопки у карточки или группы. */
  panel?: PanelSpec | null;
}>();
const emit = defineEmits<{
  pick: [target: Target | null, additive: boolean];
  marquee: [selection: Selection, additive: boolean];
  /** Перетаскивание закончено — только здесь меняем документ. */
  move: [id: string, x: number, y: number];
  /** Сдвиг команды целиком. */
  moveMany: [moves: { id: string; x: number; y: number }[]];
  /** Правый клик: что под курсором и где именно (мировые координаты). */
  context: [target: Target | null, point: Point, screen: { x: number; y: number }];
  /** Протянули связь от одной карточки к другой. */
  link: [from: string, to: string];
  /** Повторный тап по уже выбранному элементу — открыть свойства (тач). */
  inspect: [target: Target];
  /** Ручные изгибы связи изменились — сохраняем в документ при отпускании. */
  route: [id: string, via: Point[]];
  /** Выбран узел связи — панель показывает его кнопки. */
  waypoint: [id: string, index: number];
  /** Удалить узел (двойной клик по точке или кнопка в панели). */
  waypointRemove: [id: string, index: number];
  /** Нажата кнопка всплывающей панели. */
  panelAction: [id: string];
  /** Тап по пустому месту: тут просят меню создания. */
  spotMenu: [point: Point, screen: { x: number; y: number }];
  /** Клик по плашке «⋯ N»: раскрыть следующий уровень структуры группы. */
  expandTeam: [teamId: string];
}>();

/** Драг изгиба связи: тянем линию или уже существующую опорную точку. */
interface EdgeDragState {
  id: string;
  /** Рабочая копия изгибов — в документ уходит только на отпускании. */
  via: Point[];
  /** Какой изгиб двигаем. */
  index: number;
  start: Point;
  moved: boolean;
}

const edgeDrag = ref<EdgeDragState | null>(null);

const host = ref<HTMLElement | null>(null);
const svg = ref<SVGSVGElement | null>(null);
const size = ref({ w: 800, h: 600 });
const pan = usePanZoom();

interface DragState {
  /** Движимые карточки и их позиции до перетаскивания (одна — карточка, много — команда). */
  items: { id: string; x: number; y: number }[];
  /** Если тянем команду — её рамка едет вместе с участниками. */
  frameId?: string;
  /** Смещение курсора от левого верхнего угла первой карточки, в мировых координатах. */
  dx: number;
  dy: number;
  /** Экранная точка нажатия — для порога «это ещё клик». */
  start: Point;
  /** Накопленное смещение в мировых координатах — предпросмотр, без пересчёта раскладки. */
  offset: Point;
  /** Направляющие снапа: рисуем, пока тянем. */
  guides: Guide[];
  moved: boolean;
}

const DRAG_THRESHOLD = 3;
/**
 * Тач (BL-122, правка UX): карточка тянется сразу, с первого касания — как в Figma/Miro.
 * Долгое нажатие без сдвига открывает контекстное меню, а не начинает драг.
 */
const LONG_PRESS_MS = 480;
const TOUCH_SLOP = 8;
let pressTimer: ReturnType<typeof setTimeout> | null = null;
let press: { x: number; y: number; id: string; pointerId: number } | null = null;
/**
 * Тап по уже выбранному элементу открывает свойства. Решаем на отпускании:
 * сдвинул палец — это драг, панель не всплывает.
 */
let tapCandidate: { target: Target; x: number; y: number; reopen: boolean; moved: boolean } | null = null;

function clearPress(): void {
  if (pressTimer) clearTimeout(pressTimer);
  pressTimer = null;
  press = null;
}

function clearTap(): void {
  tapCandidate = null;
}

/** Выделен ровно один элемент, и это именно он? */
function isOnlySelected(target: Target): boolean {
  const sel = selection.value;
  if (sel.cards.length + sel.edges.length + sel.teams.length !== 1) return false;
  if (target.kind === "card") return sel.cards[0] === target.id;
  if (target.kind === "edge") return sel.edges[0] === target.id;
  return sel.teams[0] === target.id;
}

/** Тач и перо ведут себя одинаково: палец может тапнуть или потащить. */
function isDirectPointer(e: PointerEvent): boolean {
  return e.pointerType === "touch" || e.pointerType === "pen";
}

/** Последняя точка под курсором в мировых координатах — для вставки по Ctrl+V. */
const lastPointer = ref<Point | null>(null);
function pointerWorld(): Point | null {
  return lastPointer.value ? { ...lastPointer.value } : null;
}

const dragging = ref<DragState | null>(null);
const marquee = ref<{ from: Point; current: Point; additive: boolean } | null>(null);
const spaceDown = ref(false);

/** Хранилище браузера может быть недоступно (приватный режим, запрет cookies). */
function browserStorage() {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

/**
 * Замок: пока он включён, карточки, рамки команд и изгибы связей не двигаются,
 * а протягивание по диаграмме переносит холст (два пальца — зум).
 */
const locked = ref(loadLock(browserStorage()));

function toggleLock(): void {
  locked.value = !locked.value;
  saveLock(browserStorage(), locked.value);
  // Незаконченный жест бросаем: после щелчка ничего не должно «доехать».
  clearPress();
  clearTap();
  dragging.value = null;
  edgeDrag.value = null;
  marquee.value = null;
  linking.value = null;
  linkTarget.value = null;
  pan.endPan();
}

/** Тач: активные касания по client-координатам и текущий пинч. */
const touchPoints = new Map<number, Point>();
let pinch: { dist: number; mid: Point } | null = null;
/** Одиночное касание фона: тап без сдвига снимает выделение, сдвиг — панорама. */
let touchTap: { x: number; y: number; active: boolean } | null = null;

const selection = computed<Selection>(() => props.selection ?? emptySelection());
const selectedCards = computed(() => new Set(selection.value.cards));
const selectedEdges = computed(() => new Set(selection.value.edges));

/** Изгибы выделенных связей: точки рисуем и даём тянуть (плюс точка, которую тянут сейчас). */
const waypointEdges = computed(() => {
  const drag = edgeDrag.value;
  const list: { id: string; points: Point[] }[] = [];
  for (const r of props.doc.relations) {
    if (!r.via?.length || !selectedEdges.value.has(r.id)) continue;
    list.push({ id: r.id, points: drag?.id === r.id ? drag.via : r.via });
  }
  if (drag && !list.some((e) => e.id === drag.id)) list.push({ id: drag.id, points: drag.via });
  return list;
});
const selectedTeams = computed(() => new Set(selection.value.teams));


let observer: ResizeObserver | null = null;
let fittedOnce = false;

onMounted(() => {
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  if (!host.value) return;
  observer = new ResizeObserver(() => {
    const r = host.value!.getBoundingClientRect();
    size.value = { w: r.width, h: r.height };
    // Первое реальное измерение: карта должна открыться вписанной, а не в масштабе 100%.
    if (!fittedOnce && r.width > 0 && r.height > 0) {
      fittedOnce = true;
      requestAnimationFrame(() => fit());
    }
  });
  observer.observe(host.value);
  const r = host.value.getBoundingClientRect();
  size.value = { w: r.width, h: r.height };
});

onBeforeUnmount(() => {
  observer?.disconnect();
  window.removeEventListener("keydown", onKeyDown);
  window.removeEventListener("keyup", onKeyUp);
});

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable;
}

/** Esc: бросаем предпросмотр, документ не менялся — карточка остаётся на месте. */
function cancelDrag(): void {
  dragging.value = null;
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === "Escape") {
    if (dragging.value) {
      cancelDrag();
      e.stopPropagation();
      return;
    }
  }
  if (e.key === " " && !isTypingTarget(e.target)) spaceDown.value = true;
}

function onKeyUp(e: KeyboardEvent): void {
  if (e.key === " ") spaceDown.value = false;
}

function origin(): { left: number; top: number } {
  const r = svg.value!.getBoundingClientRect();
  return { left: r.left, top: r.top };
}

function clientToWorld(e: { clientX: number; clientY: number }): Point {
  const o = origin();
  return pan.screenToWorld(e.clientX - o.left, e.clientY - o.top);
}

function onContextMenu(e: MouseEvent): void {
  const point = clientToWorld(e);
  emit("context", hitTest(hitContext.value, point), point, { x: e.clientX, y: e.clientY });
}

function isAdditive(e: PointerEvent): boolean {
  return e.shiftKey || e.metaKey || e.ctrlKey;
}

/** Клик по миникарте уже посчитал tx/ty: ставим как есть. */
function onMiniNavigate(tx: number, ty: number): void {
  pan.tx.value = tx;
  pan.ty.value = ty;
}

function onWheel(e: WheelEvent): void {
  pan.onWheel(e, origin());
}

function pathOf(points: Point[]): string {
  return points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
}

/** Движимые карточки так, как они выглядят во время драга. */
const previewCards = computed(() => {
  const drag = dragging.value;
  const map = new Map<string, { id: string; x: number; y: number; width: number; height: number }>();
  if (!drag) return map;
  for (const it of drag.items) {
    const card = props.layout.cards.find((c) => c.id === it.id);
    if (!card) continue;
    map.set(it.id, { ...card, x: it.x + drag.offset.x, y: it.y + drag.offset.y });
  }
  return map;
});

/** Документ с изгибами, которые сейчас тянут: путь пересчитываем на каждый сдвиг. */
const routeDoc = computed(() => {
  const drag = edgeDrag.value;
  if (!drag) return props.doc;
  // Предпросмотр повторяет правило сохранения: прямая с изгибом сразу считается
  // ломаной, иначе во время перетаскивания линия режет карточки насквозь.
  const line = (r: Relation): Relation["line"] =>
    r.line === "straight" && drag.via.length ? "elbow" : r.line;
  return {
    ...props.doc,
    relations: props.doc.relations.map((r) =>
      r.id === drag.id ? { ...r, via: drag.via, line: line(r) } : r,
    ),
  };
});

/**
 * Cheap-режим: рёбра перетаскиваемой карточки — прямая от кромки до кромки,
 * остальные остаются на месте. Полный роутинг — на отпускании.
 */
/**
 * Все связи с готовой геометрией. Во время драга карточки — дешёвый предпросмотр
 * от кромки до кромки, во время драга изгиба — пересчёт одной связи.
 */
const linkEdges = computed<LinkPath[]>(() => {
  const drag = edgeDrag.value;
  if (drag) {
    const relation = routeDoc.value.relations.find((r) => r.id === drag.id);
    if (!relation) return props.layout.links;
    const next = computeLink(routeDoc.value, props.layout, relation);
    return next ? props.layout.links.map((l) => (l.id === drag.id ? next : l)) : props.layout.links;
  }
  const moved = previewCards.value;
  if (moved.size === 0) return props.layout.links;
  return props.layout.links.map((link) => {
    const fromBox = moved.get(link.relation.from);
    const toBox = moved.get(link.relation.to);
    if ((!fromBox && !toBox) || (fromBox && toBox)) return link;
    const otherId = fromBox ? link.relation.to : link.relation.from;
    const other = props.layout.cards.find((c) => c.id === otherId);
    if (!other) return link;
    return previewLink(link, fromBox ?? toBox!, other);
  });
});
const comms = computed(() => buildComms(props.doc, props.layout));
const commsY = computed(
  () => (props.layout.origin?.y ?? 0) + props.layout.height + COMMS_GAP,
);

const hitContext = computed<HitContext>(() => {
  const edges: EdgeGeometry[] = linkEdges.value.map((l) => ({ id: l.id, points: l.points }));
  return { cards: props.layout.cards, frames: props.layout.frames, edges };
});

const marqueeRect = computed(() => (marquee.value ? normalizeRect(marquee.value.from, marquee.value.current) : null));

/** Перетаскиваемая карточка рисуется поверх остальных. */
/** Рамки: выделенная (и перетаскиваемая) — последней, чтобы её заливка и контур были сверху. */
const orderedFrames = computed(() => {
  const frames = previewFrames.value;
  const active = dragging.value?.frameId ?? [...selectedTeams.value][0];
  if (!active) return frames;
  return [...frames].sort((a, b) => Number(a.id === active) - Number(b.id === active));
});

/** Рамка перетаскиваемой команды смещается вместе с карточками. */
const previewFrames = computed(() => {
  const drag = dragging.value;
  if (!drag?.frameId) return props.layout.frames;
  return props.layout.frames.map((f) =>
    f.id === drag.frameId ? { ...f, x: f.x + drag.offset.x, y: f.y + drag.offset.y } : f,
  );
});

const orderedCards = computed(() => {
  const drag = dragging.value;
  if (!drag) return props.layout.cards;
  const ids = new Set(drag.items.map((i) => i.id));
  return [...props.layout.cards].sort((a, b) => Number(ids.has(a.id)) - Number(ids.has(b.id)));
});

/** Пара касаний: расстояние и середина — для пинч-зума. */
function touchPair(): { dist: number; mid: Point } | null {
  if (touchPoints.size < 2) return null;
  const [a, b] = [...touchPoints.values()];
  return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
}

/** Регистрируем тач на фазе захвата: второй палец по карточке тоже включает пинч. */
function onCanvasTouchDown(e: PointerEvent): void {
  if (e.pointerType !== "touch") return;
  touchPoints.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (touchPoints.size === 2) {
    clearPress();
    clearTap();
    dragging.value = null;
    edgeDrag.value = null;
    marquee.value = null;
    touchTap = null;
    pan.endPan();
    pinch = touchPair();
  }
}

function onBackgroundDown(e: PointerEvent): void {
  const intent = backgroundIntent({
    locked: locked.value,
    button: e.button,
    pointerType: e.pointerType,
    shiftKey: e.shiftKey,
    space: spaceDown.value,
  });
  if (intent === "none") return;
  if (e.pointerType === "touch") touchTap = { x: e.clientX, y: e.clientY, active: true };
  if (intent === "pan") {
    pan.startPan(e);
    svg.value?.setPointerCapture(e.pointerId);
    return;
  }
  marquee.value = { from: clientToWorld(e), current: clientToWorld(e), additive: isAdditive(e) };
  svg.value?.setPointerCapture(e.pointerId);
}

/** Протяжка связи: от ручки карточки к другой карточке. */
const linking = ref<{ from: string; x1: number; y1: number; x2: number; y2: number } | null>(null);
const linkTarget = ref<string | null>(null);

function onLinkStart(e: PointerEvent, id: string): void {
  const card = props.layout.cards.find((c) => c.id === id);
  if (!card || e.button !== 0) return;
  // Замок: ручка не тянет связь — жест по ней переносит холст, как и везде.
  if (locked.value) {
    pan.startPan(e);
    svg.value?.setPointerCapture(e.pointerId);
    return;
  }
  const start = { x: card.x + card.width, y: card.y + card.height / 2 };
  const at = clientToWorld(e);
  linking.value = { from: id, x1: start.x, y1: start.y, x2: at.x, y2: at.y };
  linkTarget.value = null;
  svg.value?.setPointerCapture(e.pointerId);
}

function updateLink(at: Point): void {
  if (!linking.value) return;
  linking.value = { ...linking.value, x2: at.x, y2: at.y };
  const hit = hitTest(hitContext.value, at);
  linkTarget.value = hit?.kind === "card" && hit.id !== linking.value.from ? hit.id : null;
}

function finishLink(): void {
  const link = linking.value;
  const target = linkTarget.value;
  linking.value = null;
  linkTarget.value = null;
  if (link && target) emit("link", link.from, target);
}

/**
 * Драг карточки-корня тянет структуру целиком (BL-167): подчинённые той же
 * группы едут вместе с руководителем, иначе ветка рвётся при перестановке.
 */
function dragItems(card: { id: string; x: number; y: number; person: { team?: string } }): {
  id: string;
  x: number;
  y: number;
}[] {
  const ids = [card.id];
  if (card.person.team) {
    for (const id of subtreeIds(props.doc, card.id, card.person.team)) ids.push(id);
  }
  const out: { id: string; x: number; y: number }[] = [];
  for (const id of ids) {
    const c = props.layout.cards.find((x) => x.id === id);
    if (c) out.push({ id, x: c.x, y: c.y });
  }
  return out.length ? out : [{ id: card.id, x: card.x, y: card.y }];
}

function onCardDown(e: PointerEvent, id: string): void {
  if (e.button !== 0) return;
  e.stopPropagation();
  const additive = isAdditive(e);
  const direct = isDirectPointer(e);
  // Повторный тап по выбранной карточке — свойства; драг её по-прежнему двигает.
  const reopen = direct && !additive && isOnlySelected({ kind: "card", id });
  emit("pick", { kind: "card", id }, additive);
  const intent = elementIntent({
    locked: locked.value,
    button: e.button,
    space: spaceDown.value,
    additive,
  });
  if (intent === "pan") {
    // Замок или пробел: карточка стоит, протяжка уводит холст. Тап по-прежнему выделяет.
    pan.startPan(e);
    svg.value?.setPointerCapture(e.pointerId);
    if (direct) {
      tapCandidate = { target: { kind: "card", id }, x: e.clientX, y: e.clientY, reopen, moved: false };
    }
    return;
  }
  if (intent === "none") return;
  const card = props.layout.cards.find((c) => c.id === id);
  if (!card) return;
  startDrag(e, dragItems(card));
  if (!direct) return;
  // Тач: драг уже начался; ждём отпускания, чтобы отличить тап от перетаскивания,
  // и параллельно держим таймер меню — сдвиг его отменяет.
  tapCandidate = { target: { kind: "card", id }, x: e.clientX, y: e.clientY, reopen, moved: false };
  clearPress();
  press = { x: e.clientX, y: e.clientY, id, pointerId: e.pointerId };
  pressTimer = setTimeout(() => {
    pressTimer = null;
    const p = press;
    press = null;
    if (!p) return;
    navigator.vibrate?.(8);
    cancelDrag();
    tapCandidate = null;
    const point = clientToWorld({ clientX: p.x, clientY: p.y });
    emit("context", { kind: "card", id }, point, { x: p.x, y: p.y });
  }, LONG_PRESS_MS);
}

/** Общий старт перетаскивания: одна карточка или вся команда. */
function startDrag(e: PointerEvent, items: { id: string; x: number; y: number }[], frameId?: string): void {
  startDragAt(e.clientX, e.clientY, e.pointerId, items, frameId);
}

function startDragAt(
  clientX: number,
  clientY: number,
  pointerId: number,
  items: { id: string; x: number; y: number }[],
  frameId?: string,
): void {
  if (items.length === 0) return;
  const at = { clientX, clientY };
  const w = clientToWorld(at);
  const first = items[0];
  dragging.value = {
    items,
    frameId,
    dx: w.x - first.x,
    dy: w.y - first.y,
    start: { x: clientX, y: clientY },
    offset: { x: 0, y: 0 },
    guides: [],
    moved: false,
  };
  svg.value?.setPointerCapture(pointerId);
}

function onEdgeDown(e: PointerEvent, id: string): void {
  if (e.button !== 0) return;
  e.stopPropagation();
  const additive = isAdditive(e);
  if (isDirectPointer(e)) {
    tapCandidate = {
      target: { kind: "edge", id },
      x: e.clientX,
      y: e.clientY,
      reopen: !additive && isOnlySelected({ kind: "edge", id }),
      moved: false,
    };
  }
  emit("pick", { kind: "edge", id }, additive);
  const intent = elementIntent({
    locked: locked.value,
    button: e.button,
    space: spaceDown.value,
    additive,
  });
  if (intent === "none") return;
  if (intent === "pan") {
    pan.startPan(e);
    svg.value?.setPointerCapture(e.pointerId);
    return;
  }
  // Линия тянется: на сдвиге вставляем изгиб там, где схватили (как в draw.io).
  beginEdgeDrag(e, id);
}

/** Начать драг изгиба: index задан — двигаем существующую точку, нет — создаём новую. */
function beginEdgeDrag(e: PointerEvent, id: string, index?: number): void {
  const relation = props.doc.relations.find((r) => r.id === id);
  if (!relation) return;
  const via = (relation.via ?? []).map((p) => ({ x: p.x, y: p.y }));
  let slot = index;
  if (slot === undefined) {
    const geom = linkEdges.value.find((p) => p.id === id);
    if (!geom) return;
    const from = geom.from ?? geom.points[0];
    const to = geom.to ?? geom.points[geom.points.length - 1];
    // Проекция на «простой» путь без ортогональных углов: так номер сегмента
    // совпадает с номером вставки в массив изгибов.
    const proj = projectOnPolyline([from, ...via, to], clientToWorld(e));
    slot = proj.index;
    via.splice(slot, 0, { x: Math.round(proj.point.x), y: Math.round(proj.point.y) });
  }
  edgeDrag.value = {
    id,
    via,
    index: slot,
    start: { x: e.clientX, y: e.clientY },
    moved: false,
  };
  svg.value?.setPointerCapture(e.pointerId);
}

function onWaypointGrab(e: PointerEvent, id: string, index: number): void {
  if (e.button !== 0) return;
  e.stopPropagation();
  emit("pick", { kind: "edge", id }, isAdditive(e));
  // Замок: изгиб не тянется — нажатие работает как панорама.
  if (locked.value || spaceDown.value) {
    pan.startPan(e);
    svg.value?.setPointerCapture(e.pointerId);
    return;
  }
  emit("waypoint", id, index);
  beginEdgeDrag(e, id, index);
}

function onWaypointRemove(id: string, index: number): void {
  const relation = props.doc.relations.find((r) => r.id === id);
  if (!relation?.via) return;
  emit("waypointRemove", id, index);
}

function onFrameDown(e: PointerEvent, id: string): void {
  if (e.button !== 0) return;
  e.stopPropagation();
  const additive = isAdditive(e);
  emit("pick", { kind: "team", id }, additive);
  const intent = elementIntent({
    locked: locked.value,
    button: e.button,
    space: spaceDown.value,
    additive,
  });
  if (intent === "none") return;
  // Замок: рамка не тянет команду, протяжка переносит холст.
  if (intent === "pan") {
    pan.startPan(e);
    svg.value?.setPointerCapture(e.pointerId);
    return;
  }
  // Рамка тянет всю команду: участники двигаются вместе, рамка и подпись — за ними.
  const members = props.layout.cards
    .filter((c) => c.person.team === id)
    .map((c) => ({ id: c.id, x: c.x, y: c.y }));
  startDrag(e, members, id);
  if (!isDirectPointer(e)) return;
  // Долгое нажатие на рамке — контекстное меню команды.
  clearPress();
  press = { x: e.clientX, y: e.clientY, id, pointerId: e.pointerId };
  pressTimer = setTimeout(() => {
    pressTimer = null;
    const p = press;
    press = null;
    if (!p) return;
    navigator.vibrate?.(8);
    cancelDrag();
    const point = clientToWorld({ clientX: p.x, clientY: p.y });
    emit("context", { kind: "team", id }, point, { x: p.x, y: p.y });
  }, LONG_PRESS_MS);
}

function onPointerMove(e: PointerEvent): void {
  lastPointer.value = clientToWorld(e);
  if (linking.value) {
    updateLink(clientToWorld(e));
    return;
  }
  // Тап-кандидат: сдвиг больше порога превращает касание в драг — свойства на отпускании не открываем.
  if (tapCandidate) {
    if (Math.hypot(e.clientX - tapCandidate.x, e.clientY - tapCandidate.y) > TOUCH_SLOP) {
      tapCandidate.moved = true;
    }
  }
  // Долгое нажатие: сдвиг отменяет таймер меню, драг при этом продолжается.
  if (press) {
    const moved = Math.hypot(e.clientX - press.x, e.clientY - press.y);
    if (moved > TOUCH_SLOP) clearPress();
    else return;
  }
  if (e.pointerType === "touch" && touchPoints.has(e.pointerId)) {
    touchPoints.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pair = touchPair();
    if (pinch && pair) {
      const o = origin();
      // Пинч: масштаб по отношению расстояний, центр — по сдвигу середины.
      pan.zoomAt(pair.mid.x - o.left, pair.mid.y - o.top, pair.dist / pinch.dist);
      pan.tx.value += pair.mid.x - pinch.mid.x;
      pan.ty.value += pair.mid.y - pinch.mid.y;
      pinch = pair;
      return;
    }
    if (touchTap) {
      const moved = Math.hypot(e.clientX - touchTap.x, e.clientY - touchTap.y);
      if (moved > 4) touchTap.active = false;
    }
  }
  if (edgeDrag.value) {
    const drag = edgeDrag.value;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y) < DRAG_THRESHOLD) return;
      drag.moved = true;
    }
    const w = clientToWorld(e);
    const via = drag.via.slice();
    via[drag.index] = { x: Math.round(w.x), y: Math.round(w.y) };
    drag.via = via;
    return;
  }
  if (dragging.value) {
    const drag = dragging.value;
    if (!drag.moved) {
      const dx = e.clientX - drag.start.x;
      const dy = e.clientY - drag.start.y;
      if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
      drag.moved = true;
    }
    const w = clientToWorld(e);
    // Только предпросмотр: раскладку пересчитываем на отпускании, иначе карта дёргается.
    const rawX = w.x - drag.dx;
    const rawY = w.y - drag.dy;
    const first = drag.items[0];
    // Снап — только для одиночной карточки: у группы центров и краёв слишком много.
    const card = drag.items.length === 1 ? props.layout.cards.find((c) => c.id === first.id) : undefined;
    if (card && !e.altKey) {
      const snapped = snapCard(props.layout.cards, first.id, rawX, rawY, card.width, card.height);
      drag.offset = { x: snapped.x - first.x, y: snapped.y - first.y };
      drag.guides = snapped.guides;
    } else {
      drag.offset = { x: rawX - first.x, y: rawY - first.y };
      drag.guides = [];
    }
    return;
  }
  if (marquee.value) {
    marquee.value = { ...marquee.value, current: clientToWorld(e) };
    return;
  }
  pan.movePan(e);
}

function onPointerUp(e?: PointerEvent): void {
  clearPress();
  const tap = tapCandidate;
  tapCandidate = null;
  if (linking.value) {
    finishLink();
    return;
  }
  if (e?.pointerType === "touch") {
    touchPoints.delete(e.pointerId);
    if (touchPoints.size < 2) pinch = null;
    // Тап по фону одним пальцем снимает выделение; сдвиг — панорама, без клика.
    if (!pinch && touchTap && touchTap.active) {
      emit("pick", null, false);
      if (!locked.value) {
        emit("spotMenu", clientToWorld({ clientX: touchTap.x, clientY: touchTap.y }), {
          x: touchTap.x,
          y: touchTap.y,
        });
      }
    }
    touchTap = null;
  }
  const edgeRoute = edgeDrag.value;
  if (edgeRoute) {
    edgeDrag.value = null;
    if (edgeRoute.moved) emit("route", edgeRoute.id, edgeRoute.via);
  }
  if (marquee.value) {
    const rect = normalizeRect(marquee.value.from, marquee.value.current);
    const tiny = rect.width < 4 && rect.height < 4;
    if (tiny) {
      emit("pick", null, false);
      if (!locked.value) {
        emit("spotMenu", marquee.value.from, { x: e?.clientX ?? 0, y: e?.clientY ?? 0 });
      }
    } else emit("marquee", targetsInRect(hitContext.value, rect), marquee.value.additive);
    marquee.value = null;
  }
  const drag = dragging.value;
  if (drag?.moved) {
    const moves = drag.items.map((it) => ({
      id: it.id,
      x: it.x + drag.offset.x,
      y: it.y + drag.offset.y,
    }));
    if (moves.length === 1) emit("move", moves[0].id, moves[0].x, moves[0].y);
    else emit("moveMany", moves);
  }
  if (drag) drag.guides = [];
  dragging.value = null;
  pan.endPan();
  // Тап по уже выбранному элементу — «открыть свойства». Драг сюда не попадает.
  if (tap && tap.reopen && !tap.moved && !drag?.moved && e?.type === "pointerup") {
    emit("inspect", tap.target);
  }
}

/** Прерванный жест (системный скролл, звонок): ничего не применяем и панель не открываем. */
function onPointerCancel(e: PointerEvent): void {
  clearPress();
  clearTap();
  if (e.pointerType === "touch") {
    touchPoints.delete(e.pointerId);
    if (touchPoints.size < 2) pinch = null;
    touchTap = null;
  }
  marquee.value = null;
  edgeDrag.value = null;
  cancelDrag();
  pan.endPan();
}

function fit(): void {
  fittedOnce = true;
  // На телефоне «вписать целиком» даёт нечитаемые 30%: держим нижний предел,
  // остальное — панорамой и пинчем.
  const minScale = size.value.w <= 640 ? 0.55 : undefined;
  pan.fit(
    size.value.w,
    size.value.h,
    props.layout.width,
    props.layout.height,
    props.layout.origin,
    minScale,
    size.value.w <= 900 ? "start" : "center",
  );
}

/** Экранное положение панели: мировая точка привязки через текущий зум и сдвиг. */
const panelPos = computed(() => {
  const at = props.panel?.at;
  if (!at) return { left: -999, top: -999 };
  const x = at.x * pan.scale.value + pan.tx.value;
  const y = at.y * pan.scale.value + pan.ty.value;
  return {
    left: Math.min(Math.max(8, x + 14), Math.max(8, size.value.w - 54)),
    top: Math.min(Math.max(8, y), Math.max(8, size.value.h - 80)),
  };
});

/** Идёт ли перетаскивание: родитель по Esc не сбрасывает выделение, пока тянем карточку. */
function isDragging(): boolean {
  return Boolean(dragging.value?.moved || edgeDrag.value?.moved);
}

defineExpose({ fit, isDragging, locked, toggleLock, pointerWorld });
</script>

<template>
  <div ref="host" class="canvas-host">
    <svg
      ref="svg"
      :width="size.w"
      :height="size.h"
      :class="{ grab: spaceDown }"
      @wheel="onWheel"
      @pointerdown.capture="onCanvasTouchDown"
      @contextmenu.prevent="onContextMenu"
      @pointerdown="onBackgroundDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerCancel"
    >
      <defs>
        <marker id="pm-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M 0 0 L 8 4 L 0 8 z" fill="context-stroke" />
        </marker>
      </defs>
      <g :transform="pan.transform.value">
        <g class="frames">
          <TeamFrameNode
            v-for="f in orderedFrames"
            :key="f.id"
            :frame="f"
            :selected="selectedTeams.has(f.id)"
            @press="onFrameDown"
          />
        </g>
        <g v-if="layout.markers?.length" class="level-markers">
          <g
            v-for="m in layout.markers"
            :key="m.teamId"
            class="level-marker"
            @pointerdown.stop
            @click.stop="emit('expandTeam', m.teamId)"
          >
            <rect
              :x="m.x"
              :y="m.y"
              :width="m.width"
              :height="m.height"
              rx="11"
            />
            <text :x="m.x + m.width / 2" :y="m.y + m.height / 2 + 4" text-anchor="middle">
              ⋯ {{ m.hidden }}
            </text>
          </g>
        </g>
        <g class="edges">
          <LinkEdge
            v-for="p in linkEdges"
            :key="p.id"
            :link="p"
            :selected="selectedEdges.has(p.id)"
          />
        </g>
        <EdgeHits :edges="linkEdges" @press="onEdgeDown" />
        <EdgeWaypoints
          :edges="waypointEdges"
          :picked="picked ?? null"
          @grab="onWaypointGrab"
          @remove="onWaypointRemove"
        />
        <CommsTable v-if="comms" :block="comms" :y="commsY" />
        <g v-if="dragging && dragging.guides.length" class="guides" aria-hidden="true">
          <line
            v-for="g in dragging.guides"
            :key="`${g.axis}-${g.at}`"
            :x1="g.axis === 'x' ? g.at : g.from"
            :y1="g.axis === 'x' ? g.from : g.at"
            :x2="g.axis === 'x' ? g.at : g.to"
            :y2="g.axis === 'x' ? g.to : g.at"
          />
        </g>
        <g class="frame-labels">
          <TeamFrameLabel
            v-for="f in orderedFrames"
            :key="'label-' + f.id"
            :frame="f"
            :selected="selectedTeams.has(f.id)"
          />
        </g>
        <PersonCard
          v-for="card in orderedCards"
          :key="card.id"
          :card="card"
          :view="view ?? 'full'"
          :mono="mono ?? false"
          :strip="doc.strip"
          :photo="photoHref(doc, card.person)"
          :selected="selectedCards.has(card.id)"
          :drag="dragging && dragging.items.some((i) => i.id === card.id) ? dragging.offset : null"
          :link-target="linkTarget === card.id"
          @pointerdown="onCardDown($event, card.id)"
          @link-start="onLinkStart($event, card.id)"
        />
        <line
          v-if="linking"
          class="linking"
          :x1="linking.x1"
          :y1="linking.y1"
          :x2="linking.x2"
          :y2="linking.y2"
        />
        <rect
          v-if="marqueeRect"
          :x="marqueeRect.x"
          :y="marqueeRect.y"
          :width="marqueeRect.width"
          :height="marqueeRect.height"
          class="marquee"
          rx="2"
        />
      </g>
    </svg>

    <ActionPanel
      v-if="panel && !locked"
      :left="panelPos.left"
      :top="panelPos.top"
      :actions="panel.actions"
      @action="(id) => emit('panelAction', id)"
    />
    <CanvasLegend :visible="legendVisible" :sections="doc.strip.sections" />
    <MiniMap
      :layout="layout"
      :scale="pan.scale.value"
      :tx="pan.tx.value"
      :ty="pan.ty.value"
      :view-width="size.w"
      :view-height="size.h"
      @navigate="onMiniNavigate"
    />
    <div class="tools">
      <button
        type="button"
        class="lock"
        :class="{ on: locked }"
        :aria-pressed="locked"
        :aria-label="locked ? 'Снять замок: элементы снова двигаются' : 'Замок: зафиксировать элементы'"
        :title="
          locked
            ? 'Элементы зафиксированы: протяжка переносит холст, два пальца — зум'
            : 'Зафиксировать элементы, чтобы случайно не сдвинуть'
        "
        @click="toggleLock"
      >
        <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4">
          <rect x="3.2" y="7" width="9.6" height="6.6" rx="1.4" />
          <path
            :d="locked ? 'M5.6 7V5.1a2.4 2.4 0 0 1 4.8 0V7' : 'M6.6 7V5.1a2.4 2.4 0 0 1 4.8 0'"
            stroke-linecap="round"
          />
        </svg>
        <span class="lock-text">Замок</span>
      </button>
      <button type="button" @click="fit">Вписать</button>
      <button type="button" @click="pan.reset()">100%</button>
      <span class="zoom">{{ Math.round(pan.scale.value * 100) }}%</span>
    </div>
    <p v-if="locked" class="hint hint-mouse">замок включён: элементы зафиксированы · протяжка — панорама · Shift+протяжка — рамка выделения</p>
    <p v-else class="hint hint-mouse">рамка — выделение · Shift — добавить · пробел или средняя кнопка — панорама</p>
    <p v-if="locked" class="hint hint-touch">замок включён: тап — выделить · тяните — панорама · два пальца — зум</p>
    <p v-else class="hint hint-touch">тап — выделить · второй тап — свойства · тяните карточку · два пальца — зум</p>
  </div>
</template>

<style scoped>
.linking {
  stroke: #1a7f37;
  stroke-width: 2;
  stroke-dasharray: 5 4;
  pointer-events: none;
}
.guides line {
  stroke: var(--pm-guide, #0969da);
  stroke-width: 1;
  stroke-dasharray: 5 3;
  pointer-events: none;
}
.canvas-host {
  position: absolute;
  inset: 0;
  min-height: 0;
  background: var(--pm-surface, #fff);
  background-image: radial-gradient(var(--pm-grid, #e5e8eb) 1px, transparent 1px);
  background-size: 20px 20px;
  overflow: hidden;
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  border-radius: 10px;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}
svg {
  display: block;
}
svg.grab {
  cursor: grab;
}
.report {
  fill: none;
  stroke: var(--pm-edge, #8c959f);
  stroke-width: 1.4;
}
.report.dashed {
  stroke-dasharray: 5 4;
}
.report.selected {
  stroke: var(--pm-selection, #0969da);
  stroke-width: 2.8;
}
.influence path {
  stroke-width: 1.8;
}
.influence.selected path {
  stroke-width: 3.4;
  filter: drop-shadow(0 0 3px color-mix(in srgb, var(--pm-selection, #0969da) 45%, transparent));
}
.influence text {
  font: 11px system-ui, sans-serif;
  paint-order: stroke;
  stroke: var(--pm-halo, #fff);
  stroke-width: 3px;
}
.level-marker {
  cursor: pointer;
}

.level-marker rect {
  fill: var(--surface, #fff);
  stroke: #b8c0cc;
  stroke-dasharray: 3 3;
}

.level-marker text {
  font-size: 12px;
  font-weight: 600;
  fill: #57606a;
  user-select: none;
}

.level-marker:hover rect {
  stroke: #0969da;
  fill: #eef4ff;
}

.level-marker:hover text {
  fill: #0969da;
}

.marquee {
  fill: color-mix(in srgb, var(--pm-marquee, #1f883d) 10%, transparent);
  stroke: var(--pm-marquee, #1f883d);
  stroke-dasharray: 4 3;
  pointer-events: none;
}
.tools {
  position: absolute;
  right: 10px;
  bottom: 10px;
  display: flex;
  gap: 6px;
  align-items: center;
  background: color-mix(in srgb, var(--pm-surface, #fff) 92%, transparent);
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  border-radius: 8px;
  padding: 6px 8px;
}
.tools button.lock {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
/* Включённый замок видно сразу: цвет выделения и лёгкая заливка. */
.tools button.lock.on {
  color: var(--pm-selection, #0969da);
  border-color: currentColor;
  background: color-mix(in srgb, var(--pm-selection, #0969da) 12%, transparent);
}
button {
  font: 12px system-ui, sans-serif;
  padding: 4px 8px;
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  border-radius: 6px;
  background: var(--pm-frame-fill, #f6f8fa);
  color: var(--pm-ink, #1f2328);
  cursor: pointer;
}
.frame-label {
  font: 600 11px system-ui, sans-serif;
  fill: var(--pm-frame-label, #3d444d);
}
.chip i {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  display: inline-block;
}
.zoom {
  font: 12px ui-monospace, monospace;
  color: var(--pm-ink-muted, #57606a);
  min-width: 40px;
  text-align: right;
}
.hint {
  position: absolute;
  left: 50%;
  bottom: 52px;
  transform: translateX(-50%);
  margin: 0;
  padding: 3px 10px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--ui-surface) 92%, transparent);
  border: 1px solid var(--ui-border);
  font: 11px/1.4 system-ui, sans-serif;
  color: var(--ui-ink-muted);
  white-space: nowrap;
  pointer-events: none;
}
@container (max-width: 760px) {
  .hint {
    display: none;
  }
}
.hint-touch {
  display: none;
}

/* --- Пальцы (телефон/планшет): крупный тулбар и никаких «системных» жестов на холсте --- */
@media (pointer: coarse), (max-width: 900px) {
  .canvas-host {
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    user-select: none;
  }
  .tools {
    right: 8px;
    bottom: calc(8px + env(safe-area-inset-bottom));
    gap: 4px;
    padding: 4px;
  }
  .tools button {
    min-width: 48px;
    min-height: 44px;
    padding: 0 10px;
    font-size: 15px;
  }
  .zoom {
    display: none;
  }
  /* На телефоне замок — только значок: места на панели мало. */
  .lock-text {
    display: none;
  }
  /* Подсказка под палец: короткая и переносимая, внизу над тулбаром. */
  .hint-mouse {
    display: none;
  }
  .hint-touch {
    display: block;
    bottom: calc(64px + env(safe-area-inset-bottom));
    max-width: min(92%, 420px);
    white-space: normal;
    text-align: center;
    line-height: 1.35;
  }
}
</style>
