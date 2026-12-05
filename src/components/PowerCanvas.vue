<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import PersonCard from "./PersonCard.vue";
import TeamFrameNode from "./canvas/TeamFrameNode.vue";
import ReportEdge from "./canvas/ReportEdge.vue";
import InfluenceEdge from "./canvas/InfluenceEdge.vue";
import EdgeHits from "./canvas/EdgeHits.vue";
import CanvasLegend from "./canvas/CanvasLegend.vue";
import MiniMap from "./canvas/MiniMap.vue";
import CommsTable from "./canvas/CommsTable.vue";
import { usePanZoom } from "@/composables/usePanZoom";
import { buildComms, COMMS_GAP } from "@/core/render/comms";
import { elbowPolyline, reportEdges, type LayoutResult, type Point } from "@/core/layout/layout";
import type { PowerMapDoc } from "@/core/model/doc";
import {
  emptySelection,
  normalizeRect,
  targetsInRect,
  type EdgeGeometry,
  type HitContext,
  type Selection,
  type Target,
} from "@/core/selection";

const props = defineProps<{ doc: PowerMapDoc; layout: LayoutResult; selection?: Selection }>();
const emit = defineEmits<{
  pick: [target: Target | null, additive: boolean];
  marquee: [selection: Selection, additive: boolean];
  /** Перетаскивание закончено — только здесь меняем документ. */
  move: [id: string, x: number, y: number];
}>();

const host = ref<HTMLElement | null>(null);
const svg = ref<SVGSVGElement | null>(null);
const size = ref({ w: 800, h: 600 });
const pan = usePanZoom();

interface DragState {
  id: string;
  /** Смещение курсора от левого верхнего угла карточки, в мировых координатах. */
  dx: number;
  dy: number;
  /** Экранная точка нажатия — для порога «это ещё клик». */
  start: Point;
  /** Позиция карточки до перетаскивания. */
  origin: Point;
  /** Накопленное смещение в мировых координатах — предпросмотр, без пересчёта раскладки. */
  offset: Point;
  moved: boolean;
}

const DRAG_THRESHOLD = 3;
const dragging = ref<DragState | null>(null);
const marquee = ref<{ from: Point; current: Point; additive: boolean } | null>(null);
const spaceDown = ref(false);

const selection = computed<Selection>(() => props.selection ?? emptySelection());
const selectedCards = computed(() => new Set(selection.value.cards));
const selectedEdges = computed(() => new Set(selection.value.edges));
const selectedTeams = computed(() => new Set(selection.value.teams));


let observer: ResizeObserver | null = null;

onMounted(() => {
  window.addEventListener("keydown", onKeyDown);
  window.addEventListener("keyup", onKeyUp);
  if (!host.value) return;
  observer = new ResizeObserver(() => {
    const r = host.value!.getBoundingClientRect();
    size.value = { w: r.width, h: r.height };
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

function clientToWorld(e: PointerEvent): Point {
  const o = origin();
  return pan.screenToWorld(e.clientX - o.left, e.clientY - o.top);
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

const reportEdgesList = computed(() => reportEdges(props.doc, props.layout));

const influenceEdges = computed(() => props.layout.influences);
const comms = computed(() => buildComms(props.doc, props.layout));
const commsY = computed(
  () => (props.layout.origin?.y ?? 0) + props.layout.height + COMMS_GAP,
);

const hitContext = computed<HitContext>(() => {
  const edges: EdgeGeometry[] = [
    ...props.layout.influences.map((p) => ({ id: p.id, points: p.points })),
    ...reportEdgesList.value.map((e) => ({ id: e.id, points: e.points })),
  ];
  return { cards: props.layout.cards, frames: props.layout.frames, edges };
});

const marqueeRect = computed(() => (marquee.value ? normalizeRect(marquee.value.from, marquee.value.current) : null));

function onBackgroundDown(e: PointerEvent): void {
  const wantPan = e.button === 1 || spaceDown.value;
  if (e.button !== 0 && e.button !== 1) return;
  if (wantPan) {
    pan.startPan(e);
    svg.value?.setPointerCapture(e.pointerId);
    return;
  }
  marquee.value = { from: clientToWorld(e), current: clientToWorld(e), additive: isAdditive(e) };
  svg.value?.setPointerCapture(e.pointerId);
}

function onCardDown(e: PointerEvent, id: string): void {
  if (e.button !== 0) return;
  e.stopPropagation();
  const additive = isAdditive(e);
  emit("pick", { kind: "card", id }, additive);
  if (spaceDown.value) {
    pan.startPan(e);
    svg.value?.setPointerCapture(e.pointerId);
    return;
  }
  if (additive) return;
  const card = props.layout.cards.find((c) => c.id === id);
  if (!card) return;
  const w = clientToWorld(e);
  dragging.value = {
    id,
    dx: w.x - card.x,
    dy: w.y - card.y,
    start: { x: e.clientX, y: e.clientY },
    origin: { x: card.x, y: card.y },
    offset: { x: 0, y: 0 },
    moved: false,
  };
  svg.value?.setPointerCapture(e.pointerId);
}

function onEdgeDown(e: PointerEvent, id: string): void {
  if (e.button !== 0) return;
  e.stopPropagation();
  emit("pick", { kind: "edge", id }, isAdditive(e));
}

function onFrameDown(e: PointerEvent, id: string): void {
  if (e.button !== 0) return;
  e.stopPropagation();
  emit("pick", { kind: "team", id }, isAdditive(e));
}

function onPointerMove(e: PointerEvent): void {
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
    drag.offset = { x: w.x - drag.dx - drag.origin.x, y: w.y - drag.dy - drag.origin.y };
    return;
  }
  if (marquee.value) {
    marquee.value = { ...marquee.value, current: clientToWorld(e) };
    return;
  }
  pan.movePan(e);
}

function onPointerUp(): void {
  if (marquee.value) {
    const rect = normalizeRect(marquee.value.from, marquee.value.current);
    const tiny = rect.width < 4 && rect.height < 4;
    if (tiny) emit("pick", null, false);
    else emit("marquee", targetsInRect(hitContext.value, rect), marquee.value.additive);
    marquee.value = null;
  }
  const drag = dragging.value;
  if (drag?.moved) {
    emit("move", drag.id, drag.origin.x + drag.offset.x, drag.origin.y + drag.offset.y);
  }
  dragging.value = null;
  pan.endPan();
}

function fit(): void {
  pan.fit(size.value.w, size.value.h, props.layout.width, props.layout.height, props.layout.origin);
}

/** Идёт ли перетаскивание: родитель по Esc не сбрасывает выделение, пока тянем карточку. */
function isDragging(): boolean {
  return Boolean(dragging.value?.moved);
}

defineExpose({ fit, isDragging });
</script>

<template>
  <div ref="host" class="canvas-host">
    <svg
      ref="svg"
      :width="size.w"
      :height="size.h"
      :class="{ grab: spaceDown }"
      @wheel="onWheel"
      @pointerdown="onBackgroundDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <defs>
        <marker id="pm-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
          <path d="M 0 0 L 8 4 L 0 8 z" fill="context-stroke" />
        </marker>
      </defs>
      <g :transform="pan.transform.value">
        <g class="frames">
          <TeamFrameNode
            v-for="f in layout.frames"
            :key="f.id"
            :frame="f"
            :selected="selectedTeams.has(f.id)"
            @press="onFrameDown"
          />
        </g>
        <g class="edges">
          <ReportEdge
            v-for="p in reportEdgesList"
            :key="`r${p.id}`"
            :edge="p"
            :selected="selectedEdges.has(p.id)"
          />
          <InfluenceEdge
            v-for="p in influenceEdges"
            :key="`i${p.id}`"
            :path="p"
            :selected="selectedEdges.has(p.id)"
          />
        </g>
        <EdgeHits
          :reports="reportEdgesList"
          :influences="influenceEdges"
          @press="onEdgeDown"
        />
        <CommsTable v-if="comms" :block="comms" :y="commsY" />
        <PersonCard
          v-for="card in layout.cards"
          :key="card.id"
          :card="card"
          :selected="selectedCards.has(card.id)"
          :drag="dragging?.id === card.id ? dragging.offset : null"
          @pointerdown="onCardDown($event, card.id)"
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
    <CanvasLegend :visible="doc.people.some((p) => p.attitude)" />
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
      <button type="button" @click="fit">Вписать</button>
      <button type="button" @click="pan.reset()">100%</button>
      <span class="zoom">{{ Math.round(pan.scale.value * 100) }}%</span>
    </div>
    <p class="hint">рамка — выделение · Shift — добавить · пробел или средняя кнопка — панорама</p>
  </div>
</template>

<style scoped>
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
  left: 10px;
  top: 8px;
  margin: 0;
  font: 11px system-ui, sans-serif;
  color: var(--pm-edge, #8c959f);
  pointer-events: none;
}
</style>
