<script setup lang="ts">
/**
 * Выбор групп из присланного .mmd (BL-166): какие команды вставить в карту.
 * Список — только команды файла, люди и внутренние связи идут вместе с ними.
 */
import { computed, ref, watch } from "vue";
import type { ImportGroupOption } from "@/core/edit/panel";

const props = defineProps<{
  open: boolean;
  fileName: string;
  groups: ImportGroupOption[];
}>();

const emit = defineEmits<{
  (e: "confirm", ids: string[]): void;
  (e: "close"): void;
}>();

const picked = ref<Set<string>>(new Set());

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    picked.value = new Set(props.groups.map((g) => g.id));
  },
  { immediate: true },
);

const totalPeople = computed(() =>
  props.groups.filter((g) => picked.value.has(g.id)).reduce((sum, g) => sum + g.count, 0),
);

function toggle(id: string): void {
  const next = new Set(picked.value);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  picked.value = next;
}

function submit(): void {
  if (!picked.value.size) return;
  emit("confirm", props.groups.filter((g) => picked.value.has(g.id)).map((g) => g.id));
}
</script>

<template>
  <div v-if="open" class="overlay" @pointerdown.self="emit('close')">
    <div class="dialog">
      <h2>Группы из {{ fileName }}</h2>
      <p class="hint">Люди и связи внутри групп переносятся вместе с рамкой.</p>
      <ul class="groups">
        <li v-for="g in groups" :key="g.id">
          <label>
            <input type="checkbox" :checked="picked.has(g.id)" @change="toggle(g.id)" />
            <span class="name">{{ g.label }}</span>
            <span class="count">{{ g.count }}</span>
          </label>
        </li>
      </ul>
      <p v-if="!groups.length" class="hint">В файле нет групп с людьми.</p>
      <div class="actions">
        <button type="button" class="primary" :disabled="!picked.size" @click="submit">
          Вставить{{ totalPeople ? ` (${totalPeople})` : "" }}
        </button>
        <button type="button" @click="emit('close')">Отмена</button>
      </div>
    </div>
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
  width: min(420px, 100%);
  max-height: 80vh;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px;
  border-radius: 14px;
  background: var(--surface, #fff);
  box-shadow: 0 18px 48px rgba(0, 0, 0, 0.28);
}

h2 {
  margin: 0;
  font-size: 16px;
}

.hint {
  margin: 0;
  font-size: 12px;
  opacity: 0.75;
}

.groups {
  margin: 0;
  padding: 0;
  list-style: none;
  overflow-y: auto;
  border: 1px solid rgba(127, 127, 127, 0.25);
  border-radius: 10px;
}

.groups li + li {
  border-top: 1px solid rgba(127, 127, 127, 0.2);
}

.groups label {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  cursor: pointer;
}

.groups .name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.groups .count {
  font-size: 12px;
  opacity: 0.7;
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
