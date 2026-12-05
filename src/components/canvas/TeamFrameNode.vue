<script setup lang="ts">
import type { TeamFrame } from "@/core/layout/layout";

defineProps<{ frame: TeamFrame; selected: boolean }>();
defineEmits<{ press: [event: PointerEvent, id: string] }>();
</script>

<template>
  <g
    class="team-frame"
    :class="{ selected }"
    @pointerdown="$emit('press', $event, frame.id)"
  >
    <rect
      :x="frame.x"
      :y="frame.y"
      :width="frame.width"
      :height="frame.height"
      rx="14"
      :fill="frame.fill"
      :stroke="frame.stroke"
      stroke-dasharray="4 3"
    />
    <text :x="frame.x + 14" :y="frame.y + 15" class="frame-label">{{ frame.label }}</text>
  </g>
</template>

<style scoped>
.team-frame {
  cursor: pointer;
}
.team-frame rect {
  fill-opacity: var(--pm-frame-opacity, 0.55);
}
.team-frame.selected rect {
  stroke-dasharray: none;
  stroke-width: 2.4;
  fill-opacity: calc(var(--pm-frame-opacity, 0.55) * 1.8);
}
</style>
