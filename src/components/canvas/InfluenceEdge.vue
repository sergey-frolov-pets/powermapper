<script setup lang="ts">
import type { InfluencePath } from "@/core/layout/layout";

defineProps<{ path: InfluencePath; selected: boolean }>();
</script>

<template>
  <g class="influence" :class="{ selected, reverse: path.both }" :data-id="path.id">
    <path
      :d="path.d"
      :stroke="path.color"
      :stroke-dasharray="path.dashed ? '6 4' : undefined"
      fill="none"
      marker-end="url(#pm-arrow)"
    />
    <text
      v-if="path.relation.label"
      :x="path.mid.x"
      :y="path.mid.y"
      text-anchor="middle"
      :fill="path.color"
    >
      {{ path.relation.label }}
    </text>
  </g>
</template>

<style scoped>
.influence path {
  stroke-width: 1.8;
}
.influence.selected path {
  stroke-width: 3.4;
  filter: drop-shadow(0 0 3px color-mix(in srgb, var(--pm-selection, #0969da) 45%, transparent));
}
.influence text {
  font-size: 11px;
  paint-order: stroke;
  stroke: var(--pm-halo, #ffffff);
  stroke-width: 3px;
  stroke-linejoin: round;
  pointer-events: none;
}
</style>
