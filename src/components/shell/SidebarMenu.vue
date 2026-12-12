<script setup lang="ts">
/**
 * Компактное выпадающее меню: одна кнопка-значок, пункты внутри.
 */
import { nextTick, onBeforeUnmount, ref, watch } from "vue";
import IconButton from "@/components/IconButton.vue";
import ActionIcon from "@/components/icons/ActionIcon.vue";
import type { ActionIconName } from "@/components/icons/ActionIcon.vue";

const props = defineProps<{
  label: string;
  title?: string;
  disabled?: boolean;
  testId?: string;
  icon?: ActionIconName;
}>();

const PANEL_WIDTH_PX = 260;
const PANEL_GAP_PX = 4;
const VIEWPORT_MARGIN_PX = 8;

const open = ref(false);
const root = ref<HTMLElement | null>(null);
const panelStyle = ref<Record<string, string>>({});

function placePanel(): void {
  const anchor = root.value;
  if (!anchor || !open.value) return;
  const rect = anchor.getBoundingClientRect();
  const maxLeft = window.innerWidth - VIEWPORT_MARGIN_PX - PANEL_WIDTH_PX;
  const left = Math.max(VIEWPORT_MARGIN_PX, Math.min(rect.left, maxLeft));
  panelStyle.value = {
    position: "fixed",
    top: `${Math.round(rect.bottom + PANEL_GAP_PX)}px`,
    left: `${Math.round(left)}px`,
    width: `${PANEL_WIDTH_PX}px`,
    zIndex: "80",
  };
}

function toggle(): void {
  if (props.disabled) return;
  open.value = !open.value;
  if (open.value) placePanel();
}

function close(): void {
  open.value = false;
}

function onDocPointer(e: PointerEvent): void {
  if (!open.value || !root.value) return;
  if (e.target instanceof Node && root.value.contains(e.target)) return;
  close();
}

function bindPanel(value: boolean): void {
  if (value) {
    document.addEventListener("pointerdown", onDocPointer, true);
    window.addEventListener("scroll", placePanel, true);
    window.addEventListener("resize", placePanel);
    void nextTick(() => placePanel());
    return;
  }
  document.removeEventListener("pointerdown", onDocPointer, true);
  window.removeEventListener("scroll", placePanel, true);
  window.removeEventListener("resize", placePanel);
}

watch(open, bindPanel);

onBeforeUnmount(() => bindPanel(false));

defineExpose({ close, open });
</script>

<template>
  <div ref="root" class="side-menu" :class="{ open, disabled }">
    <IconButton
      :label="title || label"
      :disabled="disabled"
      :pressed="open"
      :aria-expanded="open"
      aria-haspopup="menu"
      extra-class="btn-menu"
      :data-testid="testId"
      @click.stop="toggle"
    >
      <slot name="icon">
        <ActionIcon v-if="icon" :name="icon" />
      </slot>
    </IconButton>
    <div v-if="open" class="side-menu-panel" role="menu" :aria-label="label" :style="panelStyle" @click.stop>
      <slot :close="close" />
    </div>
  </div>
</template>

<style scoped>
.side-menu {
  position: relative;
  flex: 0 0 auto;
}
.side-menu :deep(.btn-menu) {
  position: relative;
}
.side-menu :deep(.btn-menu)::after {
  content: "";
  position: absolute;
  right: 3px;
  bottom: 3px;
  border: 3px solid transparent;
  border-bottom-color: currentColor;
  border-right-color: currentColor;
  opacity: 0.7;
  pointer-events: none;
}
.side-menu-panel {
  position: absolute;
  z-index: 20;
  top: calc(100% + 4px);
  left: 0;
  width: max-content;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 6px;
  background: var(--ui-surface);
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--ui-r-sm);
  box-shadow: var(--ui-shadow-2);
}
.disabled {
  opacity: 0.55;
}
</style>
