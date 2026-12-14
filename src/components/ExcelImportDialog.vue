<script setup lang="ts">
/**
 * Импорт Excel/CSV: файл → лист/диапазон → маппинг колонок → отчёт (BL-102/103).
 */
import { computed, ref, watch } from "vue";
import {
  FIELD_OPTIONS,
  propertyFieldOptions,
  IMPORT_STRATEGIES,
  applyImportStrategy,
  buildDocFromMapping,
  buildSheetPreview,
  listSheetInfo,
  loadWorkbook,
  mapSheetRows,
  previewImport,
  suggestMapping,
  type ImportDiff,
  type ImportIssue,
  type ImportStrategy,
  type MappingTarget,
  type SheetPreview,
  type WorkbookData,
} from "@/core/import";
import type { PowerMapDoc } from "@/core/model/doc";

type Step = "sheet" | "map" | "report";

const props = defineProps<{
  open: boolean;
  /** Текущая карта — для update/merge; null → только replace. */
  currentDoc: PowerMapDoc | null;
}>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "apply", payload: { doc: PowerMapDoc; issues: ImportIssue[]; diff: ImportDiff }): void;
}>();

const fileInput = ref<HTMLInputElement | null>(null);
const busy = ref(false);
const error = ref<string | null>(null);
const book = ref<WorkbookData | null>(null);
const sheetName = ref("");
const rangeText = ref("");
const step = ref<Step>("sheet");
const mapping = ref<MappingTarget[]>([]);
const issues = ref<ImportIssue[]>([]);
const importedCount = ref(0);
const strategy = ref<ImportStrategy>("replace");
const pendingDoc = ref<PowerMapDoc | null>(null);

const strategyOptions = computed(() =>
  IMPORT_STRATEGIES.filter((s) => props.currentDoc || s.id === "replace"),
);

const stripSections = computed(() => props.currentDoc?.strip?.sections ?? []);

const fieldOptions = computed(() => [...FIELD_OPTIONS, ...propertyFieldOptions(stripSections.value)]);

const diff = computed<ImportDiff | null>(() => {
  if (!pendingDoc.value) return null;
  return previewImport(props.currentDoc, pendingDoc.value, strategy.value);
});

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

const errorCount = computed(() => issues.value.filter((i) => i.level === "error").length);
const warnCount = computed(() => issues.value.filter((i) => i.level === "warning").length);
const canApply = computed(() => importedCount.value > 0);

const mapPairs = computed(() =>
  header.value.map((h, i) => ({
    index: i,
    header: h || `Col ${i + 1}`,
    sample: body.value[0]?.[i] ?? "",
    target: mapping.value[i] ?? "ignore",
  })),
);

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    error.value = null;
  },
);

watch(header, (cols) => {
  if (step.value !== "sheet") return;
  if (!cols.length) {
    mapping.value = [];
    return;
  }
  // Не затираем ручной маппинг, если длина совпала.
  if (mapping.value.length === cols.length) return;
  mapping.value = suggestMapping(cols, stripSections.value);
});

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
    mapping.value = [];
    step.value = "sheet";
    issues.value = [];
    importedCount.value = 0;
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
  mapping.value = [];
  step.value = "sheet";
  issues.value = [];
  importedCount.value = 0;
}

function setMapping(index: number, value: string): void {
  const next = mapping.value.slice();
  next[index] = value as MappingTarget;
  mapping.value = next;
}

function goMap(): void {
  if (!preview.value?.rows.length) return;
  if (mapping.value.length !== header.value.length) {
    mapping.value = suggestMapping(header.value, stripSections.value);
  }
  step.value = "map";
}

function runMapping(): void {
  if (!preview.value) return;
  const mapped = mapSheetRows(preview.value.rows, mapping.value);
  const { doc, issues: built } = buildDocFromMapping(mapped, {
    title: book.value?.fileName.replace(/\.[^.]+$/, "") || "Импорт из Excel",
  });
  pendingDoc.value = doc;
  issues.value = built;
  importedCount.value = doc.people.length;
  strategy.value = props.currentDoc ? "update-id" : "replace";
  step.value = "report";
}

function backToSheet(): void {
  step.value = "sheet";
}

function backToMap(): void {
  step.value = "map";
}

function apply(): void {
  if (!pendingDoc.value || !canApply.value) return;
  const { doc, diff: applied } = applyImportStrategy(
    props.currentDoc,
    pendingDoc.value,
    strategy.value,
  );
  emit("apply", { doc, issues: issues.value, diff: applied });
}
</script>

<template>
  <div v-if="open" class="overlay" data-testid="excel-import" @pointerdown.self="emit('close')">
    <div class="dialog" role="dialog" aria-labelledby="excel-import-title">
      <h2 id="excel-import-title">Импорт Excel / CSV</h2>
      <p class="steps" aria-label="Шаги">
        <span :class="{ on: step === 'sheet' }">1. Лист</span>
        <span :class="{ on: step === 'map' }">2. Маппинг</span>
        <span :class="{ on: step === 'report' }">3. Отчёт</span>
      </p>

      <input
        ref="fileInput"
        type="file"
        class="visually-hidden"
        accept=".xlsx,.xls,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
        @change="onFile"
      />

      <template v-if="step === 'sheet'">
        <p class="hint">Выберите книгу, лист и диапазон. Первая строка диапазона — заголовки.</p>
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
        </template>

        <div class="actions">
          <button
            type="button"
            class="primary"
            data-testid="excel-to-map"
            :disabled="!preview || !preview.rows.length"
            @click="goMap"
          >
            Дальше: маппинг
          </button>
          <button type="button" @click="emit('close')">Закрыть</button>
        </div>
      </template>

      <template v-else-if="step === 'map'">
        <p class="hint">Сопоставьте колонки с полями карточки. Лишние уйдут в произвольные fields.</p>
        <div class="map-list">
          <div v-for="pair in mapPairs" :key="pair.index" class="map-row">
            <div class="map-col">
              <span class="map-h">{{ pair.header }}</span>
              <span class="map-s">{{ pair.sample || "—" }}</span>
            </div>
            <select
              :value="pair.target"
              :data-testid="`excel-map-${pair.index}`"
              @change="setMapping(pair.index, ($event.target as HTMLSelectElement).value)"
            >
              <option v-for="opt in fieldOptions" :key="opt.id" :value="opt.id">{{ opt.label }}</option>
              <option
                v-if="String(pair.target).startsWith('extra:')"
                :value="pair.target"
              >
                extra: {{ String(pair.target).slice(6) }}
              </option>
            </select>
          </div>
        </div>
        <div class="actions">
          <button type="button" class="primary" data-testid="excel-to-report" @click="runMapping">
            Проверить и собрать
          </button>
          <button type="button" @click="backToSheet">Назад</button>
          <button type="button" @click="emit('close')">Закрыть</button>
        </div>
      </template>

      <template v-else>
        <p class="hint">
          Из таблицы: <strong>{{ importedCount }}</strong> чел.
          <template v-if="errorCount"> · ошибок {{ errorCount }}</template>
          <template v-if="warnCount"> · предупреждений {{ warnCount }}</template>
        </p>

        <fieldset class="strategy" data-testid="excel-strategy">
          <legend class="label">Стратегия</legend>
          <label v-for="opt in strategyOptions" :key="opt.id" class="strategy-opt">
            <input v-model="strategy" type="radio" name="excel-strategy" :value="opt.id" />
            <span>
              <strong>{{ opt.label }}</strong>
              <small>{{ opt.hint }}</small>
            </span>
          </label>
        </fieldset>

        <div v-if="diff" class="diff" data-testid="excel-diff">
          <p class="diff-sum">
            +{{ diff.summary.added }} /
            ~{{ diff.summary.updated }} /
            −{{ diff.summary.removed }} /
            ={{ diff.summary.kept }}
            <span class="diff-rel">
              · связей +{{ diff.relationsAdded }}
              <template v-if="diff.relationsRemoved"> / −{{ diff.relationsRemoved }}</template>
              · команд +{{ diff.teamsAdded }}
            </span>
          </p>
          <ul class="diff-list">
            <li
              v-for="row in diff.people.filter((p) => p.kind !== 'keep')"
              :key="`${row.kind}-${row.id}`"
              :data-kind="row.kind"
            >
              <span class="diff-kind">{{ row.kind }}</span>
              <span class="diff-name">{{ row.name }}</span>
              <span class="diff-id">{{ row.id }}</span>
              <span v-if="row.changes?.length" class="diff-chg">{{ row.changes.join(", ") }}</span>
            </li>
          </ul>
        </div>

        <ul v-if="issues.length" class="issues" data-testid="excel-issues">
          <li v-for="(issue, i) in issues" :key="i" :data-level="issue.level">
            <span class="issue-row">стр. {{ issue.row }}</span>
            <span v-if="issue.field" class="issue-field">{{ issue.field }}</span>
            {{ issue.message }}
          </li>
        </ul>
        <p v-else class="hint">Замечаний по ячейкам нет.</p>
        <div class="actions">
          <button
            type="button"
            class="primary"
            data-testid="excel-apply"
            :disabled="!canApply"
            @click="apply"
          >
            Импортировать на карту
          </button>
          <button type="button" @click="backToMap">Назад</button>
          <button type="button" @click="emit('close')">Закрыть</button>
        </div>
      </template>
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
.steps {
  display: flex;
  gap: 10px;
  margin: 0;
  font-size: 0.82rem;
  opacity: 0.65;
}
.steps .on {
  opacity: 1;
  font-weight: 650;
  color: var(--pm-accent, #2563eb);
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
  max-height: 36vh;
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
.map-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 48vh;
  overflow: auto;
}
.map-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(160px, 220px);
  gap: 10px;
  align-items: center;
}
.map-col {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.map-h {
  font-weight: 600;
  font-size: 0.9rem;
}
.map-s {
  font-size: 0.8rem;
  opacity: 0.65;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.strategy {
  margin: 0;
  padding: 10px 12px;
  border: 1px solid var(--pm-border, #d0d5dd);
  border-radius: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.strategy-opt {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 8px;
  align-items: start;
  cursor: pointer;
  font-size: 0.9rem;
}
.strategy-opt small {
  display: block;
  opacity: 0.65;
  font-size: 0.8rem;
}
.diff {
  border: 1px solid var(--pm-border, #d0d5dd);
  border-radius: 8px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.diff-sum {
  margin: 0;
  font-size: 0.9rem;
  font-weight: 600;
}
.diff-rel {
  font-weight: 400;
  opacity: 0.7;
}
.diff-list {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 22vh;
  overflow: auto;
}
.diff-list li {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr) auto;
  gap: 6px 10px;
  padding: 4px 0;
  font-size: 0.84rem;
  border-bottom: 1px solid color-mix(in srgb, var(--pm-border, #e4e7ec) 80%, transparent);
}
.diff-list li:last-child {
  border-bottom: 0;
}
.diff-kind {
  font-weight: 650;
  text-transform: uppercase;
  font-size: 0.72rem;
  letter-spacing: 0.04em;
}
.diff-list li[data-kind="add"] .diff-kind {
  color: #1a7f37;
}
.diff-list li[data-kind="update"] .diff-kind {
  color: #9a6700;
}
.diff-list li[data-kind="remove"] .diff-kind {
  color: #cf222e;
}
.diff-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.diff-id {
  opacity: 0.55;
  font-size: 0.78rem;
}
.diff-chg {
  grid-column: 2 / -1;
  opacity: 0.65;
  font-size: 0.78rem;
}
.issues {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 24vh;
  overflow: auto;
  border: 1px solid var(--pm-border, #d0d5dd);
  border-radius: 8px;
}
.issues li {
  padding: 8px 12px;
  border-bottom: 1px solid var(--pm-border, #e4e7ec);
  font-size: 0.88rem;
}
.issues li:last-child {
  border-bottom: 0;
}
.issues li[data-level="error"] {
  background: color-mix(in srgb, #b42318 8%, transparent);
}
.issues li[data-level="warning"] {
  background: color-mix(in srgb, #b54708 8%, transparent);
}
.issue-row {
  font-weight: 600;
  margin-right: 6px;
}
.issue-field {
  display: inline-block;
  margin-right: 6px;
  padding: 1px 6px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--pm-fg, #111) 8%, transparent);
  font-size: 0.78rem;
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
