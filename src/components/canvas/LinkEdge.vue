<script setup lang="ts">
import type { LinkPath } from "@/core/layout/layout";

defineProps<{ link: LinkPath; selected: boolean }>();
</script>

<template>
  <g
    class="link"
    :class="{ selected, dashed: link.dashed }"
    :data-id="link.id"
  >
    <path
      :d="link.d"
      :stroke="link.color"
      :stroke-dasharray="link.dashed ? '6 4' : undefined"
      fill="none"
      marker-end="url(#pm-arrow)"
      :marker-start="link.both ? 'url(#pm-arrow)' : undefined"
    />
    <text
      v-if="link.relation.label"
      :x="link.mid.x"
      :y="link.mid.y"
      text-anchor="middle"
      :fill="link.color"
    >
      {{ link.relation.label }}
    </text>
  </g>
</template>

<style scoped>
.link path {
  stroke-width: 1.6;
}
.link.selected path {
  stroke: var(--pm-selection, #0969da);
  stroke-width: 3.2;
  filter: drop-shadow(0 0 3px color-mix(in srgb, var(--pm-selection, #0969da) 45%, transparent));
}
.link text {
  font-size: 11px;
  paint-order: stroke;
  stroke: var(--pm-halo, #ffffff);
  stroke-width: 3px;
  stroke-linejoin: round;
  pointer-events: none;
}
</style>
