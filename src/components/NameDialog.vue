<script setup lang="ts">
/**
 * Модалка с одним полем имени (переименовать карту/папку, новая папка).
 */
import { ref, watch } from "vue";

const props = defineProps<{
  open: boolean;
  title: string;
  label?: string;
  initial: string;
  confirmLabel?: string;
  testId?: string;
  inputTestId?: string;
}>();

const emit = defineEmits<{
  save: [name: string];
  close: [];
}>();

const value = ref("");
const error = ref("");

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    value.value = props.initial;
    error.value = "";
  },
  { immediate: true },
);

function submit(): void {
  const next = value.value.trim();
  if (!next) {
    error.value = "Укажите имя";
    return;
  }
  emit("save", next);
}
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="overlay"
      :data-testid="testId ?? 'name-dialog'"
      @pointerdown.self="emit('close')"
    >
      <form class="dialog" @submit.prevent="submit">
        <h2>{{ title }}</h2>
        <label class="field">
          <span>{{ label ?? "Название" }}</span>
          <input
            v-model="value"
            type="text"
            maxlength="120"
            autofocus
            autocomplete="off"
            :data-testid="inputTestId ?? 'name-dialog-input'"
          />
        </label>
        <p v-if="error" class="err">{{ error }}</p>
        <div class="actions">
          <button type="submit" class="primary" data-testid="name-dialog-save">
            {{ confirmLabel ?? "Сохранить" }}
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
  z-index: 100;
  display: grid;
  place-items: center;
  padding: 16px;
  box-sizing: border-box;
  background: rgba(10, 14, 20, 0.42);
}
.dialog {
  width: min(380px, 100%);
  max-width: 100%;
  box-sizing: border-box;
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
.field input {
  padding: 7px 9px;
  border: 1px solid rgba(127, 127, 127, 0.4);
  border-radius: 8px;
  font: inherit;
  background: transparent;
  color: inherit;
}
.err {
  margin: 0;
  font-size: 12px;
  color: var(--ui-danger, #cf222e);
}
.actions {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
}
.actions button {
  height: auto;
  min-height: 32px;
  padding: 7px 14px;
  border: 1px solid rgba(127, 127, 127, 0.4);
  border-radius: 8px;
  background: transparent;
  color: inherit;
  cursor: pointer;
  font: inherit;
  line-height: 1.2;
  box-sizing: border-box;
}
.actions .primary {
  background: #2f6fed;
  border-color: #2f6fed;
  color: #fff;
}
</style>
