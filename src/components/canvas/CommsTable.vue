<script setup lang="ts">
import type { Point } from "@/core/layout";
import type { CommsBlock } from "@/core/render/comms";
import { COMMS_LINE, COMMS_PAD_Y } from "@/core/render/comms";

/** Таблица коммуникаций в мировых координатах карты: масштабируется, панорамируется и таскается как карточка. */
defineProps<{
  block: CommsBlock;
  x: number;
  y: number;
  drag?: Point | null;
}>();

const emit = defineEmits<{
  press: [event: PointerEvent];
}>();
</script>

<template>
  <g
    class="comms"
    :transform="`translate(${x + (drag?.x ?? 0)} ${y + (drag?.y ?? 0)})`"
    data-comms="powermap"
    @pointerdown="emit('press', $event)"
  >
    <text class="comms-title" x="0" y="14">{{ block.title }}</text>
    <g
      v-for="(group, gi) in block.groups"
      :key="group.caption"
      :transform="`translate(0 ${24 + block.groups.slice(0, gi).reduce((s, g) => s + g.table.height + 46, 0)})`"
    >
      <text class="comms-caption" x="0" y="13">{{ group.caption }}</text>
      <g :transform="'translate(0 20)'">
        <rect
          class="comms-paper"
          x="0"
          y="0"
          :width="group.table.width"
          :height="group.table.height"
          rx="8"
        />
        <rect
          class="comms-head"
          x="1"
          y="1"
          :width="Math.max(0, group.table.width - 2)"
          :height="group.table.headerHeight"
          rx="7"
        />
        <rect
          class="comms-head"
          x="1"
          :y="group.table.headerHeight / 2"
          :width="Math.max(0, group.table.width - 2)"
          :height="group.table.headerHeight / 2 + 1"
        />
        <text
          v-for="(header, i) in group.table.headers"
          :key="header"
          class="comms-th"
          :x="group.table.columns.slice(0, i).reduce((s, w) => s + w, 0) + group.table.pads[i]"
          :y="COMMS_PAD_Y + 11"
        >
          {{ header }}
        </text>
        <line
          class="comms-accent"
          x1="1"
          :y1="group.table.headerHeight"
          :x2="group.table.width - 1"
          :y2="group.table.headerHeight"
        />
        <line
          v-for="(_, i) in group.table.columns.slice(0, -1)"
          :key="`rule${i}`"
          class="comms-rule"
          :x1="group.table.columns.slice(0, i + 1).reduce((s, w) => s + w, 0)"
          y1="0"
          :x2="group.table.columns.slice(0, i + 1).reduce((s, w) => s + w, 0)"
          :y2="group.table.height"
        />
        <g
          v-for="(row, ri) in group.table.rows"
          :key="row.id"
          :transform="`translate(0 ${group.table.headerHeight + group.table.rowHeights.slice(0, ri).reduce((s, h) => s + h, 0)})`"
        >
          <rect
            v-if="ri % 2 === 1"
            class="comms-zebra"
            x="1"
            y="0"
            :width="Math.max(0, group.table.width - 2)"
            :height="group.table.rowHeights[ri]"
          />
          <line class="comms-rule" x1="0" y1="0" :x2="group.table.width" y2="0" />
          <template v-for="(cell, ci) in [[row.name], row.manager, row.contacts, row.links]" :key="ci">
            <text
              v-for="(line, li) in cell"
              :key="`${ci}-${li}`"
              :class="ci === 0 ? 'comms-name' : 'comms-td'"
              :x="group.table.columns.slice(0, ci).reduce((s, w) => s + w, 0) + group.table.pads[ci]"
              :y="COMMS_PAD_Y + 11 + li * COMMS_LINE"
            >
              {{ line }}
            </text>
          </template>
        </g>
      </g>
    </g>
  </g>
</template>

<style scoped>
.comms {
  cursor: grab;
}
.comms:active {
  cursor: grabbing;
}
.comms-title {
  font-size: 14px;
  font-weight: 700;
  fill: var(--pm-ink, #1f2328);
}
.comms-caption {
  font-size: 11px;
  font-weight: 650;
  fill: var(--pm-ink, #1f2328);
}
.comms-paper {
  fill: var(--pm-surface, #ffffff);
  stroke: var(--pm-card-stroke, #d0d7de);
  filter: drop-shadow(0 1px 2px var(--pm-card-shadow, rgb(31 35 40 / 10%)));
}
.comms-head {
  fill: var(--pm-comms-head, #f6f8fa);
}
.comms-th {
  font-size: 11px;
  font-weight: 700;
  fill: var(--pm-ink, #1f2328);
}
.comms-name {
  font-size: 11px;
  font-weight: 650;
  fill: var(--pm-ink, #1f2328);
}
.comms-td {
  font-size: 11px;
  fill: var(--pm-ink, #1f2328);
}
.comms-rule {
  stroke: var(--pm-card-stroke, #d0d7de);
  stroke-width: 1;
}
.comms-accent {
  stroke: var(--pm-selection, #0969da);
  stroke-width: 1.5;
}
.comms-zebra {
  fill: var(--pm-ink, #1f2328);
  opacity: 0.045;
}
</style>
