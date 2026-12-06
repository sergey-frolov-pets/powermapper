<script setup lang="ts">
/**
 * Всплывающая панель иконок у карточки, связи или группы (BL-166 / BL-197).
 * Полупрозрачная, при открытом замке; у связи — рядом с трассой, не на ней.
 */
import type { PanelAction, PanelIcon } from "@/core/edit/panel";

defineProps<{
  left: number;
  top: number;
  actions: PanelAction[];
}>();

const emit = defineEmits<{ (e: "action", id: string): void }>();

/** Линейные иконки 16×16: один путь или несколько. */
const ICONS: Record<PanelIcon, string[]> = {
  boss: ["M8 2.6a2.2 2.2 0 1 0 0 4.4 2.2 2.2 0 0 0 0-4.4", "M4 13.6c0-2 1.8-3.4 4-3.4s4 1.4 4 3.4", "M8 0.6v2.2"],
  colleague: ["M5.4 3.4a2 2 0 1 0 0 4 2 2 0 0 0 0-4", "M2 13.4c0-1.9 1.5-3.2 3.4-3.2s3.4 1.3 3.4 3.2", "M11 8h4", "M13 6v4"],
  subordinate: ["M8 3a2.2 2.2 0 1 0 0 4.4A2.2 2.2 0 0 0 8 3", "M4 10.6c0-1.9 1.8-3.2 4-3.2s4 1.3 4 3.2", "M8 11.6v3.6", "M6.4 13.6 8 15.2l1.6-1.6"],
  link: ["M6.2 9.8 9.8 6.2", "M7.4 4.2l1.2-1.2a2.4 2.4 0 0 1 3.4 3.4L10.8 7.6", "M5.2 8.4l-1.2 1.2a2.4 2.4 0 0 0 3.4 3.4l1.2-1.2"],
  duplicate: ["M2.5 2.5h6v6h-6z", "M7.5 7.5h6v6h-6z"],
  copy: ["M5.5 5.5h8v8h-8z", "M2.5 10.5v-8h8"],
  paste: ["M5.2 2.8h5.6v2.2H5.2z", "M3.2 4.2h9.6v9.6H3.2z", "M6 8.2h4", "M6 10.6h4"],
  trash: ["M2.6 4.3h10.8", "M6.2 4.3V2.8h3.6v1.5", "M4.2 4.3l.6 9h6.4l.6-9"],
  props: ["M2.5 4.5h11", "M2.5 11.5h11", "M5.8 2.7v3.6", "M10.2 9.7v3.6"],
  group: ["M2.4 4.4h4l1 1.5h6.2v7H2.4z", "M8 8v3.6", "M6.2 9.8h3.6"],
  subgroup: ["M2.4 4.4h4l1 1.5h6.2v7H2.4z", "M5 10.6h3v2.2H5z", "M9.6 8.4h2.6v2.2H9.6z"],
  plus: ["M8 3v10", "M3 8h10"],
  minus: ["M3 8h10"],
  "text-move": [
    "M3.2 3.5h6.2",
    "M3.2 6.5h4.4",
    "M11.2 8.2v5.2",
    "M9.4 11.2h3.6",
    "M4.2 10.2l1.6 3.6h-3.2z",
  ],
  import: ["M2.4 4.4h4l1 1.5h6.2v7H2.4z", "M8 7.4v4.2", "M6.2 9.6 8 11.4l1.8-1.8"],
  levels: ["M2.4 3.6h11.2", "M5 8h8.6", "M7.6 12.4h6"],
};
</script>

<template>
  <div class="action-panel" :style="{ left: `${left}px`, top: `${top}px` }" @pointerdown.stop @click.stop>
    <button
      v-for="a in actions"
      :key="a.id"
      type="button"
      class="action"
      :class="{ danger: a.danger }"
      :disabled="a.disabled"
      :title="a.title"
      :aria-label="a.title"
      @click="emit('action', a.id)"
    >
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path v-for="(d, i) in ICONS[a.icon]" :key="i" :d="d" />
      </svg>
    </button>
  </div>
</template>

<style scoped>
.action-panel {
  position: absolute;
  z-index: 6;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 5px;
  max-height: 70vh;
  overflow-y: auto;
  border-radius: 12px;
  background: rgba(22, 26, 34, 0.62);
  border: 1px solid rgba(255, 255, 255, 0.14);
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.28);
  backdrop-filter: blur(8px);
  animation: panel-in 120ms ease-out;
}

.action {
  display: grid;
  place-items: center;
  width: 34px;
  height: 34px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: #eef2f8;
  cursor: pointer;
}

.action:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.14);
}

.action:focus-visible {
  outline: 2px solid #6ea8ff;
  outline-offset: 1px;
}

.action:disabled {
  opacity: 0.35;
  cursor: default;
}

.action.danger:hover:not(:disabled) {
  background: rgba(232, 84, 84, 0.32);
}

.action svg {
  width: 18px;
  height: 18px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.35;
  stroke-linecap: round;
  stroke-linejoin: round;
}

@media (pointer: coarse) {
  .action-panel {
    gap: 6px;
    padding: 6px;
  }
  .action {
    width: 44px;
    height: 44px;
  }
  .action svg {
    width: 20px;
    height: 20px;
  }
}

@keyframes panel-in {
  from {
    opacity: 0;
    transform: translateX(-4px);
  }
}
</style>
