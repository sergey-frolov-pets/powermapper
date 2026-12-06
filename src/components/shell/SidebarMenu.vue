<script setup lang="ts">
/**
 * Компактное выпадающее меню: одна кнопка-значок, пункты внутри.
 */
import { onBeforeUnmount, ref, watch } from "vue";

const props = defineProps<{
  label: string;
  title?: string;
  disabled?: boolean;
  testId?: string;
}>();

const open = ref(false);
const root = ref<HTMLElement | null>(null);

function toggle(): void {
  if (props.disabled) return;
  open.value = !open.value;
}

function close(): void {
  open.value = false;
}

function onDocPointer(e: PointerEvent): void {
  if (!open.value || !root.value) return;
  if (e.target instanceof Node && root.value.contains(e.target)) return;
  close();
}

watch(open, (value) => {
  if (value) document.addEventListener("pointerdown", onDocPointer, true);
  else document.removeEventListener("pointerdown", onDocPointer, true);
});

onBeforeUnmount(() => document.removeEventListener("pointerdown", onDocPointer, true));

defineExpose({ close, open });
</script>

<template>
  <div ref="root" class="side-menu" :class="{ open, disabled }">
    <button
      type="button"
      class="btn btn-menu"
      :disabled="disabled"
      :aria-expanded="open"
      :aria-haspopup="true"
      :title="title || label"
      :data-testid="testId"
      @click.stop="toggle"
    >
      <slot name="icon">{{ label }}</slot>
      <span class="caret" aria-hidden="true">▾</span>
    </button>
    <div v-if="open" class="side-menu-panel" role="menu" :aria-label="label" @click.stop>
      <slot :close="close" />
    </div>
  </div>
</template>

<style scoped>
.side-menu {
  position: relative;
  flex: 1;
  min-width: 0;
}
.btn-menu {
  width: 100%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: var(--ui-control-sm);
  padding: 0 8px;
  font-size: var(--ui-text-xs);
}
.caret {
  font-size: 9px;
  opacity: 0.7;
}
.side-menu-panel {
  position: absolute;
  z-index: 20;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  min-width: 100%;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 4px;
  background: var(--ui-surface);
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--ui-r-sm);
  box-shadow: var(--ui-shadow-2);
}
.side-menu-panel :deep(button) {
  width: 100%;
  justify-content: flex-start;
  height: var(--ui-control-sm);
  padding: 0 8px;
  border: none;
  border-radius: 4px;
  background: transparent;
  color: var(--ui-ink);
  font: 500 var(--ui-text-sm) / 1 var(--ui-font);
  text-align: left;
  cursor: pointer;
}
.side-menu-panel :deep(button:hover:not(:disabled)) {
  background: var(--ui-surface-2);
}
.side-menu-panel :deep(button:disabled) {
  opacity: 0.45;
  cursor: default;
}
.disabled {
  opacity: 0.55;
}
</style>
