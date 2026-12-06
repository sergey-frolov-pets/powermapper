<script setup lang="ts">
import { frameLabelBaseline, type TeamFrame } from "@/core/layout";

defineProps<{ frame: TeamFrame; selected: boolean }>();
</script>

<template>
  <g class="frame-label" :class="{ selected }">
    <text :x="frame.x + 12" :y="frameLabelBaseline(frame.y)" :fill="frame.stroke">{{ frame.label }}</text>
  </g>
</template>

<style scoped>
.frame-label {
  pointer-events: none;
}
.frame-label text {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.02em;
  text-transform: uppercase;
  /* Обводка цветом холста: подпись читается и поверх заливки соседней рамки, и поверх карточки. */
  paint-order: stroke;
  stroke: var(--pm-surface, #fff);
  stroke-width: 3px;
  stroke-linejoin: round;
}
.frame-label.selected text {
  font-weight: 700;
}
</style>
