<script setup lang="ts">
/**
 * Кнопка-иконка — API как в code2graph IconButton, без long-press tooltip
 * (в powermapper хватает native title).
 */
defineProps<{
  label: string;
  disabled?: boolean;
  pressed?: boolean;
  primary?: boolean;
  success?: boolean;
  format?: boolean;
  extraClass?: string;
  preventMousedownDefault?: boolean;
  keepTooltip?: boolean;
}>();

const emit = defineEmits<{
  click: [event: MouseEvent];
}>();
</script>

<template>
  <button
    type="button"
    class="icon-btn"
    :class="[extraClass, { pressed, primary, success, format }]"
    :disabled="disabled"
    :aria-label="label"
    :title="label"
    :aria-pressed="pressed || undefined"
    @mousedown="(e) => preventMousedownDefault && e.preventDefault()"
    @click="emit('click', $event)"
  >
    <slot />
  </button>
</template>

<style scoped>
.icon-btn {
  display: inline-grid;
  place-items: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--ui-ink-2, #5b6470);
  cursor: pointer;
}
.icon-btn:hover:not(:disabled) {
  background: var(--ui-surface-2, #f6f8fa);
  color: var(--ui-ink, #1b1f24);
}
.icon-btn.pressed,
.icon-btn.primary {
  background: var(--ui-accent-soft, #eaf1fe);
  color: var(--ui-accent, #2f6feb);
  border-color: color-mix(in srgb, var(--ui-accent, #2f6feb) 35%, transparent);
}
.icon-btn:disabled {
  opacity: 0.45;
  cursor: default;
}
</style>
