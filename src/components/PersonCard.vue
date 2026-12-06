<script setup lang="ts">
import { monoGray } from "@/core/theme";
import { computed, useId } from "vue";
import type { PlacedCard } from "@/core/layout";
import {
  CHIP_H,
  CHIP_STROKE,
  COUNTER_FILL,
  COUNTER_H,
  COUNTER_LINE,
  COUNTER_PAD,
  EMPTY_CHIP,
  FULL_CHIP_FONT,
  FULL_GAP,
  FULL_LINE,
  FULL_NAME_FONT,
  FULL_PAD_X,
  FULL_PAD_Y,
  FULL_TITLE_FONT,
  avatarSize,
  contrastInk,
  counterpartLines,
  chipBoxes,
  counterpartOn,
  fullBaseHeight,
  initials,
  measureCard,
  type CardView,
} from "@/core/layout";
import { DEFAULT_STRIP, type Strip } from "@/core/model/strip";
import {
  AVATAR_FILL,
  AVATAR_STROKE,
  SILHOUETTE_FILL,
  genderOf,
  silhouettePath,
} from "@/core/render/avatar";

const props = defineProps<{
  card: PlacedCard;
  selected?: boolean;
  /** Смещение предпросмотра: карточку тянут, но раскладка ещё не пересчитана. */
  drag?: { x: number; y: number } | null;
  /** На эту карточку наведена протяжка новой связи. */
  linkTarget?: boolean;
  /** Вид: полный как в code2graph или прежняя компактная строка. */
  view?: CardView;
  /** Ссылка на фото (photoUrl или уменьшенный снимок из doc.assets). */
  photo?: string | null;
  /** Тема mono: цветные чипы и полоса counterpart становятся серыми. */
  mono?: boolean;
  /** Полоса свойств документа: состав чипов и видимость визави (BL-167). */
  strip?: Strip;
}>();

const emit = defineEmits<{ (e: "link-start", event: PointerEvent): void }>();

const ATTITUDE_VAR: Record<string, string> = {
  "++": "var(--pm-attitude-plusplus, #1a7f37)",
  "+": "var(--pm-attitude-plus, #4ac26b)",
  "0": "var(--pm-attitude-0, #8c959f)",
  "-": "var(--pm-attitude-minus, #f0883e)",
  "--": "var(--pm-attitude-minusminus, #cf222e)",
};

const view = computed<CardView>(() => props.view ?? "full");
const strip = computed<Strip>(() => props.strip ?? DEFAULT_STRIP);
const clip = useId();

/** Полный вид: всё, что нужно отрисовать, посчитано одной функцией. */
const full = computed(() => {
  const person = props.card.person;
  const measured = measureCard(person, "full", 0, strip.value);
  const slot = avatarSize(person);
  let cursor = FULL_PAD_Y;
  if (slot > 0) cursor += slot + FULL_GAP;
  const nameY = cursor + 11;
  cursor += FULL_LINE;
  const titles = measured.titleLines.map((line) => {
    const y = cursor + 10;
    cursor += FULL_LINE;
    return { line, y };
  });
  cursor += FULL_GAP;
  const chipsY = cursor;
  const inner = props.card.width - FULL_PAD_X * 2;
  const chips = chipBoxes(person, strip.value, inner).map((box, index) => {
    const fill = props.mono ? monoGray(index, 6, false) : box.chip?.color ?? EMPTY_CHIP;
    return {
      code: box.chip?.code ?? "",
      fill,
      stroke: CHIP_STROKE,
      ink: contrastInk(fill),
      x: FULL_PAD_X + box.x,
      w: box.w,
    };
  });
  const hasCounter = counterpartOn(strip.value);
  const band = hasCounter
    ? Math.max(COUNTER_H, props.card.height - fullBaseHeight(person, strip.value) - FULL_PAD_Y)
    : 0;
  const bandFill = props.mono ? monoGray(4, 6, false) : COUNTER_FILL;
  const bandTop = props.card.height - FULL_PAD_Y - band;
  const counter = hasCounter ? counterpartLines(person.counterpart, inner - COUNTER_PAD * 2) : [];
  const first = bandTop + (band - (counter.length - 1) * COUNTER_LINE) / 2 + 4;
  const lines = counter.map((line, index) => ({ line, y: first + index * COUNTER_LINE }));
  const pad = slot * 0.14;
  return {
    slot,
    nameY,
    titles,
    chipsY,
    chips,
    inner,
    band,
    bandTop,
    bandFill,
    bandInk: contrastInk(bandFill),
    lines,
    avatarX: (props.card.width - slot) / 2,
    silhouettePad: pad,
    silhouetteScale: slot > 0 ? (slot - pad * 2) / 24 : 0,
  };
});

const compactAccent = computed(() =>
  props.card.person.attitude ? ATTITUDE_VAR[props.card.person.attitude] : undefined,
);
/** Цвет карточки из панели свойств перекрывает тему, но не акцент отношения. */
const compactStyle = computed(() => {
  const style: Record<string, string> = {};
  if (props.card.person.color) style.fill = props.card.person.color;
  if (compactAccent.value) style.stroke = compactAccent.value;
  return Object.keys(style).length ? style : undefined;
});
const compactInitials = computed(() => initials(props.card.person.name));
const ariaLabel = computed(() => {
  const p = props.card.person;
  const base = p.title ? `${p.name}, ${p.title}` : p.name;
  return props.selected ? `${base}, выбрано` : base;
});
</script>

<template>
  <g
    :transform="`translate(${card.x + (drag?.x ?? 0)} ${card.y + (drag?.y ?? 0)})`"
    class="card"
    role="img"
    :aria-label="ariaLabel"
    :aria-selected="selected ? 'true' : 'false'"
    :class="{
      selected,
      dragging: Boolean(drag),
      'link-target': linkTarget,
      'card-full': view === 'full',
      'card-compact': view === 'compact',
    }"
    data-testid="person-card"
    :data-person-id="card.id"
    :data-view="view"
    :data-x="card.x"
    :data-y="card.y"
    :data-pinned="card.pinned ? '1' : '0'"
  >
    <template v-if="view === 'full'">
      <rect :width="card.width" :height="card.height" rx="4" class="body body-full" />
      <template v-if="full.slot > 0">
        <rect
          :x="full.avatarX"
          :y="FULL_PAD_Y"
          :width="full.slot"
          :height="full.slot"
          rx="4"
          :fill="AVATAR_FILL"
          :stroke="AVATAR_STROKE"
          stroke-width="1"
        />
        <template v-if="photo">
          <defs>
            <clipPath :id="clip">
              <rect
                :x="full.avatarX"
                :y="FULL_PAD_Y"
                :width="full.slot"
                :height="full.slot"
                rx="4"
              />
            </clipPath>
          </defs>
          <image
            :href="photo"
            :x="full.avatarX"
            :y="FULL_PAD_Y"
            :width="full.slot"
            :height="full.slot"
            preserveAspectRatio="xMidYMid slice"
            :clip-path="`url(#${clip})`"
          />
        </template>
        <path
          v-else
          :d="silhouettePath(genderOf(card.person))"
          :fill="SILHOUETTE_FILL"
          :transform="`translate(${full.avatarX + full.silhouettePad} ${FULL_PAD_Y + full.silhouettePad}) scale(${full.silhouetteScale})`"
        />
      </template>
      <text
        class="name-full"
        :x="card.width / 2"
        :y="full.nameY"
        text-anchor="middle"
        :font-size="FULL_NAME_FONT"
        font-weight="700"
      >
        {{ card.person.name }}
      </text>
      <text
        v-for="t in full.titles"
        :key="t.y"
        class="title-full"
        :x="card.width / 2"
        :y="t.y"
        text-anchor="middle"
        :font-size="FULL_TITLE_FONT"
      >
        {{ t.line }}
      </text>
      <template v-for="(chip, index) in full.chips" :key="index">
        <rect
          :x="chip.x"
          :y="full.chipsY"
          :width="chip.w"
          :height="CHIP_H"
          :fill="chip.fill"
          :stroke="chip.stroke"
        />
        <text
          v-if="chip.code"
          class="chip-code"
          :x="chip.x + chip.w / 2"
          :y="full.chipsY + 12"
          text-anchor="middle"
          :font-size="FULL_CHIP_FONT"
          font-weight="700"
          :fill="chip.ink"
        >
          {{ chip.code }}
        </text>
      </template>
      <rect
        v-if="full.band > 0"
        class="counterpart"
        :x="FULL_PAD_X"
        :y="full.bandTop"
        :width="full.inner"
        :height="full.band"
        :fill="full.bandFill"
      />
      <text
        v-for="(l, index) in full.lines"
        :key="index"
        class="counterpart-text"
        :x="card.width / 2"
        :y="l.y"
        text-anchor="middle"
        :font-size="FULL_TITLE_FONT"
        :fill="full.bandInk"
      >
        {{ l.line }}
      </text>
    </template>

    <template v-else>
      <rect :width="card.width" :height="card.height" rx="10" class="body" :style="compactStyle" />
      <rect
        v-if="compactAccent"
        x="0"
        y="6"
        width="3"
        :height="card.height - 12"
        rx="1.5"
        :fill="compactAccent"
      />
      <rect x="12" :y="(card.height - 28) / 2" width="28" height="28" rx="14" class="avatar" />
      <template v-if="photo">
        <defs>
          <clipPath :id="clip">
            <circle cx="26" :cy="card.height / 2" r="14" />
          </clipPath>
        </defs>
        <image
          :href="photo"
          x="12"
          :y="(card.height - 28) / 2"
          width="28"
          height="28"
          preserveAspectRatio="xMidYMid slice"
          :clip-path="`url(#${clip})`"
        />
      </template>
      <text v-else x="26" :y="card.height / 2 + 4" text-anchor="middle" class="initials">
        {{ compactInitials }}
      </text>
      <text x="50" y="23" class="name">{{ card.person.name }}</text>
      <text v-if="card.person.title" x="50" y="40" class="title">{{ card.person.title }}</text>
    </template>

    <circle v-if="card.pinned" :cx="card.width - 10" cy="10" r="3" class="pin" />
    <circle
      class="link-handle"
      :cx="card.width"
      :cy="card.height / 2"
      r="6"
      @pointerdown.stop="emit('link-start', $event)"
    >
      <title>Потяните к другой карточке, чтобы создать связь</title>
    </circle>
  </g>
</template>

<style scoped>
.body {
  fill: var(--pm-card-fill, #fff);
  stroke: var(--pm-card-stroke, #d0d7de);
  stroke-width: 1.2;
  filter: drop-shadow(0 1px 2px var(--pm-card-shadow, rgb(31 35 40 / 8%)));
}
.body-full {
  stroke-width: 1;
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
.name-full {
  font-family: system-ui, sans-serif;
  fill: var(--pm-ink, #1f2328);
}
.title {
  font: 11px system-ui, sans-serif;
  fill: var(--pm-ink-muted, #57606a);
}
.title-full {
  font-family: system-ui, sans-serif;
  fill: var(--pm-ink-muted, #57606a);
}
.counterpart-text,
.chip-code {
  font-family: system-ui, sans-serif;
}
.pin {
  fill: var(--pm-selection, #0969da);
  opacity: 0.6;
}
.link-handle {
  fill: #fff;
  stroke: var(--pm-selection, #0969da);
  stroke-width: 1.6;
  opacity: 0;
  pointer-events: none;
  cursor: crosshair;
  transition: opacity 0.12s;
}
.card:hover .link-handle,
.card.selected .link-handle {
  opacity: 1;
  pointer-events: all;
}
.link-target .body {
  stroke: #1a7f37;
  stroke-width: 2.4;
  fill: rgba(26, 127, 55, 0.06);
}
</style>
