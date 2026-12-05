<script setup lang="ts">
defineProps<{ edges: { id: string; d: string }[] }>();
defineEmits<{ press: [event: PointerEvent, id: string] }>();
</script>

<template>
  <g class="edge-hits">
    <path
      v-for="p in edges"
      :key="p.id"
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
  cursor: grab;
}
/* Палец толще курсора: полоса захвата вдвое шире. */
@media (pointer: coarse), (max-width: 900px) {
  .edge-hit {
    stroke-width: 28;
  }
}
</style>
