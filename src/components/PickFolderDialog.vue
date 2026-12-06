<script setup lang="ts">
/**
 * Выбор папки (перенос карты) или родителя (перенос папки).
 */
import { ref, watch } from "vue";

export interface FolderOption {
  id: string;
  name: string;
}

const props = defineProps<{
  open: boolean;
  title: string;
  options: FolderOption[];
  /** Текущее значение; null — корень. */
  initialId?: string | null;
  rootLabel?: string;
  confirmLabel?: string;
  testId?: string;
}>();

const emit = defineEmits<{
  save: [folderId: string | null];
  close: [];
}>();

/** "" = корень. */
const picked = ref("");

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    picked.value = props.initialId ?? "";
  },
  { immediate: true },
);

function submit(): void {
  emit("save", picked.value === "" ? null : picked.value);
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="overlay"
      :data-testid="testId ?? 'pick-folder-dialog'"
      @pointerdown.self="emit('close')"
    >
      <form class="dialog" @submit.prevent="submit">
        <h2>{{ title }}</h2>
        <label class="field">
          <span>Папка</span>
          <select v-model="picked" data-testid="pick-folder-select">
            <option value="">{{ rootLabel ?? "— корень библиотеки —" }}</option>
            <option v-for="f in options" :key="f.id" :value="f.id">{{ f.name }}</option>
          </select>
        </label>
        <div class="actions">
          <button type="submit" class="primary" data-testid="pick-folder-save">
            {{ confirmLabel ?? "Перенести" }}
          </button>
          <button type="button" @click="emit('close')">Отмена</button>
        </div>
      </form>
    </div>
  </Teleport>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 60;
  display: grid;
  place-items: center;
  padding: 16px;
  background: rgba(10, 14, 20, 0.42);
}
.dialog {
  width: min(380px, 100%);
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px;
  border-radius: 14px;
  background: var(--ui-surface, var(--surface, #fff));
  color: var(--ui-ink, inherit);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.28);
}
h2 {
  margin: 0;
  font-size: 16px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
}
.field select {
  padding: 7px 9px;
  border: 1px solid rgba(127, 127, 127, 0.4);
  border-radius: 8px;
  font: inherit;
  background: transparent;
  color: inherit;
}
.actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}
.actions button {
  padding: 7px 14px;
  border: 1px solid rgba(127, 127, 127, 0.4);
  border-radius: 8px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font: inherit;
}
.actions .primary {
  background: #2f6fed;
  border-color: #2f6fed;
  color: #fff;
}
</style>
