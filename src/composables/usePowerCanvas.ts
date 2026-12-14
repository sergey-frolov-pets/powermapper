/**
 * Контроллер холста: пан/зум, драг, изгибы, рамка, замок (R2 / BL-171).
 * Компонент PowerCanvas только рисует слои и пробрасывает события.
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { usePanZoom } from "@/composables/usePanZoom";
import { buildComms } from "@/core/render/comms";
import {
  COMMS_DRAG_ID,
  LEGEND_DRAG_ID,
  commsPosition,
  legendPosition,
  measureScoreLegend,
} from "@/core/render/legend";
import {
  preferredSidePair,
  startEdgeDrag,
  stepEdgeDrag,
  subtreeIds,
  teamSubtreeIds,
  snapCard,
  previewLink,
  dragRoutePoints,
  OccupiedSegments,
  portAt,
  type EdgeDragModel,
  type LayoutResult,
  type LinkPath,
  type Point,
  type Guide,
  type CardView,
  type Side,
} from "@/core/layout";
import { backgroundIntent, elementIntent, loadLock, saveLock } from "@/core/edit/gestures";
import { isTypingTarget } from "@/core/shortcuts";
import type { PowerMapDoc } from "@/core/model/doc";
import type { PanelSpec } from "@/core/edit/panel";
import {
  emptySelection,
  hitTest,
  plainCardClick,
  normalizeRect,
  targetsInRect,
  type EdgeGeometry,
  type HitContext,
  type Selection,
  type Target,
} from "@/core/selection";

export type PowerCanvasProps = {
  doc: PowerMapDoc;
  layout: LayoutResult;
  view?: CardView;
  mono?: boolean;
  selection?: Selection;
  picked?: { edge: string; index: number } | null;
  panel?: PanelSpec | null;
  /** Id связи, у которой сейчас можно тащить подпись (режим кнопки). */
  labelMoveEdge?: string | null;
};

export type PowerCanvasEmit = {
  (e: "pick", target: Target | null, additive: boolean): void;
  (e: "marquee", selection: Selection, additive: boolean): void;
  (e: "move", id: string, x: number, y: number, prev?: { x: number; y: number }): void;
  (e: "moveMany", moves: { id: string; x: number; y: number; prev?: { x: number; y: number } }[]): void;
  (e: "context", target: Target | null, point: Point, screen: { x: number; y: number }): void;
  (e: "link", from: string, to: string): void;
  (e: "inspect", target: Target): void;
  (
    e: "route",
    id: string,
    via: Point[],
    sides?: { fromSide?: Side; toSide?: Side; fromAlong?: number; toAlong?: number },
  ): void;
  (e: "waypoint", id: string, index: number): void;
  (e: "waypointRemove", id: string, index: number): void;
  (e: "panelAction", id: string): void;
  (e: "spotMenu", point: Point, screen: { x: number; y: number }): void;
  (e: "expandTeam", teamId: string): void;
  (e: "labelMove", id: string, at: Point): void;
};

export function usePowerCanvas(
  props: PowerCanvasProps,
  emit: PowerCanvasEmit,
) {
const scoreLegend = computed(() => measureScoreLegend(props.doc));
const legendAt = computed(() =>
  scoreLegend.value ? legendPosition(props.doc, props.layout) : null,
);


/** Драг связи: сначала якорь/грань, потом via (прямая — только якорь). */
interface EdgeDragState {
  id: string;
  model: EdgeDragModel;
  start: Point;
  moved: boolean;
}

const edgeDrag = ref<EdgeDragState | null>(null);

/** Драг подписи связи: предпросмотр mid, на отпускании — emit labelMove. */
interface LabelDragState {
  id: string;
  start: Point;
  /** Смещение курсора от текущей mid при захвате. */
  dx: number;
  dy: number;
  at: Point;
  moved: boolean;
}

const labelDrag = ref<LabelDragState | null>(null);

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
/** На таче порог выше — иначе микродрожание пальца сразу включает драг связи. */
const TOUCH_DRAG_THRESHOLD = 12;
/**
 * Тач (BL-122, правка UX): карточка тянется сразу, с первого касания — как в Figma/Miro.
 * Долгое нажатие без сдвига открывает контекстное меню, а не начинает драг.
 */
const LONG_PRESS_MS = 300;
const TOUCH_SLOP = 8;
let pressTimer: ReturnType<typeof setTimeout> | null = null;
let press: { x: number; y: number; id: string; pointerId: number } | null = null;
/**
 * Тап-кандидат: раньше reopen открывал свойства (второй тап) — убрали.
 * Оставляем для long-press / отличия тапа от драга.
 */
let tapCandidate: { target: Target; x: number; y: number; moved: boolean } | null = null;

function clearPress(): void {
  if (pressTimer) clearTimeout(pressTimer);
  pressTimer = null;
  press = null;
}

function clearTap(): void {
  tapCandidate = null;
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

/**
 * Режим «несколько»: тап по карточке добавляет или снимает её из выделения
 * (как Shift), без перетаскивания — удобно на таче, где нет модификаторов.
 */
const multiSelect = ref(false);

/** Сбрасываем незавершённый жест после смены режима панели. */
function abortActiveGesture(): void {
  clearPress();
  clearTap();
  dragging.value = null;
  edgeDrag.value = null;
  labelDrag.value = null;
  marquee.value = null;
  linking.value = null;
  linkTarget.value = null;
  pan.endPan();
}

function toggleLock(): void {
  locked.value = !locked.value;
  saveLock(browserStorage(), locked.value);
  abortActiveGesture();
}

function toggleMultiSelect(): void {
  multiSelect.value = !multiSelect.value;
  abortActiveGesture();
}

/** Камера презентации: абсолютный scale/tx/ty без клипа редакторского зума. */
function applyCamera(nextTx: number, nextTy: number, nextScale: number): void {
  pan.setCamera(nextTx, nextTy, nextScale);
}

function getCamera(): { tx: number; ty: number; scale: number; w: number; h: number } {
  return {
    tx: pan.tx.value,
    ty: pan.ty.value,
    scale: pan.scale.value,
    w: size.value.w,
    h: size.value.h,
  };
}

/** Во время play блокируем правки как при замке холста. */
function setPresentationLock(on: boolean): void {
  if (on) {
    locked.value = true;
    multiSelect.value = false;
    abortActiveGesture();
  } else if (!loadLock(browserStorage())) {
    locked.value = false;
  }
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
  const cardDrag = dragging.value;
  const movedIds = cardDrag ? new Set(cardDrag.items.map((it) => it.id)) : null;
  const off = cardDrag?.moved ? cardDrag.offset : null;
  const list: { id: string; points: Point[] }[] = [];
  for (const r of props.doc.relations) {
    if (!r.via?.length || !selectedEdges.value.has(r.id)) continue;
    let points = drag?.id === r.id ? drag.model.via : r.via;
    // При драге карточки/группы via едут вместе с концами (live).
    if (off && movedIds && drag?.id !== r.id) {
      const touch = movedIds.has(r.from) || movedIds.has(r.to);
      if (touch) {
        points = points.map((p) => ({ x: p.x + off.x, y: p.y + off.y }));
      }
    }
    list.push({ id: r.id, points });
  }
  if (drag?.model.via.length && !list.some((e) => e.id === drag.id)) {
    list.push({ id: drag.id, points: drag.model.via });
  }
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

/** Esc: бросаем предпросмотр, документ не менялся — карточка остаётся на месте. */
function cancelDrag(): void {
  dragging.value = null;
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === "Escape") {
    if (dragging.value || labelDrag.value || edgeDrag.value) {
      cancelDrag();
      labelDrag.value = null;
      edgeDrag.value = null;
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

/**
 * Windows/Chrome: без отмены дефолта браузер начинает нативную протяжку
 * (изображение, выделение), присылает pointercancel — жест срывается.
 * Только левая кнопка: у правой своя роль (панель действий), у касаний — жесты.
 */
function suppressNativeDrag(e: PointerEvent): void {
  if (e.button === 0 && e.pointerType === "mouse") e.preventDefault();
}

/** Панель действий, открытая на pointerdown с правой кнопкой (Linux/Windows, тачпад). */
let ctxOpenedAt = 0;

function openContext(
  target: Target | null,
  e: PointerEvent,
): void {
  ctxOpenedAt = Date.now();
  emit("context", target, clientToWorld(e), { x: e.clientX, y: e.clientY });
}

function onContextMenu(e: MouseEvent): void {
  // Правая кнопка уже открыла панель на pointerdown — contextmenu лишь догоняет.
  if (Date.now() - ctxOpenedAt < 500) {
    e.preventDefault();
    return;
  }
  const point = clientToWorld(e);
  emit("context", hitTest(hitContext.value, point), point, { x: e.clientX, y: e.clientY });
}

function isAdditive(e: PointerEvent): boolean {
  return multiSelect.value || e.shiftKey || e.metaKey || e.ctrlKey;
}

/** Параметры жеста по элементу: замок, режим «несколько», модификаторы. */
function elementGesture(e: PointerEvent, additive = isAdditive(e)) {
  return {
    locked: locked.value,
    multiSelect: multiSelect.value,
    button: e.button,
    space: spaceDown.value,
    additive,
  };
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

/** Документ с изгибами/гранями, которые сейчас тянут: путь пересчитываем на каждый сдвиг. */
const routeDoc = computed(() => {
  const drag = edgeDrag.value;
  if (!drag) return props.doc;
  const m = drag.model;
  return {
    ...props.doc,
    relations: props.doc.relations.map((r) =>
      r.id === drag.id
        ? {
            ...r,
            // Прямая тип не меняет; via только если уже в фазе via.
            via: r.line === "straight" ? undefined : m.via.length ? m.via : undefined,
            fromSide: m.fromSide,
            toSide: m.toSide,
            fromAlong: m.fromAlong,
            toAlong: m.toAlong,
          }
        : r,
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
  let links: LinkPath[];
  if (drag) {
    const relation = routeDoc.value.relations.find((r) => r.id === drag.id);
    const base = props.layout.links.find((l) => l.id === drag.id);
    const fromCard = props.layout.cards.find((c) => c.id === relation?.from);
    const toCard = props.layout.cards.find((c) => c.id === relation?.to);
    if (!relation || !base || !fromCard || !toCard) links = props.layout.links;
    else {
      // Live при драге: эшелоны + via; полный пакет — на drop.
      const m = drag.model;
      const fromAlong =
        m.fromAlong ??
        (m.fromSide === "top" || m.fromSide === "bottom"
          ? fromCard.x + fromCard.width / 2
          : fromCard.y + fromCard.height / 2);
      const toAlong =
        m.toAlong ??
        (m.toSide === "top" || m.toSide === "bottom"
          ? toCard.x + toCard.width / 2
          : toCard.y + toCard.height / 2);
      const start = portAt(fromCard, m.fromSide, fromAlong).point;
      const end = portAt(toCard, m.toSide, toAlong).point;
      const via = relation.line === "straight" ? [] : m.via;
      const echCards = props.layout.cards.map((c) => ({
        id: c.id,
        x: c.x,
        y: c.y,
        width: c.width,
        height: c.height,
      }));
      // Live-трасса уважает уже нарисованные связи: иначе линия «скачет» в другой
      // коридор в момент отпускания, когда срабатывает пакетный проход.
      const occupied = new OccupiedSegments();
      for (const other of props.layout.links) {
        if (other.id !== drag.id) occupied.addPath(other.points);
      }
      const points = dragRoutePoints(start, end, m.fromSide, m.toSide, via, undefined, echCards, {
        fromId: relation.from,
        toId: relation.to,
        occupied,
      });
      const d = points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
      const next: LinkPath = {
        ...base,
        relation,
        from: start,
        to: end,
        points,
        d,
        mid: relation.labelAt
          ? { ...relation.labelAt }
          : {
              x: Math.round(((start.x + end.x) / 2) * 10) / 10,
              y: Math.round(((start.y + end.y) / 2 - 12) * 10) / 10,
            },
      };
      links = props.layout.links.map((l) => (l.id === drag.id ? next : l));
    }
  } else {
    const moved = previewCards.value;
    if (moved.size === 0) links = props.layout.links;
    else {
      links = props.layout.links.map((link) => {
        const movedFrom = moved.get(link.relation.from);
        const movedTo = moved.get(link.relation.to);
        if (!movedFrom && !movedTo) return link;
        const fromCard = props.layout.cards.find((c) => c.id === link.relation.from);
        const toCard = props.layout.cards.find((c) => c.id === link.relation.to);
        if (!fromCard || !toCard) return link;
        // Якорь (грань+along на карточке) липнет при драге; оба конца тоже сдвигаем.
        return previewLink(
          link,
          movedFrom ?? fromCard,
          movedTo ?? toCard,
          fromCard,
          toCard,
        );
      });
    }
  }
  const label = labelDrag.value;
  if (!label) return links;
  return links.map((link) => (link.id === label.id ? { ...link, mid: { ...label.at } } : link));
});

/** Ручки концов выделенной связи — явный драг якоря (не mid-grab). */
const anchorEdges = computed(() => {
  const out: { id: string; from: Point; to: Point }[] = [];
  for (const id of selectedEdges.value) {
    const link = linkEdges.value.find((l) => l.id === id);
    if (!link) continue;
    out.push({
      id,
      from: link.from ?? link.points[0],
      to: link.to ?? link.points[link.points.length - 1],
    });
  }
  return out;
});

const comms = computed(() => buildComms(props.doc, props.layout));
const commsAt = computed(() =>
  comms.value ? commsPosition(props.doc, props.layout, scoreLegend.value) : null,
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

/** Рамка перетаскиваемой команды и вложенные — смещаются вместе с карточками. */
const previewFrames = computed(() => {
  const drag = dragging.value;
  if (!drag?.frameId) return props.layout.frames;
  const group = new Set(teamSubtreeIds(props.doc.teams, drag.frameId));
  return props.layout.frames.map((f) =>
    group.has(f.id) ? { ...f, x: f.x + drag.offset.x, y: f.y + drag.offset.y } : f,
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
  if (e.button === 2) {
    // Пустое место: та же панель действий, что и по тапу.
    e.stopPropagation();
    openContext(null, e);
    return;
  }
  suppressNativeDrag(e);
  const intent = backgroundIntent({
    locked: locked.value,
    button: e.button,
    pointerType: e.pointerType,
    shiftKey: e.shiftKey,
    space: spaceDown.value,
  });
  if (intent === "none") return;
  if (e.pointerType === "touch") {
    touchTap = { x: e.clientX, y: e.clientY, active: true };
    // Пустое место на таче: тап панель не открывает, её показывает долгий тап.
    clearPress();
    press = { x: e.clientX, y: e.clientY, id: "", pointerId: e.pointerId };
    pressTimer = setTimeout(() => {
      pressTimer = null;
      const p = press;
      press = null;
      if (!p) return;
      navigator.vibrate?.(8);
      touchTap = null;
      const point = clientToWorld({ clientX: p.x, clientY: p.y });
      emit("context", null, point, { x: p.x, y: p.y });
    }, LONG_PRESS_MS);
  }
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
  suppressNativeDrag(e);
  const card = props.layout.cards.find((c) => c.id === id);
  if (!card || e.button !== 0) return;
  // Замок / «несколько»: ручка не тянет связь — жест по ней переносит холст.
  if (locked.value || multiSelect.value) {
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

function selectedCardDrag(id: string): { id: string; x: number; y: number }[] | null {
  const ids = selection.value.cards;
  if (ids.length < 2 || !ids.includes(id)) return null;
  const out: { id: string; x: number; y: number }[] = [];
  for (const cardId of ids) {
    const card = props.layout.cards.find((item) => item.id === cardId);
    if (card) out.push({ id: card.id, x: card.x, y: card.y });
  }
  return out.length ? out : null;
}

function onCardDown(e: PointerEvent, id: string): void {
  const keepGroup = !isAdditive(e) && plainCardClick(selection.value, id) === "keep";
  if (e.button === 2) {
    // Linux/Windows и тачпад: панель по правой кнопке — сразу, не ждём contextmenu.
    e.stopPropagation();
    if (!keepGroup) emit("pick", { kind: "card", id }, false);
    openContext({ kind: "card", id }, e);
    return;
  }
  suppressNativeDrag(e);
  if (e.button !== 0) return;
  e.stopPropagation();
  const additive = isAdditive(e) || plainCardClick(selection.value, id) === "add";
  const direct = isDirectPointer(e);
  if (!keepGroup) emit("pick", { kind: "card", id }, additive);
  const intent = elementIntent(elementGesture(e, additive));
  if (intent === "pan") {
    // Замок / «несколько» / пробел: карточка стоит, протяжка уводит холст.
    pan.startPan(e);
    svg.value?.setPointerCapture(e.pointerId);
    if (direct) {
      tapCandidate = { target: { kind: "card", id }, x: e.clientX, y: e.clientY, moved: false };
    }
    return;
  }
  if (intent === "none") return;
  const card = props.layout.cards.find((c) => c.id === id);
  if (!card) return;
  startDrag(e, selectedCardDrag(id) ?? dragItems(card));
  if (!direct) return;
  // Тач: драг уже начался; ждём отпускания, чтобы отличить тап от перетаскивания,
  // и параллельно держим таймер меню — сдвиг его отменяет.
  tapCandidate = { target: { kind: "card", id }, x: e.clientX, y: e.clientY, moved: false };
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

/** Легенда и таблица коммуникаций: тот же драг, что у карточек, без snap. */
function onOverlayDown(e: PointerEvent, id: typeof LEGEND_DRAG_ID | typeof COMMS_DRAG_ID): void {
  suppressNativeDrag(e);
  if (e.button !== 0) return;
  e.stopPropagation();
  const intent = elementIntent(elementGesture(e));
  if (intent === "pan") {
    pan.startPan(e);
    svg.value?.setPointerCapture(e.pointerId);
    return;
  }
  if (intent === "none") return;
  const at =
    id === LEGEND_DRAG_ID
      ? legendAt.value
      : commsAt.value;
  if (!at) return;
  startDrag(e, [{ id, x: at.x, y: at.y }]);
}

function onLegendDown(e: PointerEvent): void {
  onOverlayDown(e, LEGEND_DRAG_ID);
}

function onCommsDown(e: PointerEvent): void {
  onOverlayDown(e, COMMS_DRAG_ID);
}

function overlayDragOffset(id: string): Point | null {
  const drag = dragging.value;
  if (!drag || !drag.items.some((it) => it.id === id)) return null;
  return drag.offset;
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
  if (e.button === 2) {
    e.stopPropagation();
    openContext({ kind: "edge", id }, e);
    return;
  }
  suppressNativeDrag(e);
  if (e.button !== 0) return;
  e.stopPropagation();
  const additive = isAdditive(e);
  const direct = isDirectPointer(e);
  if (direct) {
    tapCandidate = {
      target: { kind: "edge", id },
      x: e.clientX,
      y: e.clientY,
      moved: false,
    };
    // Долгое нажатие на связи — панель действий (замена контекстному меню).
    clearPress();
    press = { x: e.clientX, y: e.clientY, id, pointerId: e.pointerId };
    pressTimer = setTimeout(() => {
      pressTimer = null;
      const p = press;
      press = null;
      if (!p) return;
      navigator.vibrate?.(8);
      edgeDrag.value = null;
      tapCandidate = null;
      const point = clientToWorld({ clientX: p.x, clientY: p.y });
      emit("context", { kind: "edge", id }, point, { x: p.x, y: p.y });
    }, LONG_PRESS_MS);
  }
  emit("pick", { kind: "edge", id }, additive);
  const intent = elementIntent(elementGesture(e, additive));
  if (intent === "none") return;
  if (intent === "pan") {
    pan.startPan(e);
    svg.value?.setPointerCapture(e.pointerId);
    return;
  }
  // Линия тянется: на сдвиге вставляем изгиб там, где схватили (как в draw.io).
  beginEdgeDrag(e, id);
}

/** Начать драг связи: якорь у конца; середина/увод от хорды — via (не для прямой). */
function beginEdgeDrag(
  e: PointerEvent,
  id: string,
  index?: number,
  forceEnd?: "from" | "to",
): void {
  const relation = props.doc.relations.find((r) => r.id === id);
  if (!relation) return;
  const geom = linkEdges.value.find((p) => p.id === id);
  if (!geom) return;
  const fromCard = props.layout.cards.find((c) => c.id === relation.from);
  const toCard = props.layout.cards.find((c) => c.id === relation.to);
  if (!fromCard || !toCard) return;
  const pointer = clientToWorld(e);
  const auto = preferredSidePair(fromCard, toCard, relation.kind, relation.via);
  const model = startEdgeDrag({
    pointer,
    from: geom.from ?? geom.points[0],
    to: geom.to ?? geom.points[geom.points.length - 1],
    via: relation.via ?? [],
    fromSide: relation.fromSide ?? auto[0],
    toSide: relation.toSide ?? auto[1],
    fromAlong: relation.fromAlong,
    toAlong: relation.toAlong,
    straight: relation.line === "straight",
    existingViaIndex: index,
    forceEnd,
  });
  edgeDrag.value = {
    id,
    model,
    start: { x: e.clientX, y: e.clientY },
    moved: false,
  };
  svg.value?.setPointerCapture(e.pointerId);
}

/** Захват подписи связи: левая кнопка тащит текст всегда, правая — ничего. */
function onLabelGrab(e: PointerEvent, id: string): void {
  suppressNativeDrag(e);
  if (e.button !== 0) return;
  e.stopPropagation();
  if (locked.value || multiSelect.value || spaceDown.value) return;
  const link = linkEdges.value.find((p) => p.id === id);
  if (!link) return;
  const pointer = clientToWorld(e);
  clearTap();
  edgeDrag.value = null;
  labelDrag.value = {
    id,
    start: { x: e.clientX, y: e.clientY },
    dx: pointer.x - link.mid.x,
    dy: pointer.y - link.mid.y,
    at: { ...link.mid },
    moved: false,
  };
  svg.value?.setPointerCapture(e.pointerId);
}

function onWaypointGrab(e: PointerEvent, id: string, index: number): void {
  suppressNativeDrag(e);
  if (e.button !== 0) return;
  e.stopPropagation();
  // Сначала узел — иначе pick сбрасывал выделение via.
  emit("waypoint", id, index);
  emit("pick", { kind: "edge", id }, isAdditive(e));
  // Замок / «несколько»: изгиб не тянется — нажатие работает как панорама.
  if (locked.value || multiSelect.value || spaceDown.value) {
    pan.startPan(e);
    svg.value?.setPointerCapture(e.pointerId);
    return;
  }
  beginEdgeDrag(e, id, index);
}

/** Явный захват конца связи (якорь) — не mid-grab via. */
function onAnchorGrab(e: PointerEvent, id: string, end: "from" | "to"): void {
  suppressNativeDrag(e);
  if (e.button !== 0) return;
  e.stopPropagation();
  emit("pick", { kind: "edge", id }, isAdditive(e));
  if (locked.value || spaceDown.value) {
    pan.startPan(e);
    svg.value?.setPointerCapture(e.pointerId);
    return;
  }
  beginEdgeDrag(e, id, undefined, end);
}

function onWaypointRemove(id: string, index: number): void {
  const relation = props.doc.relations.find((r) => r.id === id);
  if (!relation?.via) return;
  emit("waypointRemove", id, index);
}

function onFrameDown(e: PointerEvent, id: string): void {
  if (e.button === 2) {
    e.stopPropagation();
    emit("pick", { kind: "team", id }, false);
    openContext({ kind: "team", id }, e);
    return;
  }
  suppressNativeDrag(e);
  if (e.button !== 0) return;
  e.stopPropagation();
  const additive = isAdditive(e);
  emit("pick", { kind: "team", id }, additive);
  const intent = elementIntent(elementGesture(e, additive));
  if (intent === "none") return;
  // Замок / «несколько»: рамка не тянет команду, протяжка переносит холст.
  if (intent === "pan") {
    pan.startPan(e);
    svg.value?.setPointerCapture(e.pointerId);
    return;
  }
  // Рамка тянет команду целиком: прямые участники и вложенные группы.
  const group = new Set(teamSubtreeIds(props.doc.teams, id));
  const members = props.layout.cards
    .filter((c) => c.person.team && group.has(c.person.team))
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
  if (labelDrag.value) {
    const drag = labelDrag.value;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y) < DRAG_THRESHOLD) return;
      drag.moved = true;
    }
    const w = clientToWorld(e);
    drag.at = { x: w.x - drag.dx, y: w.y - drag.dy };
    return;
  }
  if (edgeDrag.value) {
    const drag = edgeDrag.value;
    if (!drag.moved) {
      const threshold = isDirectPointer(e) ? TOUCH_DRAG_THRESHOLD : DRAG_THRESHOLD;
      if (Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y) < threshold) return;
      drag.moved = true;
    }
    const relation = props.doc.relations.find((r) => r.id === drag.id);
    const fromCard = relation && props.layout.cards.find((c) => c.id === relation.from);
    const toCard = relation && props.layout.cards.find((c) => c.id === relation.to);
    if (!fromCard || !toCard) return;
    drag.model = stepEdgeDrag(
      drag.model,
      { from: fromCard, to: toCard },
      clientToWorld(e),
    );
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
  const labelRoute = labelDrag.value;
  if (labelRoute) {
    labelDrag.value = null;
    if (labelRoute.moved) {
      emit("labelMove", labelRoute.id, {
        x: Math.round(labelRoute.at.x),
        y: Math.round(labelRoute.at.y),
      });
    }
  }
  const edgeRoute = edgeDrag.value;
  if (edgeRoute) {
    edgeDrag.value = null;
    if (edgeRoute.moved) {
      // Форму задаёт драг через захваченную точку; якоря на карточках —
      // автоматические. Явные грани пишем только при драге самого якоря.
      const explicit = edgeRoute.model.phase === "anchor";
      emit(
        "route",
        edgeRoute.id,
        edgeRoute.model.via,
        explicit
          ? {
              fromSide: edgeRoute.model.fromSide,
              toSide: edgeRoute.model.toSide,
              fromAlong: edgeRoute.model.fromAlong,
              toAlong: edgeRoute.model.toAlong,
            }
          : {},
      );
    }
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
      prev: { x: it.x, y: it.y },
    }));
    if (moves.length === 1) {
      emit("move", moves[0].id, moves[0].x, moves[0].y, moves[0].prev);
    } else emit("moveMany", moves);
  }
  if (drag) drag.guides = [];
  dragging.value = null;
  pan.endPan();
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
  labelDrag.value = null;
  cancelDrag();
  pan.endPan();
}

/** Границы карты вместе с легендой и таблицей — для «Вписать». */
function overlayBounds(): { origin: Point; width: number; height: number } {
  const origin = props.layout.origin ?? { x: 0, y: 0 };
  let minX = origin.x;
  let minY = origin.y;
  let maxX = origin.x + props.layout.width;
  let maxY = origin.y + props.layout.height;
  if (scoreLegend.value && legendAt.value) {
    const at = legendAt.value;
    minX = Math.min(minX, at.x);
    minY = Math.min(minY, at.y);
    maxX = Math.max(maxX, at.x + scoreLegend.value.width);
    maxY = Math.max(maxY, at.y + scoreLegend.value.height);
  }
  if (comms.value && commsAt.value) {
    const at = commsAt.value;
    minX = Math.min(minX, at.x);
    minY = Math.min(minY, at.y);
    maxX = Math.max(maxX, at.x + comms.value.width);
    maxY = Math.max(maxY, at.y + comms.value.height);
  }
  return { origin: { x: minX, y: minY }, width: maxX - minX, height: maxY - minY };
}

function fit(): void {
  fittedOnce = true;
  // На телефоне «вписать целиком» даёт нечитаемые 30%: держим нижний предел,
  // остальное — панорамой и пинчем.
  const minScale = size.value.w <= 640 ? 0.55 : undefined;
  const bounds = overlayBounds();
  pan.fit(
    size.value.w,
    size.value.h,
    bounds.width,
    bounds.height,
    bounds.origin,
    minScale,
    size.value.w <= 900 ? "start" : "center",
  );
}

/** Экранное положение панели: мировая точка через зум/сдвиг. */
const panelPos = computed(() => {
  const panel = props.panel;
  const at = panel?.at;
  if (!at) return { left: -999, top: -999 };
  const x = at.x * pan.scale.value + pan.tx.value;
  const y = at.y * pan.scale.value + pan.ty.value;
  // Связь: at уже top-left в мире — без +14, иначе панель наползает на трассу.
  if (panel.place === "topLeft") {
    return {
      left: Math.min(Math.max(8, x), Math.max(8, size.value.w - 40)),
      top: Math.min(Math.max(8, y), Math.max(8, size.value.h - 64)),
    };
  }
  return {
    left: Math.min(Math.max(8, x + 10), Math.max(8, size.value.w - 40)),
    top: Math.min(Math.max(8, y), Math.max(8, size.value.h - 64)),
  };
});

/** Идёт ли перетаскивание: родитель по Esc не сбрасывает выделение, пока тянем карточку. */
function isDragging(): boolean {
  return Boolean(dragging.value?.moved || edgeDrag.value?.moved || labelDrag.value?.moved);
}

/** Жест начат (ещё до порога moved): прячем ActionPanel, чтобы не перехватывать драг связи. */
const gestureActive = computed(() =>
  Boolean(dragging.value || edgeDrag.value || labelDrag.value || marquee.value),
);
  return {
    host,
    svg,
    size,
    pan,
    locked,
    toggleLock,
    multiSelect,
    toggleMultiSelect,
    scoreLegend,
    legendAt,
    selection,
    selectedCards,
    selectedEdges,
    selectedTeams,
    waypointEdges,
    anchorEdges,
    linkEdges,
    comms,
    commsAt,
    marquee,
    marqueeRect,
    orderedFrames,
    orderedCards,
    linking,
    linkTarget,
    spaceDown,
    dragging,
    panelPos,
    pathOf,
    fit,
    applyCamera,
    getCamera,
    setPresentationLock,
    isDragging,
    gestureActive,
    pointerWorld,
    overlayDragOffset,
    onWheel,
    onMiniNavigate,
    onContextMenu,
    onCanvasTouchDown,
    onBackgroundDown,
    onLinkStart,
    onCardDown,
    onLegendDown,
    onCommsDown,
    onEdgeDown,
    onFrameDown,
    onLabelGrab,
    onWaypointGrab,
    onWaypointRemove,
    onAnchorGrab,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
  };
}
