<script setup lang="ts">
/**
 * Кнопка панели действий: компактная иконка + тултип (hover / long-press).
 */
import { computed, nextTick, ref, toRef, watch } from "vue";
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
const tipStyle = ref<Record<string, string>>({});
const {
  tooltipVisible,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onTouchStart,
  onTouchEnd,
  onTouchCancel,
  onMouseEnter,
  onMouseLeave,
  consumeSuppressClick,
} = useLongPressTooltip(rootRef, toRef(props, "title"));

const tipShown = computed(() => tooltipVisible.value);

function placeTip(): void {
  const el = rootRef.value;
  if (!el) return;
  const r = el.getBoundingClientRect();
  const gap = 8;
  tipStyle.value = {
    position: "fixed",
    top: `${Math.round(r.top + r.height / 2)}px`,
    left: `${Math.round(r.left - gap)}px`,
    transform: "translate(-100%, -50%)",
  };
}

watch(tooltipVisible, (on) => {
  if (!on) return;
  void nextTick(() => placeTip());
});

function onClick(event: MouseEvent): void {
  if (consumeSuppressClick()) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }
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
  <Teleport to="body">
    <span v-if="tipShown" class="pm-action-tip" role="tooltip" :style="tipStyle">{{ title }}</span>
  </Teleport>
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

<style>
/* Teleport в body — без scoped, чтобы стили дошли до tip. */
.pm-action-tip {
  z-index: 40;
  max-width: 220px;
  padding: 4px 8px;
  border-radius: 6px;
  background: rgba(16, 18, 24, 0.94);
  border: 1px solid rgba(255, 255, 255, 0.16);
  box-shadow: 0 4px 14px rgba(0, 0, 0, 0.35);
  color: #f3f6fb;
  font: 500 12px/1.3 system-ui, sans-serif;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  pointer-events: none;
}
</style>
