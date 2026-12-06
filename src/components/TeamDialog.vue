<script setup lang="ts">
/**
 * Свойства группы (BL-166): имя и куда вложена.
 * Создание и правка — один диалог, отличается только заголовком.
 */
import { computed, ref, watch } from "vue";
import type { PowerMapDoc } from "@/core/model/doc";

const props = defineProps<{
  open: boolean;
  doc: PowerMapDoc | null;
  mode: "create" | "edit";
  teamId?: string;
}>();

const emit = defineEmits<{
  (e: "save", value: { label: string; parent?: string; levels?: number }): void;
  (e: "close"): void;
}>();

const label = ref("");
const parent = ref("");
/** Пустая строка — все уровни; число — видимая глубина структур группы. */
const levels = ref("");

const current = computed(() => props.doc?.teams.find((t) => t.id === props.teamId) ?? null);

/** Вложить группу в саму себя или в своего потомка нельзя. */
const options = computed(() => {
  const doc = props.doc;
  if (!doc) return [] as { id: string; label: string }[];
  const banned = new Set<string>();
  if (props.teamId) {
    banned.add(props.teamId);
    for (let guard = 0; guard < 50; guard += 1) {
      const added = doc.teams.filter((t) => t.parent && banned.has(t.parent) && !banned.has(t.id));
      if (!added.length) break;
      for (const t of added) banned.add(t.id);
    }
  }
  return doc.teams
    .filter((t) => !banned.has(t.id))
    .map((t) => ({ id: t.id, label: t.label || t.id }));
});

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    label.value = current.value?.label ?? (props.mode === "create" ? "Новая группа" : "");
    parent.value = current.value?.parent ?? "";
    levels.value = current.value?.levels === undefined ? "" : String(current.value.levels);
  },
  { immediate: true },
);

function submit(): void {
  const name = label.value.trim();
  if (!name) return;
  emit("save", {
    label: name,
    parent: parent.value || undefined,
    levels: levels.value === "" ? undefined : Number(levels.value),
  });
}
</script>

<template>
  <div v-if="open" class="overlay" @pointerdown.self="emit('close')">
    <form class="dialog" @submit.prevent="submit">
      <h2>{{ mode === "create" ? "Новая группа" : "Свойства группы" }}</h2>
      <label class="field">
        <span>Название</span>
        <input v-model="label" type="text" maxlength="80" autofocus />
      </label>
      <label class="field">
        <span>Вложена в</span>
        <select v-model="parent">
          <option value="">— корень карты —</option>
          <option v-for="t in options" :key="t.id" :value="t.id">{{ t.label }}</option>
        </select>
      </label>
      <label class="field">
        <span>Уровни</span>
        <select v-model="levels">
          <option value="">все</option>
          <option value="0">1 уровень</option>
          <option value="1">2 уровня</option>
          <option value="2">3 уровня</option>
          <option value="3">4 уровня</option>
        </select>
      </label>
      <div class="actions">
        <button type="submit" class="primary" :disabled="!label.trim()">Сохранить</button>
        <button type="button" @click="emit('close')">Отмена</button>
      </div>
    </form>
  </div>
</template>

<style scoped>
.overlay {
  position: fixed;
  inset: 0;
  z-index: 30;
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
  background: var(--surface, #fff);
  color: inherit;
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

.field input,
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
}

.actions .primary {
  background: #2f6fed;
  border-color: #2f6fed;
  color: #fff;
}

.actions .primary:disabled {
  opacity: 0.5;
  cursor: default;
}
</style>
