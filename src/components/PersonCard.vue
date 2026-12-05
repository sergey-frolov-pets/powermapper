<script setup lang="ts">
import { computed } from "vue";
import type { PlacedCard } from "@/core/layout/layout";

const props = defineProps<{
  card: PlacedCard;
  selected?: boolean;
  /** Смещение предпросмотра: карточку тянут, но раскладка ещё не пересчитана. */
  drag?: { x: number; y: number } | null;
}>();

const ATTITUDE_VAR: Record<string, string> = {
  "++": "var(--pm-attitude-plusplus, #1a7f37)",
  "+": "var(--pm-attitude-plus, #4ac26b)",
  "0": "var(--pm-attitude-0, #8c959f)",
  "-": "var(--pm-attitude-minus, #f0883e)",
  "--": "var(--pm-attitude-minusminus, #cf222e)",
};

const accent = computed(() =>
  props.card.person.attitude ? ATTITUDE_VAR[props.card.person.attitude] : undefined,
);
const initials = computed(() =>
  props.card.person.name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? "")
    .join(""),
);
</script>

<template>
  <g
    :transform="`translate(${card.x + (drag?.x ?? 0)} ${card.y + (drag?.y ?? 0)})`"
    class="card"
    :class="{ selected, dragging: Boolean(drag) }"
  >
    <rect
      :width="card.width"
      :height="card.height"
      rx="10"
      class="body"
      :style="accent ? { stroke: accent } : undefined"
    />
    <rect v-if="accent" x="0" y="6" width="3" :height="card.height - 12" rx="1.5" :fill="accent" />
    <rect x="12" :y="(card.height - 28) / 2" width="28" height="28" rx="14" class="avatar" />
    <text x="26" :y="card.height / 2 + 4" text-anchor="middle" class="initials">{{ initials }}</text>
    <text x="50" y="23" class="name">{{ card.person.name }}</text>
    <text v-if="card.person.title" x="50" y="40" class="title">{{ card.person.title }}</text>
    <circle v-if="card.pinned" :cx="card.width - 10" cy="10" r="3" class="pin" />
  </g>
</template>

<style scoped>
.body {
  fill: var(--pm-card-fill, #fff);
  stroke: var(--pm-card-stroke, #d0d7de);
  stroke-width: 1.2;
  filter: drop-shadow(0 1px 2px var(--pm-card-shadow, rgb(31 35 40 / 8%)));
}
.card.selected .body {
  stroke: var(--pm-selection, #0969da);
  stroke-width: 2;
}
.card {
  cursor: grab;
}
.card:active,
.card.dragging {
  cursor: grabbing;
}
.avatar {
  fill: var(--pm-avatar-fill, #eaeef2);
}
.initials {
  font: 600 11px system-ui, sans-serif;
  fill: var(--pm-ink-muted, #57606a);
}
.name {
  font: 600 13px system-ui, sans-serif;
  fill: var(--pm-ink, #1f2328);
}
.title {
  font: 11px system-ui, sans-serif;
  fill: var(--pm-ink-muted, #57606a);
}
.pin {
  fill: var(--pm-selection, #0969da);
  opacity: 0.6;
}
</style>
