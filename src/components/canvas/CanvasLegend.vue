<script setup lang="ts">
/**
 * Легенда отношений. Цвета приходят CSS-переменными темы, поэтому mono
 * остаётся серым без отдельной ветки.
 */
defineProps<{ visible: boolean }>();

const ATTITUDE: Record<string, string> = {
  "++": "var(--pm-attitude-plusplus, #1a7f37)",
  "+": "var(--pm-attitude-plus, #4ac26b)",
  "0": "var(--pm-attitude-0, #8c959f)",
  "-": "var(--pm-attitude-minus, #f0883e)",
  "--": "var(--pm-attitude-minusminus, #cf222e)",
};
</script>

<template>
  <div v-if="visible" class="legend">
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
  gap: 10px;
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
.chip {
  display: inline-flex;
  gap: 5px;
  align-items: center;
}
.chip i {
  width: 9px;
  height: 9px;
  border-radius: 2px;
}
</style>
