<script setup lang="ts">
/**
 * Кнопка панели действий: компактная иконка, без всплывающей панели подсказки.
 */
import { ref, toRef } from "vue";
import { useLongPressTooltip } from "@/composables/useLongPressTooltip";

const props = defineProps<{
  id: string;
  title: string;
  danger?: boolean;
  disabled?: boolean;
  paths: string[];
}>();

const emit = defineEmits<{ (e: "action", id: string): void }>();

const rootRef = ref<HTMLElement | null>(null);
const {
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onTouchStart,
  onTouchEnd,
  onTouchCancel,
  onMouseEnter,
  onMouseLeave,
  hideTooltipOnActivate,
  consumeSuppressClick,
} = useLongPressTooltip(rootRef, toRef(props, "title"));

function onClick(event: MouseEvent): void {
  if (consumeSuppressClick()) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
  hideTooltipOnActivate();
  emit("action", props.id);
}
</script>

<template>
  <button
    ref="rootRef"
    type="button"
    class="action"
    :class="{ danger }"
    :disabled="disabled"
    :aria-label="title"
    @pointerdown="onPointerDown"
    @pointerup="onPointerUp"
    @pointercancel="onPointerCancel"
    @touchstart.passive="onTouchStart"
    @touchend="onTouchEnd"
    @touchcancel="onTouchCancel"
    @mouseenter="onMouseEnter"
    @mouseleave="onMouseLeave"
    @click="onClick"
  >
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path v-for="(d, i) in paths" :key="i" :d="d" />
    </svg>
  </button>
</template>

<style scoped>
.action {
  position: relative;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #eef2f8;
  cursor: pointer;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.action:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.14);
}

.action:focus-visible {
  outline: 2px solid #6ea8ff;
  outline-offset: 1px;
}

.action:disabled {
  opacity: 0.35;
  cursor: default;
}

.action.danger:hover:not(:disabled) {
  background: rgba(232, 84, 84, 0.32);
}

.action svg {
  width: 15px;
  height: 15px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.4;
  stroke-linecap: round;
  stroke-linejoin: round;
}

@media (pointer: coarse) {
  .action {
    width: 36px;
    height: 36px;
  }
  .action svg {
    width: 17px;
    height: 17px;
  }
}
</style>
