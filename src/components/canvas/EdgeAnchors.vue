<script setup lang="ts">
import type { Point } from "@/core/layout";

defineProps<{
  edges: { id: string; from: Point; to: Point }[];
}>();
defineEmits<{
  grab: [event: PointerEvent, id: string, end: "from" | "to"];
}>();
</script>

<template>
  <g class="edge-anchors">
    <template v-for="e in edges" :key="e.id">
      <g :transform="`translate(${e.from.x} ${e.from.y})`">
        <circle class="anchor-hit" r="28" @pointerdown.stop="$emit('grab', $event, e.id, 'from')" />
        <circle class="anchor-dot" r="6" @pointerdown.stop="$emit('grab', $event, e.id, 'from')" />
      </g>
      <g :transform="`translate(${e.to.x} ${e.to.y})`">
        <circle class="anchor-hit" r="28" @pointerdown.stop="$emit('grab', $event, e.id, 'to')" />
        <circle class="anchor-dot" r="6" @pointerdown.stop="$emit('grab', $event, e.id, 'to')" />
      </g>
    </template>
  </g>
</template>

<style scoped>
.anchor-hit {
  fill: transparent;
  cursor: grab;
}
.anchor-dot {
  fill: var(--pm-surface, #ffffff);
  stroke: var(--pm-selection, #0969da);
  stroke-width: 2;
  cursor: grab;
}
.anchor-dot:hover {
  fill: var(--pm-selection, #0969da);
}
</style>
