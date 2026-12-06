<script setup lang="ts">
/**
 * Легенда карты: расшифровка кодов полосы свойств и цветовых шкал.
 *
 * Приходит из документа (doc.strip.sections), поэтому конструктор полосы сразу
 * обновляет и карточки, и легенду. Для старых карт без секций остаётся прежняя
 * шкала отношений.
 */
import { computed } from "vue";
import { stripLegend, type StripSection } from "@/core/model/strip";

const props = defineProps<{ visible: boolean; sections?: StripSection[] }>();

const ATTITUDE: Record<string, string> = {
  "++": "var(--pm-attitude-plusplus, #1a7f37)",
  "+": "var(--pm-attitude-plus, #4ac26b)",
  "0": "var(--pm-attitude-0, #8c959f)",
  "-": "var(--pm-attitude-minus, #f0883e)",
  "--": "var(--pm-attitude-minusminus, #cf222e)",
};

const blocks = computed(() => stripLegend(props.sections ?? []));

/** Градиент числовой секции: стопы шкалы в порядке значения. */
function gradient(stops: { at: number; color: string }[]): string {
  const sorted = [...stops].sort((a, b) => a.at - b.at);
  if (sorted.length === 0) return "transparent";
  if (sorted.length === 1) return sorted[0]!.color;
  const min = sorted[0]!.at;
  const max = sorted[sorted.length - 1]!.at;
  const steps = sorted.map((s) => {
    const pct = max === min ? 0 : ((s.at - min) / (max - min)) * 100;
    return `${s.color} ${pct.toFixed(1)}%`;
  });
  return `linear-gradient(90deg, ${steps.join(", ")})`;
}
</script>

<template>
  <div v-if="visible && blocks.length" class="legend" aria-label="Легенда полосы свойств">
    <div v-for="block in blocks" :key="block.id" class="block">
      <span class="block-label">{{ block.label }}</span>
      <template v-if="block.scale">
        <i class="scale" :style="{ background: gradient(block.scale.stops) }" />
        <span class="scale-edge">{{ block.scale.min }}…{{ block.scale.max }}</span>
      </template>
      <template v-else>
        <span v-for="item in block.items" :key="item.text" class="chip" :title="item.label || item.text">
          <i :style="{ background: item.color }" />{{ item.text
          }}<em v-if="item.label">{{ item.label }}</em>
        </span>
      </template>
    </div>
  </div>
  <div v-else-if="visible" class="legend">
    <span v-for="(color, key) in ATTITUDE" :key="key" class="chip">
      <i :style="{ background: color }" />{{ key }}
    </span>
  </div>
</template>

<style scoped>
.legend {
  position: absolute;
  left: 12px;
  bottom: 12px;
  display: flex;
  flex-direction: column;
  gap: 3px;
  max-width: min(560px, calc(100% - 24px));
  padding: 6px 10px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--pm-surface, #ffffff) 96%, transparent);
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  box-shadow: 0 1px 2px rgb(0 0 0 / 8%);
  z-index: 2;
  font-size: 11px;
  color: var(--pm-ink-muted, #57606a);
  pointer-events: none;
}
.block {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.block-label {
  font-weight: 600;
  min-width: 62px;
}
.chip {
  display: inline-flex;
  gap: 4px;
  align-items: center;
}
.chip em {
  font-style: normal;
  opacity: 0.75;
}
.chip i {
  width: 9px;
  height: 9px;
  border-radius: 2px;
  border: 1px solid rgb(0 0 0 / 12%);
}
.scale {
  display: inline-block;
  width: 90px;
  height: 8px;
  border-radius: 4px;
  border: 1px solid rgb(0 0 0 / 12%);
}
.scale-edge {
  font-variant-numeric: tabular-nums;
}
/* Телефон: легенда не спорит с тулбаром — уходит в столбик над ним. */
@media (max-width: 900px) {
  .legend {
    left: 8px;
    bottom: calc(60px + env(safe-area-inset-bottom));
    flex-direction: column;
    gap: 2px;
    padding: 4px 7px;
    font-size: 10px;
  }
  .chip i {
    width: 8px;
    height: 8px;
  }
}
/* Совсем узкий экран: легенда перекрыла бы карту и таблицу — убираем. */
@media (max-width: 640px) {
  .legend {
    display: none;
  }
}
</style>
