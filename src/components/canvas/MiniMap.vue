<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useAppLocale } from "@/composables/useAppLocale";
import { tt } from "@/constants/tooltipMessages";
import { ChevronDown, Map } from "@lucide/vue";
import type { LayoutResult } from "@/core/layout";
import {
  centerOn,
  loadMinimapCollapsed,
  minimapBox,
  saveMinimapCollapsed,
} from "@/core/render/minimap";

/**
 * Миникарта: вся карта в масштабе плюс рамка видимой области.
 * Клик и протяжка переносят центр вида; саму карту можно свернуть.
 * `embedded` — внутри панели инструментов (без своего absolute).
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
    embedded?: boolean;
  }>(),
  { width: 150, embedded: false },
);

const emit = defineEmits<{ navigate: [tx: number, ty: number] }>();

const { locale } = useAppLocale();
function ttT(key: string): string {
  return tt(key, locale.value);
}

const collapsed = ref(loadMinimapCollapsed());
watch(collapsed, (next) => saveMinimapCollapsed(next));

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

function toggleCollapsed(): void {
  collapsed.value = !collapsed.value;
}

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
  <div class="minimap-host" :class="{ collapsed, embedded }">
    <button
      v-if="collapsed"
      type="button"
      class="minimap-open"
      :aria-label="ttT('minimap.show')"
      :title="ttT('minimap.show')"
      @pointerdown.stop
      @click.stop="toggleCollapsed"
    >
      <Map class="minimap-open-icon" :size="14" aria-hidden="true" />
      <span>{{ ttT("minimap.label") }}</span>
    </button>

    <div v-else class="minimap-panel">
      <button
        type="button"
        class="minimap-collapse"
        :aria-label="ttT('minimap.collapse')"
        :title="ttT('minimap.collapse')"
        @click="toggleCollapsed"
      >
        <ChevronDown :size="14" aria-hidden="true" />
      </button>
      <svg
        class="minimap"
        :width="width"
        :height="height"
        :viewBox="`0 0 ${width} ${height}`"
        role="img"
        :aria-label="ttT('minimap.aria')"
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
    </div>
  </div>
</template>

<style scoped>
.minimap-host {
  position: absolute;
  right: 10px;
  bottom: 48px;
  z-index: 2;
}
.minimap-host.embedded {
  position: static;
  right: auto;
  bottom: auto;
  z-index: auto;
}
.minimap-panel {
  position: relative;
}
.minimap {
  display: block;
  cursor: crosshair;
  touch-action: none;
  border-radius: 6px;
  width: 100%;
  max-width: 148px;
  height: auto;
  max-height: min(200px, 32vh);
}
.minimap-collapse {
  position: absolute;
  top: 4px;
  right: 4px;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  border-radius: 5px;
  background: color-mix(in srgb, var(--pm-surface, #fff) 92%, transparent);
  color: var(--pm-ink-muted, #57606a);
  cursor: pointer;
}
.minimap-collapse:hover,
.minimap-collapse:focus-visible {
  color: var(--pm-ink, #1f2328);
  border-color: var(--pm-selection, #0969da);
}
.minimap-open {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font: 12px system-ui, sans-serif;
  padding: 5px 9px;
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  border-radius: 8px;
  background: color-mix(in srgb, var(--pm-surface, #fff) 92%, transparent);
  color: var(--pm-ink, #1f2328);
  cursor: pointer;
  box-shadow: 0 1px 2px color-mix(in srgb, var(--pm-ink, #1f2328) 8%, transparent);
}
.minimap-host.embedded .minimap-open {
  box-shadow: none;
  width: 100%;
  justify-content: center;
}
.minimap-open:hover,
.minimap-open:focus-visible {
  border-color: var(--pm-selection, #0969da);
}
.minimap-open-icon {
  flex-shrink: 0;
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
  /* На телефоне миникарту не прячем — вписываем в экран: SVG масштабируется по ширине. */
  .minimap {
    width: min(150px, calc(100vw - 40px));
    height: auto;
  }
}
</style>
