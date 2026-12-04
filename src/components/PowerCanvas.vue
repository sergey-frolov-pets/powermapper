<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import PersonCard from "./PersonCard.vue";
import { usePanZoom } from "@/composables/usePanZoom";
import type { LayoutResult } from "@/core/layout/layout";
import type { PowerMapDoc } from "@/core/model/doc";

const props = defineProps<{ doc: PowerMapDoc; layout: LayoutResult; selected?: string | null }>();
const emit = defineEmits<{
  move: [id: string, x: number, y: number];
  select: [id: string | null];
}>();

const host = ref<HTMLElement | null>(null);
const svg = ref<SVGSVGElement | null>(null);
const size = ref({ w: 800, h: 600 });
const pan = usePanZoom();

const dragging = ref<{ id: string; dx: number; dy: number } | null>(null);

const ATTITUDE: Record<string, string> = {
  "++": "#1a7f37",
  "+": "#4ac26b",
  "0": "#8c959f",
  "-": "#f0883e",
  "--": "#cf222e",
};

let observer: ResizeObserver | null = null;

onMounted(() => {
  if (!host.value) return;
  observer = new ResizeObserver(() => {
    const r = host.value!.getBoundingClientRect();
    size.value = { w: r.width, h: r.height };
  });
  observer.observe(host.value);
  const r = host.value.getBoundingClientRect();
  size.value = { w: r.width, h: r.height };
});

onBeforeUnmount(() => observer?.disconnect());

function origin(): { left: number; top: number } {
  const r = svg.value!.getBoundingClientRect();
  return { left: r.left, top: r.top };
}

function onWheel(e: WheelEvent): void {
  pan.onWheel(e, origin());
}

function onBackgroundDown(e: PointerEvent): void {
  if (e.button !== 0) return;
  emit("select", null);
  pan.startPan(e);
  svg.value?.setPointerCapture(e.pointerId);
}

function onCardDown(e: PointerEvent, id: string): void {
  if (e.button !== 0) return;
  e.stopPropagation();
  emit("select", id);
  const card = props.layout.cards.find((c) => c.id === id);
  if (!card) return;
  const o = origin();
  const w = pan.screenToWorld(e.clientX - o.left, e.clientY - o.top);
  dragging.value = { id, dx: w.x - card.x, dy: w.y - card.y };
  svg.value?.setPointerCapture(e.pointerId);
}

function onPointerMove(e: PointerEvent): void {
  if (dragging.value) {
    const o = origin();
    const w = pan.screenToWorld(e.clientX - o.left, e.clientY - o.top);
    emit("move", dragging.value.id, w.x - dragging.value.dx, w.y - dragging.value.dy);
    return;
  }
  pan.movePan(e);
}

function onPointerUp(): void {
  dragging.value = null;
  pan.endPan();
}

function fit(): void {
  pan.fit(size.value.w, size.value.h, props.layout.width, props.layout.height);
}

function elbowPath(x1: number, y1: number, x2: number, y2: number, midY: number, midX?: number): string {
  if (midX !== undefined) return `M ${x1} ${y1} H ${midX} V ${y2} H ${x2}`;
  return `M ${x1} ${y1} V ${midY} H ${x2} V ${y2}`;
}

const reportPaths = computed(() => {
  const byPair = new Map<string, { style: string }>();
  for (const r of props.doc.relations) {
    if (r.kind === "reports") byPair.set(`${r.from}\u0000${r.to}`, { style: r.style ?? "solid" });
  }
  return props.layout.elbows.map((e) => {
    const key = `${e.from ?? ""}\u0000${e.to ?? ""}`;
    const style = byPair.get(key)?.style ?? "solid";
    return {
      d: elbowPath(e.x1, e.y1, e.x2, e.y2, e.midY, e.midX),
      dashed: style !== "solid",
    };
  });
});

defineExpose({ fit });
</script>

<template>
  <div ref="host" class="canvas-host">
    <svg
      ref="svg"
      :width="size.w"
      :height="size.h"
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
          <g v-for="f in layout.frames" :key="f.id">
            <rect
              :x="f.x"
              :y="f.y"
              :width="f.width"
              :height="f.height"
              rx="14"
              :fill="f.fill"
              fill-opacity="0.55"
              :stroke="f.stroke"
              stroke-dasharray="4 3"
            />
            <text :x="f.x + 14" :y="f.y + 15" :fill="f.stroke" class="frame-label">{{ f.label }}</text>
          </g>
        </g>
        <g class="edges">
          <path
            v-for="(p, i) in reportPaths"
            :key="`r${i}`"
            :d="p.d"
            :class="{ dashed: p.dashed }"
            class="report"
            marker-end="url(#pm-arrow)"
          />
          <g v-for="(p, i) in layout.influences" :key="`i${i}`" class="influence">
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
        <PersonCard
          v-for="card in layout.cards"
          :key="card.id"
          :card="card"
          :selected="card.id === props.selected"
          @pointerdown="onCardDown($event, card.id)"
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
  </div>
</template>

<style scoped>
.canvas-host {
  position: relative;
  height: 100%;
  min-height: 420px;
  background: #ffffff;
  background-image: radial-gradient(#e5e8eb 1px, transparent 1px);
  background-size: 20px 20px;
  overflow: hidden;
  border: 1px solid #d0d7de;
  border-radius: 10px;
  touch-action: none;
}
svg {
  display: block;
}
.report {
  fill: none;
  stroke: #8c959f;
  stroke-width: 1.4;
}
.report.dashed {
  stroke-dasharray: 5 4;
}
.influence path {
  stroke-width: 1.8;
}
.influence text {
  font: 11px system-ui, sans-serif;
  paint-order: stroke;
  stroke: #fff;
  stroke-width: 3px;
}
.tools {
  position: absolute;
  right: 10px;
  bottom: 10px;
  display: flex;
  gap: 6px;
  align-items: center;
  background: rgb(255 255 255 / 92%);
  border: 1px solid #d0d7de;
  border-radius: 8px;
  padding: 6px 8px;
}
button {
  font: 12px system-ui, sans-serif;
  padding: 4px 8px;
  border: 1px solid #d0d7de;
  border-radius: 6px;
  background: #f6f8fa;
  cursor: pointer;
}
.frame-label {
  font: 600 11px system-ui, sans-serif;
}
.legend {
  position: absolute;
  left: 10px;
  bottom: 10px;
  display: flex;
  gap: 10px;
  background: rgb(255 255 255 / 92%);
  border: 1px solid #d0d7de;
  border-radius: 8px;
  padding: 6px 10px;
  font: 11px system-ui, sans-serif;
  color: #57606a;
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
  color: #57606a;
  min-width: 40px;
  text-align: right;
}
</style>
