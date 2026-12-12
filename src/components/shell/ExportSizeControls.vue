<script setup lang="ts">
import { computed } from "vue";
import { MIN_IMAGE_SIDE, MAX_IMAGE_SIDE, type ImageSize } from "@/composables/useImageSize";
import { useAppLocale } from "@/composables/useAppLocale";
import { tt } from "@/constants/tooltipMessages";
import SidebarIconButton from "@/components/shell/SidebarIconButton.vue";

const props = defineProps<{
  activeSize: ImageSize;
  isCustom: boolean;
  lock: boolean;
  transparent: boolean;
  /** Без собственной рамки — когда контрол уже внутри модалки. */
  plain?: boolean;
}>();

const emit = defineEmits<{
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

const label = computed(() => `${Math.round(props.activeSize.width)}×${Math.round(props.activeSize.height)}`);

function onInput(axis: "w" | "h", event: Event): void {
  const value = Number((event.target as HTMLInputElement).value);
  if (!Number.isFinite(value) || value <= 0) return;
  if (axis === "w") emit("setWidth", value);
  else emit("setHeight", value);
}
</script>

<template>
  <div class="export-size" :class="{ 'export-size--plain': plain }" data-testid="export-size">
    <div class="export-size__mode" role="group">
      <SidebarIconButton
        name="wand"
        size="sm"
        :pressed="!isCustom"
        :label="tip('sidebar.export.auto')"
        @click="emit('reset')"
      />
      <SidebarIconButton
        name="builder"
        size="sm"
        :pressed="isCustom"
        :label="tip('sidebar.export.manual')"
        @click="isCustom || emit('setWidth', activeSize.width)"
      />
    </div>
    <div class="export-size__meta">
      <label class="export-size__transparent">
        <input
          type="checkbox"
          :checked="transparent"
          data-testid="export-transparent"
          @change="emit('setTransparent', ($event.target as HTMLInputElement).checked)"
        >
        <span>◻ Прозрачный фон</span>
      </label>
      <span class="export-size__label">{{ label }}</span>
    </div>
    <template v-if="isCustom">
      <label class="export-size__row">
        <span>Ширина, px</span>
        <input
          type="number"
          :min="MIN_IMAGE_SIDE"
          :max="MAX_IMAGE_SIDE"
          step="10"
          :value="Math.round(activeSize.width)"
          @change="onInput('w', $event)"
        >
      </label>
      <label class="export-size__row">
        <span>Высота, px</span>
        <input
          type="number"
          :min="MIN_IMAGE_SIDE"
          :max="MAX_IMAGE_SIDE"
          step="10"
          :value="Math.round(activeSize.height)"
          @change="onInput('h', $event)"
        >
      </label>
      <label class="export-size__lock">
        <input
          type="checkbox"
          :checked="lock"
          data-testid="export-size-lock"
          @change="emit('setLock', ($event.target as HTMLInputElement).checked)"
        >
        <span>🔗 Сохранять пропорции</span>
      </label>
    </template>
  </div>
</template>

<style scoped>
.export-size {
  display: grid;
  gap: 6px;
  min-width: 0;
  width: 100%;
  box-sizing: border-box;
  padding: 8px;
  border: 1px solid var(--ui-border, #d0d4dc);
  border-radius: 8px;
  font-size: 0.8rem;
}

.export-size--plain {
  padding: 0;
  border: none;
  border-radius: 0;
}

.export-size__mode {
  display: flex;
  align-items: center;
  gap: 6px;
}

.export-size__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  /* Узкий экран: «Прозрачный фон» и размер не толкают друг друга за край. */
  flex-wrap: wrap;
}

.export-size__transparent {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  flex: 0 0 auto;
  white-space: nowrap;
}

.export-size__label {
  margin-left: auto;
  font-variant-numeric: tabular-nums;
  color: var(--text-muted, #6b7280);
  white-space: nowrap;
}

.export-size__row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(72px, 90px);
  align-items: center;
  gap: 8px;
}

.export-size__row input {
  width: 100%;
  padding: 4px 6px;
  border: 1px solid var(--border, #d0d4dc);
  border-radius: 6px;
}

.export-size__lock {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  flex-wrap: wrap;
}
</style>
