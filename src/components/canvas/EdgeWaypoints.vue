<script setup lang="ts">
import type { Point } from "@/core/layout/layout";

defineProps<{
  edges: { id: string; points: Point[] }[];
  /** Выделенный узел: подсвечиваем точку, чтобы было видно, что удалится. */
  picked?: { edge: string; index: number } | null;
}>();
defineEmits<{
  grab: [event: PointerEvent, id: string, index: number];
  remove: [id: string, index: number];
}>();
</script>

<template>
  <g class="edge-waypoints">
    <template v-for="e in edges" :key="e.id">
      <g v-for="(p, i) in e.points" :key="`${e.id}-${i}`" :transform="`translate(${p.x} ${p.y})`">
        <!-- Толстая прозрачная цель: пальцем попасть проще, чем в точку 5px. -->
        <circle class="wp-hit" r="16" @pointerdown.stop="$emit('grab', $event, e.id, i)" />
        <circle
          class="wp-dot"
          :class="{ 'wp-dot--picked': picked && picked.edge === e.id && picked.index === i }"
          :r="picked && picked.edge === e.id && picked.index === i ? 7 : 5"
          @pointerdown.stop="$emit('grab', $event, e.id, i)"
          @dblclick.stop="$emit('remove', e.id, i)"
        />
      </g>
    </template>
  </g>
</template>

<style scoped>
.wp-hit {
  fill: transparent;
  cursor: grab;
}
.wp-dot {
  fill: var(--pm-surface, #ffffff);
  stroke: var(--pm-selection, #0969da);
  stroke-width: 1.8;
  cursor: grab;
  transition: r 0.1s ease;
}
.wp-dot:hover {
  fill: var(--pm-selection, #0969da);
}
.wp-dot--picked,
.wp-dot--picked:hover {
  fill: var(--pm-selection, #0969da);
  stroke-width: 2.4;
}
</style>
