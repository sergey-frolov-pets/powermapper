<script setup lang="ts">
/** Контекстное меню холста (BL-100): пункты готовит App, здесь только показ и выбор. */
import { computed, onBeforeUnmount, onMounted } from "vue";

import type { MenuItem } from "./context-menu";
const props = defineProps<{ x: number; y: number; items: MenuItem[] }>();
const emit = defineEmits<{ (e: "pick", id: string): void; (e: "close"): void }>();

/** Не выпускаем меню за край окна. */
const pos = computed(() => ({
  left: Math.max(4, Math.min(props.x, window.innerWidth - 196)),
  top: Math.max(4, Math.min(props.y, window.innerHeight - 24 - props.items.length * 27)),
}));

function onDocDown(e: MouseEvent): void {
  const el = e.target as HTMLElement | null;
  if (el?.closest(".ctx-menu")) return;
  emit("close");
}

function onKey(e: KeyboardEvent): void {
  if (e.key === "Escape") {
    e.stopPropagation();
    emit("close");
  }
}

onMounted(() => {
  window.addEventListener("pointerdown", onDocDown, true);
  window.addEventListener("keydown", onKey, true);
});
onBeforeUnmount(() => {
  window.removeEventListener("pointerdown", onDocDown, true);
  window.removeEventListener("keydown", onKey, true);
});
</script>

<template>
  <div
    class="ctx-menu"
    :style="{ left: `${pos.left}px`, top: `${pos.top}px` }"
    role="menu"
  >
    <template v-for="item in items" :key="item.id">
      <div v-if="item.before" class="sep" />
      <button
        type="button"
        role="menuitem"
        :disabled="item.disabled"
        @click="emit('pick', item.id); emit('close')"
      >
        {{ item.label }}
      </button>
    </template>
  </div>
</template>

<style scoped>
/* Контекстное меню — на токенах обвязки (BL-161). */
.ctx-menu {
  position: fixed;
  z-index: 30;
  min-width: 190px;
  padding: var(--ui-s1);
  background: var(--ui-surface);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-r-sm);
  box-shadow: var(--ui-shadow-2);
  display: flex;
  flex-direction: column;
  gap: 1px;
  font-family: var(--ui-font);
}
button {
  font: var(--ui-text-sm) var(--ui-font);
  text-align: left;
  padding: 5px 8px;
  border: none;
  border-radius: 4px;
  background: none;
  color: var(--ui-ink);
  cursor: pointer;
}
button:hover:not(:disabled),
button:focus-visible:not(:disabled) {
  background: var(--ui-accent-soft);
  color: var(--ui-ink);
}
button:disabled {
  color: var(--ui-ink-3);
  cursor: default;
}
.sep {
  height: 1px;
  margin: 3px 4px;
  background: var(--ui-border);
}
</style>
