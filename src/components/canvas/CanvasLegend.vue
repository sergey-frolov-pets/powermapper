<script setup lang="ts">
/**
 * Легенда powermap в мировых координатах (как в code2graph): колонки оценок,
 * визави и образцы связей. Перетаскивается как карточка.
 */
import type { Point } from "@/core/layout";
import type { ScoreLegendBox } from "@/core/render/legend";
import {
  CHIP_STROKE,
  LEGEND_GAP,
  LEGEND_LINK_GAP,
  LEGEND_LINK_SAMPLE,
  LEGEND_PAD,
  LEGEND_ROW,
  LEGEND_ROW_Y,
  LEGEND_SWATCH_H,
  LEGEND_SWATCH_W,
  LEGEND_TITLE_Y,
  contrastInk,
  legendColumnWidth,
  legendLinkItemWidth,
} from "@/core/render/legend";

const props = defineProps<{
  box: ScoreLegendBox;
  x: number;
  y: number;
  drag?: Point | null;
}>();

const emit = defineEmits<{
  press: [event: PointerEvent];
}>();

function columnX(index: number): number {
  let cursor = LEGEND_PAD;
  for (let i = 0; i < index; i += 1) {
    const col = props.box.columns[i]!;
    cursor += legendColumnWidth(col) + LEGEND_GAP;
  }
  return cursor;
}

function linkX(lineIndex: number, itemIndex: number): number {
  const line = props.box.linkLines[lineIndex]!;
  let cursor = LEGEND_PAD;
  for (let i = 0; i < itemIndex; i += 1) {
    cursor += legendLinkItemWidth(line[i]!.label) + LEGEND_GAP;
  }
  return cursor;
}
</script>

<template>
  <g
    class="score-legend"
    data-legend="powermap"
    :transform="`translate(${x + (drag?.x ?? 0)} ${y + (drag?.y ?? 0)})`"
    @pointerdown="emit('press', $event)"
  >
    <rect
      class="legend-paper"
      x="0"
      y="0"
      :width="box.width"
      :height="box.height"
      rx="8"
    />
    <g v-for="(column, ci) in box.columns" :key="column.title">
      <text
        class="legend-title"
        :x="columnX(ci)"
        :y="LEGEND_TITLE_Y"
      >
        {{ column.title }}
      </text>
      <g v-for="(row, ri) in column.rows" :key="`${column.title}-${row.code || row.name}`">
        <rect
          class="legend-swatch"
          :x="columnX(ci)"
          :y="LEGEND_ROW_Y + ri * LEGEND_ROW"
          :width="LEGEND_SWATCH_W"
          :height="LEGEND_SWATCH_H"
          rx="4"
          :fill="row.color"
          :stroke="CHIP_STROKE"
        />
        <text
          v-if="row.code"
          class="legend-code"
          :x="columnX(ci) + LEGEND_SWATCH_W / 2"
          :y="LEGEND_ROW_Y + ri * LEGEND_ROW + 11"
          text-anchor="middle"
          :fill="contrastInk(row.color)"
        >
          {{ row.code }}
        </text>
        <text
          v-if="row.name"
          class="legend-name"
          :x="columnX(ci) + LEGEND_SWATCH_W + 6"
          :y="LEGEND_ROW_Y + ri * LEGEND_ROW + 11"
        >
          {{ row.name }}
        </text>
      </g>
    </g>
    <g v-if="box.linkLines.length">
      <line
        class="legend-divider"
        :x1="LEGEND_PAD"
        :y1="box.scalesHeight - 4"
        :x2="box.width - LEGEND_PAD"
        :y2="box.scalesHeight - 4"
      />
      <text
        class="legend-title"
        :x="LEGEND_PAD"
        :y="box.scalesHeight + 12"
      >
        {{ box.linksTitle }}
      </text>
      <g v-for="(line, li) in box.linkLines" :key="`links-${li}`">
        <g v-for="(link, ii) in line" :key="`${li}-${link.label}`">
          <line
            class="legend-link-sample"
            :x1="linkX(li, ii)"
            :y1="box.scalesHeight + 18 + li * LEGEND_ROW"
            :x2="linkX(li, ii) + LEGEND_LINK_SAMPLE"
            :y2="box.scalesHeight + 18 + li * LEGEND_ROW"
            :stroke="link.color"
            :stroke-width="Math.max(1.6, link.width)"
            stroke-linecap="round"
            :stroke-dasharray="link.dash"
          />
          <text
            class="legend-name"
            :x="linkX(li, ii) + LEGEND_LINK_SAMPLE + LEGEND_LINK_GAP"
            :y="box.scalesHeight + 18 + li * LEGEND_ROW + 3"
          >
            {{ link.label }}
          </text>
        </g>
      </g>
    </g>
  </g>
</template>

<style scoped>
.score-legend {
  cursor: grab;
}
.score-legend:active {
  cursor: grabbing;
}
.legend-paper {
  fill: var(--pm-surface, #ffffff);
  stroke: var(--pm-card-stroke, #d0d7de);
  stroke-width: 1;
  filter: drop-shadow(0 1px 2px var(--pm-card-shadow, rgb(31 35 40 / 10%)));
}
.legend-title {
  font-size: 11px;
  font-weight: 700;
  fill: var(--pm-ink, #1f2328);
}
.legend-divider {
  stroke: var(--pm-card-stroke, #d0d7de);
  stroke-width: 1;
}
.legend-code {
  font-size: 8px;
  font-weight: 700;
}
.legend-name {
  font-size: 10px;
  fill: var(--pm-ink, #1f2328);
}
</style>
