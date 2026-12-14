<script setup lang="ts">
/**
 * Быстрый экспорт карты: SVG, PNG, буфер и модалка размера.
 * Стоит рядом с undo/redo в сайдбаре и в мобильной шапке.
 */
import SidebarIconButton from "@/components/shell/SidebarIconButton.vue";
import { useAppLocale } from "@/composables/useAppLocale";
import { tt } from "@/constants/tooltipMessages";

defineProps<{
  disabled?: boolean;
}>();

const emit = defineEmits<{
  downloadSvg: [];
  downloadPng: [];
  copyPng: [];
  downloadComms: [];
  openSize: [];
}>();

const { locale } = useAppLocale();
function tip(key: string): string {
  return tt(key, locale.value);
}
</script>

<template>
  <div class="export-shortcuts">
    <SidebarIconButton
      name="file-image"
      :label="tip('sidebar.export.svg')"
      :disabled="disabled"
      test-id="quick-svg"
      @click="emit('downloadSvg')"
    />
    <SidebarIconButton
      name="image-down"
      :label="tip('sidebar.export.png')"
      :disabled="disabled"
      test-id="quick-png"
      @click="emit('downloadPng')"
    />
    <SidebarIconButton
      name="clipboard-copy"
      :label="tip('sidebar.export.copyPng')"
      :disabled="disabled"
      test-id="quick-copy"
      @click="emit('copyPng')"
    />
    <SidebarIconButton
      name="sheet"
      :label="tip('sidebar.export.commsXlsx')"
      :disabled="disabled"
      test-id="quick-comms"
      @click="emit('downloadComms')"
    />
    <SidebarIconButton
      name="resize"
      :label="tip('sidebar.export.size')"
      :disabled="disabled"
      test-id="quick-size"
      @click="emit('openSize')"
    />
  </div>
</template>

<style scoped>
.export-shortcuts {
  display: inline-flex;
  align-items: center;
  gap: var(--ui-s1);
  flex: none;
}
</style>
