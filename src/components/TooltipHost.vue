<script setup lang="ts">
/**
 * Один тултип на вкладку: IconButton публикует его в реестр.
 * Рисуем поверх сайдбара и панели презентации.
 */
import { nextTick, ref, watch } from "vue";
import { useTooltipRegistry } from "@/composables/useTooltipRegistry";

const TIP_GAP_PX = 8;
const VIEWPORT_MARGIN_PX = 8;

const { tooltipState } = useTooltipRegistry();
const tipRef = ref<HTMLElement | null>(null);
const tipStyle = ref<Record<string, string>>({});

function writeTip(shiftX: number): void {
  const entry = tooltipState.value;
  if (!entry) return;
  const rect = entry.anchor.getBoundingClientRect();
  const below = entry.placement === "bottom";
  tipStyle.value = {
    top: `${Math.round(below ? rect.bottom + TIP_GAP_PX : rect.top - TIP_GAP_PX)}px`,
    left: `${Math.round(rect.left + rect.width / 2)}px`,
    transform: below
      ? `translate(calc(-50% + ${shiftX}px), 0)`
      : `translate(calc(-50% + ${shiftX}px), -100%)`,
  };
}

async function placeTip(): Promise<void> {
  const entry = tooltipState.value;
  if (!entry) return;
  writeTip(0);
  await nextTick();
  const tip = tipRef.value;
  if (!tip || tooltipState.value !== entry) return;
  const box = tip.getBoundingClientRect();
  let shiftX = 0;
  if (box.left < VIEWPORT_MARGIN_PX) shiftX = VIEWPORT_MARGIN_PX - box.left;
  else if (box.right > window.innerWidth - VIEWPORT_MARGIN_PX) {
    shiftX = window.innerWidth - VIEWPORT_MARGIN_PX - box.right;
  }
  if (shiftX !== 0) writeTip(shiftX);
}

watch(tooltipState, () => {
  if (!tooltipState.value) return;
  void placeTip();
});
</script>

<template>
  <Teleport to="body">
    <span
      v-if="tooltipState"
      ref="tipRef"
      class="pm-icon-tip"
      role="tooltip"
      :style="tipStyle"
    >{{ tooltipState.label }}</span>
  </Teleport>
</template>

<style>
.pm-icon-tip {
  position: fixed;
  z-index: 1200;
  max-width: 240px;
  padding: 4px 8px;
  border-radius: var(--ui-r-sm, 6px);
  background: var(--ui-ink, #1b1f24);
  color: var(--ui-bg, #f4f5f7);
  box-shadow: var(--ui-shadow-2, 0 8px 24px rgba(27, 31, 36, 0.16));
  font: 500 var(--ui-text-sm, 12px) / 1.35 var(--ui-font, system-ui, sans-serif);
  pointer-events: none;
}
</style>
