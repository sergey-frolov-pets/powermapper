<script setup lang="ts">
/**
 * Разблокировка защищённой папки библиотеки.
 */
import { ref, watch } from "vue";
import type { LibraryFolder } from "@/core/library/folders";

const props = defineProps<{
  open: boolean;
  folder: LibraryFolder | null;
  busy?: boolean;
  error?: string;
}>();

const emit = defineEmits<{
  unlock: [password: string];
  close: [];
}>();

const password = ref("");

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    password.value = "";
  },
  { immediate: true },
);

function submit(): void {
  if (!password.value) return;
  emit("unlock", password.value);
}
</script>

<template>
  <div v-if="open" class="overlay" data-testid="folder-unlock-dialog" @pointerdown.self="emit('close')">
    <form class="dialog" @submit.prevent="submit">
      <h2>Папка закрыта</h2>
      <p class="dialog-note">
        Введите пароль для «{{ folder?.name ?? "папки" }}».
      </p>
      <label class="field">
        <span>Пароль</span>
        <input
          v-model="password"
          type="password"
          maxlength="128"
          autofocus
          data-testid="folder-unlock-password"
          autocomplete="current-password"
        />
      </label>
      <p v-if="error" class="form-error" role="alert">{{ error }}</p>
      <div class="actions">
        <button
          type="submit"
          class="primary"
          data-testid="folder-unlock-submit"
          :disabled="!password || busy"
        >
          Открыть
        </button>
        <button type="button" @click="emit('close')">Отмена</button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 0 0 10px;
  font-size: var(--ui-text-sm);
  color: var(--ui-ink-2);
}
.field input {
  height: var(--ui-control);
  padding: 0 10px;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-r-sm);
  background: var(--ui-surface);
  color: var(--ui-ink);
  font: inherit;
}
.form-error {
  margin: 0 0 8px;
  color: var(--ui-danger);
  font-size: var(--ui-text-sm);
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.actions button {
  height: var(--ui-control);
  padding: 0 12px;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-r-sm);
  background: var(--ui-surface);
  color: var(--ui-ink);
  font: inherit;
  cursor: pointer;
}
.actions .primary {
  background: var(--ui-accent);
  border-color: transparent;
  color: var(--ui-accent-ink);
}
.actions .primary:disabled {
  opacity: 0.5;
  cursor: default;
}
</style>
