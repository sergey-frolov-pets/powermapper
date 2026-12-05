<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import PersonCard from "./PersonCard.vue";
import { usePanZoom } from "@/composables/usePanZoom";
import { elbowPolyline, type LayoutResult, type Point } from "@/core/layout/layout";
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
  move: [id: string, x: number, y: number];
  pick: [target: Target | null, additive: boolean];
  marquee: [selection: Selection, additive: boolean];
}>();

const host = ref<HTMLElement | null>(null);
const svg = ref<SVGSVGElement | null>(null);
const size = ref({ w: 800, h: 600 });
const pan = usePanZoom();

const dragging = ref<{ id: string; dx: number; dy: number } | null>(null);
const marquee = ref<{ from: Point; current: Point; additive: boolean } | null>(null);
const spaceDown = ref(false);

const selection = computed<Selection>(() => props.selection ?? emptySelection());
const selectedCards = computed(() => new Set(selection.value.cards));
const selectedEdges = computed(() => new Set(selection.value.edges));
const selectedTeams = computed(() => new Set(selection.value.teams));

const ATTITUDE: Record<string, string> = {
  "++": "var(--pm-attitude-plusplus, #1a7f37)",
  "+": "var(--pm-attitude-plus, #4ac26b)",
  "0": "var(--pm-attitude-0, #8c959f)",
  "-": "var(--pm-attitude-minus, #f0883e)",
  "--": "var(--pm-attitude-minusminus, #cf222e)",
};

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

function onKeyDown(e: KeyboardEvent): void {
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

function onWheel(e: WheelEvent): void {
  pan.onWheel(e, origin());
}

function pathOf(points: Point[]): string {
  return points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
}

function elbowPath(x1: number, y1: number, x2: number, y2: number, midY: number, midX?: number): string {
  if (midX !== undefined) return `M ${x1} ${y1} H ${midX} V ${y2} H ${x2}`;
  return `M ${x1} ${y1} V ${midY} H ${x2} V ${y2}`;
}

interface RenderedEdge {
  id: string;
  d: string;
  points: Point[];
  dashed: boolean;
}

const reportEdges = computed<RenderedEdge[]>(() => {
  const idByPair = new Map<string, string>();
  for (const r of props.doc.relations) {
    if (r.kind === "reports") idByPair.set(`${r.from}\u0000${r.to}`, r.id);
  }
  return props.layout.elbows.map((e, index) => {
    const points = elbowPolyline(e);
    const key = `${e.from ?? ""}\u0000${e.to ?? ""}`;
    const id = idByPair.get(key) ?? `reports:${e.from ?? index}>${e.to ?? index}`;
    const style = props.doc.relations.find((r) => r.id === id)?.style ?? "solid";
    return {
      id,
      d: elbowPath(e.x1, e.y1, e.x2, e.y2, e.midY, e.midX),
      points,
      dashed: style !== "solid",
    };
  });
});

const influenceEdges = computed(() => props.layout.influences);

const hitContext = computed<HitContext>(() => {
  const edges: EdgeGeometry[] = [
    ...props.layout.influences.map((p) => ({ id: p.id, points: p.points })),
    ...reportEdges.value.map((e) => ({ id: e.id, points: e.points })),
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
  dragging.value = { id, dx: w.x - card.x, dy: w.y - card.y };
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
    const w = clientToWorld(e);
    emit("move", dragging.value.id, w.x - dragging.value.dx, w.y - dragging.value.dy);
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
  dragging.value = null;
  pan.endPan();
}

function fit(): void {
  pan.fit(size.value.w, size.value.h, props.layout.width, props.layout.height);
}

defineExpose({ fit });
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
          <g
            v-for="f in layout.frames"
            :key="f.id"
            :class="{ selected: selectedTeams.has(f.id) }"
            @pointerdown="onFrameDown($event, f.id)"
          >
            <rect
              :x="f.x"
              :y="f.y"
              :width="f.width"
              :height="f.height"
              rx="14"
              :fill="f.fill"
              :stroke="f.stroke"
              stroke-dasharray="4 3"
            />
            <text :x="f.x + 14" :y="f.y + 15" class="frame-label">{{ f.label }}</text>
          </g>
        </g>
        <g class="edges">
          <path
            v-for="p in reportEdges"
            :key="`r${p.id}`"
            :d="p.d"
            :class="{ dashed: p.dashed, selected: selectedEdges.has(p.id) }"
            class="report"
            marker-end="url(#pm-arrow)"
          />
          <g
            v-for="p in influenceEdges"
            :key="`i${p.id}`"
            class="influence"
            :class="{ selected: selectedEdges.has(p.id) }"
          >
            <path
              :d="p.d"
              :stroke="p.color"
              :stroke-dasharray="p.dashed ? '6 4' : undefined"
              fill="none"
              marker-end="url(#pm-arrow)"
              :class="{ reverse: p.both }"
            />
            <text v-if="p.relation.label" :x="p.mid.x" :y="p.mid.y" text-anchor="middle" :fill="p.color">
              {{ p.relation.label }}
            </text>
          </g>
        </g>
        <g class="edge-hits">
          <path
            v-for="p in reportEdges"
            :key="`rh${p.id}`"
            :d="p.d"
            class="edge-hit"
            @pointerdown="onEdgeDown($event, p.id)"
          />
          <path
            v-for="p in influenceEdges"
            :key="`ih${p.id}`"
            :d="p.d"
            class="edge-hit"
            @pointerdown="onEdgeDown($event, p.id)"
          />
        </g>
        <PersonCard
          v-for="card in layout.cards"
          :key="card.id"
          :card="card"
          :selected="selectedCards.has(card.id)"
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
    <div v-if="doc.people.some((p) => p.attitude)" class="legend">
      <span v-for="(color, key) in ATTITUDE" :key="key" class="chip">
        <i :style="{ background: color }" />{{ key }}
      </span>
    </div>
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
.frames rect {
  fill-opacity: var(--pm-frame-opacity, 0.55);
}
.frames g.selected rect {
  stroke-dasharray: none;
  stroke-width: 2.4;
  fill-opacity: calc(var(--pm-frame-opacity, 0.55) * 1.8);
}
.frames g {
  cursor: pointer;
}
.edge-hit {
  fill: none;
  stroke: transparent;
  stroke-width: 14;
  pointer-events: stroke;
  cursor: pointer;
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
.legend {
  position: absolute;
  left: 10px;
  bottom: 10px;
  display: flex;
  gap: 10px;
  background: color-mix(in srgb, var(--pm-surface, #fff) 92%, transparent);
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  border-radius: 8px;
  padding: 6px 10px;
  font: 11px system-ui, sans-serif;
  color: var(--pm-ink-muted, #57606a);
}
.chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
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
