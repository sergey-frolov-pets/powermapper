<script setup lang="ts">
import type { LinkPath } from "@/core/layout";

withDefaults(
  defineProps<{
    link: LinkPath;
    selected: boolean;
    /** Подпись сейчас можно тащить (режим кнопки или выделение). */
    labelDraggable?: boolean;
    /** Путь линии (под карточками). */
    showPath?: boolean;
    /** Подпись (поверх карточек, иначе «релиз» прячется). */
    showLabel?: boolean;
  }>(),
  { showPath: true, showLabel: true },
);

defineEmits<{
  labelGrab: [event: PointerEvent, id: string];
}>();
</script>

<template>
  <g
    class="link"
    :class="{ selected, dashed: link.dashed, 'label-move': labelDraggable }"
    :data-id="link.id"
  >
    <path
      v-if="showPath"
      :d="link.d"
      :stroke="link.color"
      :stroke-dasharray="link.dashed ? '6 4' : undefined"
      fill="none"
      :marker-end="link.toArrow === 'arrow' ? 'url(#pm-arrow)' : undefined"
      :marker-start="link.fromArrow === 'arrow' ? 'url(#pm-arrow)' : undefined"
    />
    <g
      v-if="showLabel && link.relation.label"
      class="edge-label"
      :class="{ draggable: labelDraggable }"
      :transform="`translate(${link.mid.x} ${link.mid.y})`"
      @pointerdown.stop="labelDraggable && $emit('labelGrab', $event, link.id)"
    >
      <!-- Шире хит для пальца. -->
      <rect
        v-if="labelDraggable"
        class="label-hit"
        x="-28"
        y="-14"
        width="56"
        height="22"
        rx="4"
      />
      <text text-anchor="middle" :fill="link.color">
        {{ link.relation.label }}
      </text>
    </g>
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
.edge-label text {
  font-size: 11px;
  paint-order: stroke;
  stroke: var(--pm-halo, #ffffff);
  stroke-width: 3px;
  stroke-linejoin: round;
  pointer-events: none;
}
.edge-label.draggable {
  cursor: grab;
}
.edge-label.draggable:active {
  cursor: grabbing;
}
.label-hit {
  fill: transparent;
}
.link.label-move .edge-label text {
  stroke-width: 4px;
  font-weight: 600;
}
</style>
