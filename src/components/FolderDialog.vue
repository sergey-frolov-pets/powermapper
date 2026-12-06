<script setup lang="ts">
/**
 * Создание / правка папки библиотеки + пароль (BL-207).
 */
import { computed, ref, watch } from "vue";
import { folderHasPassword } from "@/core/library/folder-password";
import type { LibraryFolder } from "@/core/library/folders";

const props = defineProps<{
  open: boolean;
  mode: "create" | "edit";
  folder: LibraryFolder | null;
  parentId: string | null;
}>();

const emit = defineEmits<{
  save: [value: {
    name: string;
    parentId: string | null;
    folderId?: string;
    password?: string | null;
    clearPassword?: boolean;
  }];
  close: [];
}>();

const name = ref("");
const password = ref("");
const password2 = ref("");
const clearPassword = ref(false);
const error = ref("");

const hasPassword = computed(() =>
  props.mode === "edit" && props.folder ? folderHasPassword(props.folder) : false,
);

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    name.value = props.mode === "edit" ? (props.folder?.name ?? "") : "Новая папка";
    password.value = "";
    password2.value = "";
    clearPassword.value = false;
    error.value = "";
  },
  { immediate: true },
);

function submit(): void {
  error.value = "";
  const nextName = name.value.trim();
  if (!nextName) {
    error.value = "Укажите имя папки";
    return;
  }
  if (clearPassword.value) {
    emit("save", {
      name: nextName,
      parentId: props.parentId,
      folderId: props.folder?.id,
      clearPassword: true,
    });
    return;
  }
  const pwd = password.value;
  if (pwd || password2.value) {
    if (pwd !== password2.value) {
      error.value = "Пароли не совпадают";
      return;
    }
    if (!pwd.trim()) {
      error.value = "Пароль пустой";
      return;
    }
  }
  emit("save", {
    name: nextName,
    parentId: props.parentId,
    folderId: props.folder?.id,
    password: pwd.trim() ? pwd : null,
  });
}
</script>

<template>
  <Teleport to="body">
    <div v-if="open" class="overlay" data-testid="folder-dialog" @pointerdown.self="emit('close')">
      <form class="dialog" @submit.prevent="submit">
      <h2>{{ mode === "create" ? "Новая папка" : "Свойства папки" }}</h2>

      <label class="field">
        <span>Название</span>
        <input
          v-model="name"
          type="text"
          maxlength="80"
          autofocus
          data-testid="folder-name"
          autocomplete="off"
        />
      </label>

      <fieldset class="pwd-block">
        <legend>Пароль</legend>
        <p v-if="hasPassword && !clearPassword" class="dialog-note">
          Пароль уже задан. Введите новый, чтобы сменить, или снимите защиту.
        </p>
        <label v-if="hasPassword" class="toggle">
          <input v-model="clearPassword" type="checkbox" data-testid="folder-clear-password" />
          <span>Снять пароль</span>
        </label>
        <template v-if="!clearPassword">
          <label class="field">
            <span>{{ hasPassword ? "Новый пароль" : "Пароль (необязательно)" }}</span>
            <input
              v-model="password"
              type="password"
              maxlength="128"
              data-testid="folder-password"
              autocomplete="new-password"
            />
          </label>
          <label class="field">
            <span>Ещё раз</span>
            <input
              v-model="password2"
              type="password"
              maxlength="128"
              data-testid="folder-password2"
              autocomplete="new-password"
            />
          </label>
        </template>
      </fieldset>

      <p v-if="error" class="form-error" role="alert">{{ error }}</p>

      <div class="actions">
        <button type="submit" class="primary" data-testid="folder-save" :disabled="!name.trim()">
          Сохранить
        </button>
        <button type="button" data-testid="folder-cancel" @click="emit('close')">Отмена</button>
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
.dialog h2 {
  margin: 0;
  font-size: 16px;
}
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
.pwd-block {
  margin: 0 0 10px;
  padding: 10px 12px;
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-r-md);
}
.pwd-block legend {
  padding: 0 4px;
  font-size: 11px;
  font-weight: 600;
  color: var(--ui-ink-2);
}
.toggle {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 8px;
  font-size: var(--ui-text-sm);
  color: var(--ui-ink);
  cursor: pointer;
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
  margin-top: 4px;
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
