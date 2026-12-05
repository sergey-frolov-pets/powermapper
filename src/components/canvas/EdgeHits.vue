<script setup lang="ts">
import type { InfluencePath, RenderedEdge } from "@/core/layout/layout";

defineProps<{ reports: RenderedEdge[]; influences: InfluencePath[] }>();
defineEmits<{ press: [event: PointerEvent, id: string] }>();
</script>

<template>
  <g class="edge-hits">
    <path
      v-for="p in reports"
      :key="`rh${p.id}`"
      :d="p.d"
      class="edge-hit"
      @pointerdown="$emit('press', $event, p.id)"
    />
    <path
      v-for="p in influences"
      :key="`ih${p.id}`"
      :d="p.d"
      class="edge-hit"
      @pointerdown="$emit('press', $event, p.id)"
    />
  </g>
</template>

<style scoped>
.edge-hit {
  fill: none;
  stroke: transparent;
  stroke-width: 14;
  pointer-events: stroke;
  cursor: pointer;
}
/* Палец толще курсора: полоса захвата вдвое шире. */
@media (pointer: coarse), (max-width: 900px) {
  .edge-hit {
    stroke-width: 28;
  }
}
</style>
