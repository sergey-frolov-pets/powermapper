<script setup lang="ts">
import { computed, ref } from "vue";
import type { LayoutResult } from "@/core/layout/layout";
import { centerOn, minimapBox } from "@/core/render/minimap";

/**
 * Миникарта: вся карта в масштабе плюс рамка видимой области.
 * Клик и протяжка переносят центр вида; сама карта в подложке `pointer-events` не глушит.
 */
const props = withDefaults(
  defineProps<{
    layout: LayoutResult;
    scale: number;
    tx: number;
    ty: number;
    viewWidth: number;
    viewHeight: number;
    width?: number;
  }>(),
  { width: 150 },
);

const emit = defineEmits<{ navigate: [tx: number, ty: number] }>();

const box = computed(() =>
  minimapBox({
    layoutWidth: props.layout.width,
    layoutHeight: props.layout.height,
    origin: props.layout.origin,
    width: props.width,
    scale: props.scale,
    tx: props.tx,
    ty: props.ty,
    viewWidth: props.viewWidth,
    viewHeight: props.viewHeight,
  }),
);
const k = computed(() => box.value.k);
const height = computed(() => box.value.height);
const view = computed(() => box.value.view);

const dragging = ref(false);
const origin = computed(() => props.layout.origin ?? { x: 0, y: 0 });

function moveTo(event: PointerEvent): void {
  const host = event.currentTarget as SVGSVGElement | null;
  if (!host) return;
  const r = host.getBoundingClientRect();
  const toWorldX = Math.min(props.layout.width, Math.max(0, (event.clientX - r.left) / k.value));
  const toWorldY = Math.min(props.layout.height, Math.max(0, (event.clientY - r.top) / k.value));
  const worldX = toWorldX + origin.value.x;
  const worldY = toWorldY + origin.value.y;
  const next = centerOn(worldX, worldY, props.scale, props.viewWidth, props.viewHeight);
  emit("navigate", next.tx, next.ty);
}

function onDown(event: PointerEvent): void {
  dragging.value = true;
  (event.currentTarget as SVGSVGElement).setPointerCapture(event.pointerId);
  moveTo(event);
}

function onMove(event: PointerEvent): void {
  if (dragging.value) moveTo(event);
}

function onUp(): void {
  dragging.value = false;
}
</script>

<template>
  <svg
    class="minimap"
    :width="width"
    :height="height"
    :viewBox="`0 0 ${width} ${height}`"
    role="img"
    aria-label="Обзор карты"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="onUp"
  >
    <rect class="paper" x="0" y="0" :width="width" :height="height" rx="4" />
    <g class="mini-frames">
      <rect
        v-for="f in layout.frames"
        :key="f.id"
        :x="(f.x - origin.x) * k"
        :y="(f.y - origin.y) * k"
        :width="f.width * k"
        :height="f.height * k"
        rx="2"
        :fill="f.fill"
        fill-opacity="0.35"
        :stroke="f.stroke"
        stroke-width="0.5"
      />
    </g>
    <g class="mini-cards">
      <rect
        v-for="c in layout.cards"
        :key="c.id"
        :x="(c.x - origin.x) * k"
        :y="(c.y - origin.y) * k"
        :width="Math.max(1.5, c.width * k)"
        :height="Math.max(1.5, c.height * k)"
        rx="1"
      />
    </g>
    <rect class="viewport" :x="view.x" :y="view.y" :width="view.w" :height="view.h" rx="3" />
  </svg>
</template>

<style scoped>
.minimap {
  position: absolute;
  right: 10px;
  bottom: 48px;
  cursor: crosshair;
  touch-action: none;
  border-radius: 6px;
  opacity: 0.85;
  transition: opacity 120ms ease;
}
.minimap:hover,
.minimap:focus-within {
  opacity: 1;
}
.paper {
  fill: color-mix(in srgb, var(--pm-surface, #fff) 90%, transparent);
  stroke: var(--pm-card-stroke, #d0d7de);
  stroke-width: 1;
}
.mini-cards rect {
  fill: color-mix(in srgb, var(--pm-ink, #1f2328) 55%, transparent);
}
.viewport {
  fill: color-mix(in srgb, var(--pm-selection, #0969da) 8%, transparent);
  stroke: var(--pm-selection, #0969da);
  stroke-width: 1.2;
  pointer-events: none;
}
@container (max-width: 520px) {
  .minimap {
    display: none;
  }
}
</style>
