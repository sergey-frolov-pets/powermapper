<script setup lang="ts">
/**
 * Подтверждение опасного действия (удаление карты/папки).
 * Enter подтверждает, Esc отменяет.
 */
import { onBeforeUnmount, watch } from "vue";

const props = defineProps<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  testId?: string;
}>();

const emit = defineEmits<{
  confirm: [];
  close: [];
}>();

function onKey(event: KeyboardEvent): void {
  if (!props.open) return;
  if (event.key !== "Enter" && event.key !== "Escape") return;
  event.preventDefault();
  event.stopPropagation();
  if (event.key === "Enter") emit("confirm");
  else emit("close");
}

watch(
  () => props.open,
  (open) => {
    if (open) window.addEventListener("keydown", onKey, true);
    else window.removeEventListener("keydown", onKey, true);
  },
  { immediate: true },
);

onBeforeUnmount(() => window.removeEventListener("keydown", onKey, true));
</script>

<template>
  <!-- Вне сайдбара: иначе overflow/скролл панели рисуется поверх оверлея -->
  <Teleport to="body">
    <div
      v-if="open"
      class="overlay"
      :data-testid="testId ?? 'confirm-dialog'"
      @pointerdown.self="emit('close')"
    >
      <div class="dialog" role="alertdialog" :aria-label="title">
        <h2>{{ title }}</h2>
        <p class="msg">{{ message }}</p>
        <div class="actions">
          <button
            type="button"
            class="primary"
            :class="{ danger: danger !== false }"
            data-testid="confirm-ok"
            @click.stop="emit('confirm')"
          >
            {{ confirmLabel ?? "Удалить" }}
          </button>
          <button type="button" data-testid="confirm-cancel" @click.stop="emit('close')">Отмена</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  /* Выше .sidebar (50) и .scrim (40); рендер в body через Teleport */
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
.msg {
  margin: 0;
  font-size: 13px;
  line-height: 1.4;
  color: var(--ui-ink-2, inherit);
  opacity: 0.92;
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
.actions .primary.danger {
  background: var(--ui-danger, #cf222e);
  border-color: var(--ui-danger, #cf222e);
}
</style>
