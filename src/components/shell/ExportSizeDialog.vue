<script setup lang="ts">
/**
 * Модалка размера и прозрачности экспорта (SVG, PNG, буфер).
 */
import ExportSizeControls from "@/components/shell/ExportSizeControls.vue";
import { useAppLocale } from "@/composables/useAppLocale";
import { tt } from "@/constants/tooltipMessages";
import type { ImageSize } from "@/composables/useImageSize";

defineProps<{
  open: boolean;
  activeSize: ImageSize;
  isCustom: boolean;
  lock: boolean;
  transparent: boolean;
}>();

const emit = defineEmits<{
  close: [];
  setWidth: [value: number];
  setHeight: [value: number];
  setLock: [value: boolean];
  setTransparent: [value: boolean];
  reset: [];
}>();

const { locale } = useAppLocale();
function tip(key: string): string {
  return tt(key, locale.value);
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="overlay"
      data-testid="export-size-dialog"
      @pointerdown.self="emit('close')"
    >
      <div
        class="dialog"
        role="dialog"
        aria-modal="true"
        :aria-label="tip('sidebar.export.size')"
      >
        <header class="head">
          <h2>{{ tip('sidebar.export.size') }}</h2>
          <button type="button" class="icon" aria-label="Закрыть" @click="emit('close')">×</button>
        </header>
        <ExportSizeControls
          plain
          :active-size="activeSize"
          :is-custom="isCustom"
          :lock="lock"
          :transparent="transparent"
          @set-width="emit('setWidth', $event)"
          @set-height="emit('setHeight', $event)"
          @set-lock="emit('setLock', $event)"
          @set-transparent="emit('setTransparent', $event)"
          @reset="emit('reset')"
        />
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: grid;
  place-items: center;
  padding: var(--ui-s4);
  box-sizing: border-box;
  background: color-mix(in srgb, var(--ui-ink) 42%, transparent);
}

.dialog {
  width: min(360px, 100%);
  max-width: 100%;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: var(--ui-s3);
  padding: var(--ui-s4);
  border-radius: var(--ui-r-lg);
  background: var(--ui-surface);
  color: var(--ui-ink);
  box-shadow: var(--ui-shadow-2);
}

.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--ui-s2);
}

h2 {
  margin: 0;
  font-size: var(--ui-title);
  font-weight: 600;
}

.icon {
  flex: none;
  width: var(--ui-hit);
  height: var(--ui-hit);
  border: none;
  border-radius: var(--ui-r-sm);
  background: transparent;
  color: var(--ui-ink);
  font: 400 22px / 1 var(--ui-font);
  cursor: pointer;
}

.icon:hover {
  background: var(--ui-surface-2);
}
</style>
