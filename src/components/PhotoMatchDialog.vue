<script setup lang="ts">
/**
 * Сопоставление индекса фото с карточками (BL-106).
 * Авто: колонка photo → id → имя; дальше ручная правка.
 */
import { computed, ref, watch } from "vue";
import type { Person } from "@/core/model/doc";
import type { PhotoIndex } from "@/core/photo/index-files";
import {
  applyManualMatches,
  suggestPhotoMatches,
  type MatchReason,
  type PhotoMatchPlan,
} from "@/core/photo/match";

const props = defineProps<{
  open: boolean;
  index: PhotoIndex | null;
  people: Person[];
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "apply", plan: PhotoMatchPlan): void;
  (e: "back"): void;
}>();

const plan = ref<PhotoMatchPlan | null>(null);
const overrides = ref<Record<string, string | null>>({});

const reasonLabel: Record<MatchReason, string> = {
  "photo-column": "колонка",
  id: "id",
  name: "имя",
  manual: "вручную",
};

watch(
  () => [props.open, props.index, props.people] as const,
  ([open, index]) => {
    if (!open || !index) {
      plan.value = null;
      overrides.value = {};
      return;
    }
    overrides.value = {};
    plan.value = suggestPhotoMatches(props.people, index);
  },
  { immediate: true },
);

const view = computed(() => {
  if (!plan.value || !props.index) return null;
  return applyManualMatches(plan.value, props.index, overrides.value);
});

const photoOptions = computed(() => props.index?.entries.map((e) => e.path) ?? []);

function setPhoto(personId: string, path: string): void {
  overrides.value = {
    ...overrides.value,
    [personId]: path || null,
  };
}

function clearPhoto(personId: string): void {
  overrides.value = { ...overrides.value, [personId]: null };
}

function submit(): void {
  if (!view.value || !view.value.matched) return;
  emit("apply", view.value);
}
</script>

<template>
  <div v-if="open && index" class="overlay" data-testid="photo-match" @pointerdown.self="emit('close')">
    <div class="dialog" role="dialog" aria-labelledby="photo-match-title">
      <h2 id="photo-match-title">Сопоставление фото</h2>
      <p class="hint">
        {{ index.label }} · {{ index.entries.length }} файл(ов) ·
        сопоставлено {{ view?.matched ?? 0 }} / {{ people.length }}
      </p>

      <div v-if="view" class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Карточка</th>
              <th>Фото</th>
              <th>Как</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in view.rows" :key="row.personId">
              <td>
                <div class="person">{{ row.personName }}</div>
                <div class="id">{{ row.personId }}</div>
              </td>
              <td>
                <select
                  :value="row.photoPath ?? ''"
                  :data-testid="`photo-match-${row.personId}`"
                  @change="setPhoto(row.personId, ($event.target as HTMLSelectElement).value)"
                >
                  <option value="">— нет —</option>
                  <option v-for="path in photoOptions" :key="path" :value="path">{{ path }}</option>
                </select>
              </td>
              <td class="reason">
                <template v-if="row.reason">{{ reasonLabel[row.reason] }}</template>
                <button
                  v-if="row.photoPath"
                  type="button"
                  class="link"
                  @click="clearPhoto(row.personId)"
                >
                  снять
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <p v-if="view?.unused.length" class="unused">
        Без карточки: {{ view.unused.slice(0, 8).join(", ")
        }}<template v-if="view.unused.length > 8">…</template>
      </p>

      <div class="actions">
        <button
          type="button"
          class="primary"
          data-testid="photo-match-apply"
          :disabled="!view?.matched"
          @click="submit"
        >
          Применить фото ({{ view?.matched ?? 0 }})
        </button>
        <button type="button" @click="emit('back')">Назад к индексу</button>
        <button type="button" @click="emit('close')">Закрыть</button>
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
  background: color-mix(in srgb, var(--pm-bg, #0f1419) 55%, transparent);
}
.dialog {
  width: min(760px, 100%);
  max-height: min(90vh, 800px);
  overflow: auto;
  padding: 20px 22px;
  border-radius: 12px;
  background: var(--pm-panel, #fff);
  color: var(--pm-fg, #111);
  border: 1px solid var(--pm-border, #d0d5dd);
  box-shadow: 0 16px 48px color-mix(in srgb, #000 28%, transparent);
  display: flex;
  flex-direction: column;
  gap: 12px;
}
h2 {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 650;
}
.hint {
  margin: 0;
  font-size: 0.9rem;
  opacity: 0.75;
}
.table-wrap {
  overflow: auto;
  max-height: 50vh;
  border: 1px solid var(--pm-border, #d0d5dd);
  border-radius: 8px;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.88rem;
}
th,
td {
  padding: 8px 10px;
  border-bottom: 1px solid var(--pm-border, #e4e7ec);
  text-align: left;
  vertical-align: top;
}
th {
  position: sticky;
  top: 0;
  background: var(--pm-panel, #f8fafc);
  font-weight: 600;
  z-index: 1;
}
.person {
  font-weight: 600;
}
.id {
  font-size: 0.78rem;
  opacity: 0.55;
}
select {
  font: inherit;
  width: 100%;
  max-width: 280px;
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid var(--pm-border, #d0d5dd);
  background: var(--pm-bg, #fff);
  color: inherit;
}
.reason {
  white-space: nowrap;
  font-size: 0.8rem;
  opacity: 0.75;
}
.link {
  margin-left: 8px;
  border: 0;
  background: none;
  color: var(--pm-accent, #2563eb);
  cursor: pointer;
  font: inherit;
  padding: 0;
}
.unused {
  margin: 0;
  font-size: 0.82rem;
  opacity: 0.7;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
}
button {
  font: inherit;
  padding: 8px 14px;
  border-radius: 8px;
  border: 1px solid var(--pm-border, #d0d5dd);
  background: var(--pm-bg, #fff);
  color: inherit;
  cursor: pointer;
}
button:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
button.primary {
  background: var(--pm-accent, #2563eb);
  border-color: transparent;
  color: #fff;
}
</style>
