<script setup lang="ts">
/**
 * Всплывающая панель иконок у карточки, связи, группы или пустого места
 * (BL-166 / BL-197 / BL-204 / BL-214 / BL-227). Компактная колонка; подписи — тултипы.
 * Держится за грип-шапку: панель можно оттащить от объекта, позиция живёт до
 * смены объекта (panelKey), в документ и в память не пишется.
 */
import { computed, ref, watch } from "vue";

import ActionPanelButton from "./ActionPanelButton.vue";
import { useAppLocale } from "@/composables/useAppLocale";
import { tt } from "@/constants/tooltipMessages";
import type { PanelAction, PanelIcon } from "@/core/edit/panel";

const { locale } = useAppLocale();
const tDrag = computed(() => tt("panel.drag", locale.value));

const props = defineProps<{
  left: number;
  top: number;
  actions: PanelAction[];
  /** Ключ панели: другой объект или новый жест — смещение драга сбрасывается. */
  panelKey?: string;
}>();

const emit = defineEmits<{ (e: "action", id: string): void }>();

/** Смещение от точки привязки: только для текущего открытия. */
const shift = ref({ x: 0, y: 0 });
watch(
  () => props.panelKey,
  () => {
    shift.value = { x: 0, y: 0 };
  },
);

let drag: { id: number; x: number; y: number; dx: number; dy: number } | null = null;

function onGripDown(e: PointerEvent): void {
  if (e.button !== 0) return;
  e.stopPropagation();
  e.preventDefault();
  const el = e.currentTarget as HTMLElement | null;
  el?.setPointerCapture?.(e.pointerId);
  drag = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: shift.value.x, dy: shift.value.y };
}

function onGripMove(e: PointerEvent): void {
  if (!drag || drag.id !== e.pointerId) return;
  e.stopPropagation();
  shift.value = { x: drag.dx + e.clientX - drag.x, y: drag.dy + e.clientY - drag.y };
}

function onGripUp(e: PointerEvent): void {
  if (!drag || drag.id !== e.pointerId) return;
  e.stopPropagation();
  drag = null;
}

/** Линейные иконки 16×16: один путь или несколько. */
const ICONS: Record<PanelIcon, string[]> = {
  boss: ["M8 2.6a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4", "M4 13.6c0-2 1.8-3.4 4-3.4s4 1.4 4 3.4", "M8 0.6v2.2"],
  colleague: ["M5.4 3.4a2 2 0 1 0 0 4 2 2 0 0 0 0-4", "M2 13.4c0-1.9 1.5-3.2 3.4-3.2s3.4 1.3 3.4 3.2", "M11 8h4", "M13 6v4"],
  subordinate: ["M8 3a2.2 2.2 0 1 0 0 4.4A2.2 2.2 0 0 0 8 3", "M4 10.6c0-1.9 1.8-3.2 4-3.2s4 1.3 4 3.2", "M8 11.6v3.6", "M6.4 13.6 8 15.2l1.6-1.6"],
  link: ["M6.2 9.8 9.8 6.2", "M7.4 4.2l1.2-1.2a2.4 2.4 0 0 1 3.4 3.4L10.8 7.6", "M5.2 8.4l-1.2 1.2a2.4 2.4 0 0 0 3.4 3.4l1.2-1.2"],
  copy: ["M5.5 5.5h8v8h-8z", "M2.5 10.5v-8h8"],
  paste: ["M5.2 2.8h5.6v2.2H5.2z", "M3.2 4.2h9.6v9.6H3.2z", "M6 8.2h4", "M6 10.6h4"],
  trash: ["M2.6 4.3h10.8", "M6.2 4.3V2.8h3.6v1.5", "M4.2 4.3l.6 9h6.4l.6-9"],
  props: ["M2.5 4.5h11", "M2.5 11.5h11", "M5.8 2.7v3.6", "M10.2 9.7v3.6"],
  group: ["M2.4 4.4h4l1 1.5h6.2v7H2.4z", "M8 8v3.6", "M6.2 9.8h3.6"],
  subgroup: ["M2.4 4.4h4l1 1.5h6.2v7H2.4z", "M5 10.6h3v2.2H5z", "M9.6 8.4h2.6v2.2H9.6z"],
  plus: ["M8 3v10", "M3 8h10"],
  minus: ["M3 8h10"],
  /* Крестовина «переместить»: понятнее, чем текст с плюсом. */
  "text-move": [
    "M8 2.4v11.2",
    "M2.4 8h11.2",
    "M6.2 4.2 8 2.4l1.8 1.8",
    "M6.2 11.8 8 13.6l1.8-1.8",
    "M4.2 6.2 2.4 8l1.8 1.8",
    "M11.8 6.2 13.6 8l-1.8 1.8",
  ],
  /* Круговая стрелка «перерисовать»: сбросить ручные изгибы связи. */
  redraw: [
    "M13.2 8a5.2 5.2 0 1 1-1.6-3.8",
    "M13.4 1.8v2.6h-2.6",
  ],
  import: ["M2.4 4.4h4l1 1.5h6.2v7H2.4z", "M8 7.4v4.2", "M6.2 9.6 8 11.4l1.8-1.8"],
  levels: ["M2.4 3.6h11.2", "M5 8h8.6", "M7.6 12.4h6"],
};
</script>

<template>
  <div
    class="action-panel"
    :style="{ left: `${left + shift.x}px`, top: `${top + shift.y}px` }"
    @pointerdown.stop
    @click.stop
  >
    <div
      class="grip"
      role="button"
      tabindex="-1"
      :aria-label="tDrag"
      :title="tDrag"
      @pointerdown="onGripDown"
      @pointermove="onGripMove"
      @pointerup="onGripUp"
      @pointercancel="onGripUp"
    >
      <span class="grip-dot" aria-hidden="true" /><span class="grip-dot" aria-hidden="true" /><span class="grip-dot" aria-hidden="true" />
      <span class="grip-dot" aria-hidden="true" /><span class="grip-dot" aria-hidden="true" /><span class="grip-dot" aria-hidden="true" />
    </div>
    <ActionPanelButton
      v-for="a in actions"
      :id="a.id"
      :key="a.id"
      :title="a.title"
      :danger="a.danger"
      :disabled="a.disabled"
      :paths="ICONS[a.icon]"
      @action="(id) => emit('action', id)"
    />
  </div>
</template>

<style scoped>
.action-panel {
  position: absolute;
  z-index: 6;
  /* Узкая колонка: панель держится по кнопкам; при скроллбаре кнопки
     остаются по центру (align-items), грип тянется на всю ширину. */
  width: max-content;
  align-items: center;
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 3px;
  max-height: 70vh;
  overflow-y: auto;
  scrollbar-width: none;
  border-radius: 8px;
  background: rgba(22, 26, 34, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 6px 18px rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(8px);
  animation: panel-in 120ms ease-out;
}
/* Грип: за него панель тащат; тач не должен уходить в панораму холста.
   Плашка не задаёт ширину — тянется по ширине панели, панель держится
   по кнопкам. Видимая часть — шесть точек 3×2, честная grid-сетка,
   центрируется автоматически. */
.grip {
  /* Глобальный .grip::before (инспектор, «ручка шторки») создаёт grid-элемент
     и сдвигает точки — отключаем (см. inspector.css:426). */
  align-self: stretch;
  display: grid;
  place-items: center;
  grid-template-columns: repeat(3, 3px);
  column-gap: 3px;
  row-gap: 3px;
  height: 14px;
  border-radius: 6px 6px 2px 2px;
  cursor: grab;
  touch-action: none;
}
.grip::before,
.grip::after {
  content: none !important;
}
.grip:active {
  cursor: grabbing;
}
.grip-dot {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.5);
}
.grip-dot:nth-child(n + 4) {
  background: rgba(255, 255, 255, 0.38);
}

@media (pointer: fine) {
  /* Desktop: кнопки 24 px — панель уже. */
  .action-panel :deep(.action) {
    width: 24px;
    height: 24px;
  }
}

@media (pointer: coarse) {
  .action-panel {
    gap: 6px;
    padding: 4px;
  }
  .grip {
    height: 18px;
    column-gap: 4px;
    row-gap: 4px;
  }
}

@keyframes panel-in {
  from {
    opacity: 0;
    transform: translateX(-4px);
  }
}
</style>
