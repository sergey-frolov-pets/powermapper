<script setup lang="ts">
/**
 * Импорт Excel/CSV: выбор файла, листа, A1-диапазона и превью (BL-102).
 * Маппинг колонок и запись в документ — BL-103/104.
 */
import { computed, ref, watch } from "vue";
import {
  buildSheetPreview,
  listSheetInfo,
  loadWorkbook,
  type SheetPreview,
  type WorkbookData,
} from "@/core/import";

const props = defineProps<{ open: boolean }>();

const emit = defineEmits<{
  (e: "close"): void;
  /** Превью готово — заготовка под маппинг (BL-103). */
  (e: "preview", payload: { book: WorkbookData; preview: SheetPreview }): void;
}>();

const fileInput = ref<HTMLInputElement | null>(null);
const busy = ref(false);
const error = ref<string | null>(null);
const book = ref<WorkbookData | null>(null);
const sheetName = ref("");
const rangeText = ref("");

const sheets = computed(() => (book.value ? listSheetInfo(book.value) : []));

const previewState = computed(() => {
  if (!book.value || !sheetName.value) {
    return { preview: null as SheetPreview | null, rangeError: null as string | null };
  }
  try {
    return {
      preview: buildSheetPreview(book.value, sheetName.value, rangeText.value),
      rangeError: null,
    };
  } catch (err) {
    return {
      preview: null,
      rangeError: err instanceof Error ? err.message : "Неверный диапазон",
    };
  }
});

const preview = computed(() => previewState.value.preview);
const rangeError = computed(() => previewState.value.rangeError);
const header = computed(() => preview.value?.rows[0] ?? []);
const body = computed(() => preview.value?.rows.slice(1) ?? []);

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    error.value = null;
  },
);

function pickFile(): void {
  fileInput.value?.click();
}

async function onFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  busy.value = true;
  error.value = null;
  try {
    const next = await loadWorkbook(file, file.name);
    book.value = next;
    sheetName.value = next.sheets[0]?.name ?? "";
    rangeText.value = "";
  } catch (err) {
    book.value = null;
    sheetName.value = "";
    error.value = err instanceof Error ? err.message : "Не удалось прочитать файл";
  } finally {
    busy.value = false;
  }
}

function clearBook(): void {
  book.value = null;
  sheetName.value = "";
  rangeText.value = "";
  error.value = null;
}

function submitPreview(): void {
  if (!book.value || !preview.value) return;
  emit("preview", { book: book.value, preview: preview.value });
}
</script>

<template>
  <div v-if="open" class="overlay" data-testid="excel-import" @pointerdown.self="emit('close')">
    <div class="dialog" role="dialog" aria-labelledby="excel-import-title">
      <h2 id="excel-import-title">Импорт Excel / CSV</h2>
      <p class="hint">Выберите книгу, лист и диапазон — ниже превью ячеек. Маппинг колонок на следующем шаге.</p>

      <input
        ref="fileInput"
        type="file"
        class="visually-hidden"
        accept=".xlsx,.xls,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
        @change="onFile"
      />

      <div class="toolbar">
        <button type="button" class="primary" :disabled="busy" @click="pickFile">
          {{ book ? "Другой файл…" : "Выбрать файл…" }}
        </button>
        <button v-if="book" type="button" :disabled="busy" @click="clearBook">Сбросить</button>
        <span v-if="busy" class="status">Читаю…</span>
        <span v-else-if="book" class="status" :title="book.fileName">
          {{ book.fileName }} · {{ book.kind.toUpperCase() }}
        </span>
      </div>

      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <template v-if="book">
        <div class="fields">
          <label class="field">
            <span class="label">Лист</span>
            <select v-model="sheetName" data-testid="excel-sheet">
              <option v-for="s in sheets" :key="s.name" :value="s.name">
                {{ s.name }} ({{ s.rowCount }}×{{ s.colCount }})
              </option>
            </select>
          </label>
          <label class="field field-grow">
            <span class="label">Диапазон A1</span>
            <input
              v-model="rangeText"
              type="text"
              placeholder="весь лист · напр. A1:H40"
              spellcheck="false"
              data-testid="excel-range"
            />
          </label>
        </div>
        <p v-if="rangeError" class="error" role="alert">{{ rangeError }}</p>

        <div v-if="preview" class="preview-meta">
          {{ preview.totalRows }} стр. · {{ preview.totalCols }} кол.
          <template v-if="preview.truncated"> · показаны первые {{ preview.rows.length }}</template>
        </div>

        <div v-if="preview && preview.rows.length" class="table-wrap">
          <table class="preview">
            <thead>
              <tr>
                <th v-for="(cell, i) in header" :key="i">{{ cell || `Col ${i + 1}` }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, r) in body" :key="r">
                <td v-for="(cell, c) in row" :key="c">{{ cell }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p v-else-if="preview && !preview.rows.length" class="hint">Диапазон пуст.</p>
      </template>

      <div class="actions">
        <button
          type="button"
          class="primary"
          data-testid="excel-preview-ok"
          :disabled="!preview || !preview.rows.length"
          @click="submitPreview"
        >
          Дальше (маппинг)
        </button>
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
  width: min(920px, 100%);
  max-height: min(90vh, 840px);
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
.toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.status {
  font-size: 0.85rem;
  opacity: 0.8;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 40ch;
}
.fields {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 160px;
}
.field-grow {
  flex: 1;
  min-width: 200px;
}
.label {
  font-size: 0.78rem;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  opacity: 0.7;
}
select,
input[type="text"] {
  font: inherit;
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid var(--pm-border, #d0d5dd);
  background: var(--pm-bg, #fff);
  color: inherit;
}
.error {
  margin: 0;
  color: var(--pm-danger, #b42318);
  font-size: 0.9rem;
}
.preview-meta {
  font-size: 0.82rem;
  opacity: 0.7;
}
.table-wrap {
  overflow: auto;
  max-height: 42vh;
  border: 1px solid var(--pm-border, #d0d5dd);
  border-radius: 8px;
}
.preview {
  border-collapse: collapse;
  width: max-content;
  min-width: 100%;
  font-size: 0.82rem;
}
.preview th,
.preview td {
  padding: 6px 10px;
  border-bottom: 1px solid var(--pm-border, #e4e7ec);
  border-right: 1px solid var(--pm-border, #e4e7ec);
  text-align: left;
  white-space: nowrap;
  max-width: 18ch;
  overflow: hidden;
  text-overflow: ellipsis;
}
.preview th {
  position: sticky;
  top: 0;
  background: var(--pm-panel, #f8fafc);
  font-weight: 600;
  z-index: 1;
}
.preview tr:nth-child(even) td {
  background: color-mix(in srgb, var(--pm-fg, #111) 3%, transparent);
}
.actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: flex-end;
  margin-top: 4px;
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
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  border: 0;
}
</style>
