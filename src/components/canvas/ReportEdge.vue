<script setup lang="ts">
import type { RenderedEdge } from "@/core/layout/layout";

defineProps<{ edge: RenderedEdge; selected: boolean }>();
</script>

<template>
  <path
    class="report"
    :class="{ dashed: edge.dashed, selected }"
    :data-id="edge.id"
    :d="edge.d"
    marker-end="url(#pm-arrow)"
  />
</template>

<style scoped>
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
</style>
