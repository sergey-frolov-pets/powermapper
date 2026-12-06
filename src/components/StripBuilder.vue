<script setup lang="ts">
/**
 * Конструктор полосы свойств (BL-167).
 *
 * Полоса живёт на документе: состав секций одинаков для всех карточек. Секция —
 * либо список цветных кодов с расшифровкой в легенде, либо число с цветовой
 * шкалой (границы + стопы). Правки уходят в App пачками: один шаг истории на
 * спокойное редактирование, а не на каждую букву.
 */
import { computed, ref, watch } from "vue";
import type { PowerMapDoc } from "@/core/model/doc";
import { parseMermaid } from "@/core/parse/adapter";
import {
  DEFAULT_STOPS,
  STRIP_PRESETS,
  blankSection,
  nextSectionId,
  stripFromUnknown,
  stripSchema,
  type Strip,
  type StripSection,
} from "@/core/model/strip";

const props = defineProps<{ doc: PowerMapDoc }>();
const emit = defineEmits<{ (e: "update", strip: Strip): void }>();

const clone = (strip: Strip): Strip => JSON.parse(JSON.stringify(strip)) as Strip;
const model = ref<Strip>(clone(props.doc.strip));
let timer: ReturnType<typeof setTimeout> | undefined;

watch(
  () => JSON.stringify(props.doc.strip),
  (json) => {
    // Отмена/импорт снаружи: если пачка ещё не ушла, не затираем правку.
    if (!timer) model.value = JSON.parse(json) as Strip;
  },
);

function commit(next: Strip = model.value): void {
  model.value = next;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = undefined;
    emit("update", clone(model.value));
  }, 250);
}

const presetId = ref<string>(STRIP_PRESETS[0]!.id);
const presetHint = computed(
  () => STRIP_PRESETS.find((p) => p.id === presetId.value)?.hint ?? "",
);

function applyPreset(): void {
  const preset = STRIP_PRESETS.find((p) => p.id === presetId.value);
  if (preset) commit(preset.build());
}

const fileInput = ref<HTMLInputElement | null>(null);
const importError = ref<string | null>(null);

function pickFile(): void {
  fileInput.value?.click();
}

/** Импорт: .json — документ или сама полоса, .powermap/.mmd — текст карты. */
async function onFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  importError.value = null;
  try {
    const text = await file.text();
    let source: unknown = null;
    if (/\.json$/i.test(file.name)) {
      source = JSON.parse(text);
    } else {
      source = parseMermaid(text).doc ?? null;
    }
    const strip = stripFromUnknown(source);
    if (!strip) throw new Error("в файле нет описания полосы");
    commit(strip);
  } catch (error) {
    importError.value = error instanceof Error ? error.message : String(error);
  }
}

function rename(section: StripSection, patch: Partial<StripSection>): void {
  Object.assign(section, patch);
  commit();
}

function changeKind(section: StripSection, kind: StripSection["kind"]): void {
  section.kind = kind;
  if (kind === "number" && section.stops.length === 0) {
    section.stops = DEFAULT_STOPS.map((s) => ({ ...s }));
  }
  if (kind === "codes" && section.codes.length === 0) {
    section.codes = [{ code: "A", label: "", color: "#5b8def" }];
  }
  commit();
}

function addSection(kind: StripSection["kind"]): void {
  const section = blankSection(model.value.sections);
  section.kind = kind;
  if (kind === "number") {
    section.label = "Число";
    section.field = "score";
    section.codes = [];
    section.stops = DEFAULT_STOPS.map((s) => ({ ...s }));
  }
  model.value.sections.push(section);
  commit();
}

function removeSection(index: number): void {
  model.value.sections.splice(index, 1);
  commit();
}

function moveSection(index: number, delta: number): void {
  const target = index + delta;
  if (target < 0 || target >= model.value.sections.length) return;
  const [item] = model.value.sections.splice(index, 1);
  if (item) model.value.sections.splice(target, 0, item);
  commit();
}

function addCode(section: StripSection): void {
  section.codes.push({ code: "", label: "", color: "#5b8def" });
  commit();
}

function removeCode(section: StripSection, index: number): void {
  section.codes.splice(index, 1);
  commit();
}

function addStop(section: StripSection): void {
  const last = section.stops.length ? Math.max(...section.stops.map((s) => s.at)) : 0;
  section.stops.push({ at: Math.min(section.max, last + 10), color: "#8fd18a" });
  commit();
}

function removeStop(section: StripSection, index: number): void {
  section.stops.splice(index, 1);
  commit();
}

/** Секции с тем же id — не даём сохранить дубль: чипы поедут. */
const duplicateIds = computed(() => {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const section of model.value.sections) {
    if (seen.has(section.id)) dup.add(section.id);
    seen.add(section.id);
  }
  return dup;
});

function fixIds(): void {
  const seen = new Set<string>();
  for (const section of model.value.sections) {
    if (seen.has(section.id)) section.id = nextSectionId([...model.value.sections], section.id);
    seen.add(section.id);
  }
  commit();
}

const valid = computed(() => stripSchema.safeParse(model.value).success);
</script>

<template>
  <details class="strip-builder">
    <summary>Полоса свойств</summary>

    <label class="toggle">
      <input
        type="checkbox"
        :checked="model.counterpart"
        @change="commit({ ...model, counterpart: ($event.target as HTMLInputElement).checked })"
      />
      <span>Показывать полосу визави</span>
    </label>

    <div class="presets">
      <select v-model="presetId" aria-label="Шаблон полосы">
        <option v-for="p in STRIP_PRESETS" :key="p.id" :value="p.id">{{ p.label }}</option>
      </select>
      <button type="button" class="mini" title="Заменить состав полосы" @click="applyPreset">
        Применить
      </button>
    </div>
    <p class="hint">{{ presetHint }}</p>

    <div class="presets">
      <button type="button" class="mini" @click="pickFile">Импорт из документа…</button>
      <input ref="fileInput" type="file" accept=".json,.powermap,.mmd,text/plain" hidden @change="onFile" />
    </div>
    <p v-if="importError" class="err">Импорт: {{ importError }}</p>

    <p v-if="duplicateIds.size" class="err">
      Повторяются id секций — <button type="button" class="link" @click="fixIds">исправить</button>
    </p>

    <article v-for="(section, index) in model.sections" :key="index" class="section">
      <header class="section-head">
        <strong>{{ section.label || section.field || "секция" }}</strong>
        <span class="badge">{{ section.kind === "codes" ? "коды" : "число" }}</span>
        <div class="spacer" />
        <button type="button" class="mini" title="Выше" :disabled="index === 0" @click="moveSection(index, -1)">↑</button>
        <button
          type="button"
          class="mini"
          title="Ниже"
          :disabled="index === model.sections.length - 1"
          @click="moveSection(index, 1)"
        >
          ↓
        </button>
        <button type="button" class="mini danger" title="Удалить секцию" @click="removeSection(index)">×</button>
      </header>

      <div class="grid2">
        <label class="f">
          <span>Подпись</span>
          <input :value="section.label" @input="rename(section, { label: ($event.target as HTMLInputElement).value })" />
        </label>
        <label class="f">
          <span>Поле карточки</span>
          <input
            :value="section.field"
            list="strip-fields"
            @input="rename(section, { field: ($event.target as HTMLInputElement).value })"
          />
        </label>
      </div>

      <div class="grid2">
        <label class="f">
          <span>Вид</span>
          <select :value="section.kind" @change="changeKind(section, ($event.target as HTMLSelectElement).value as StripSection['kind'])">
            <option value="codes">коды</option>
            <option value="number">число</option>
          </select>
        </label>
        <label class="f">
          <span>id</span>
          <input :value="section.id" @input="rename(section, { id: ($event.target as HTMLInputElement).value })" />
        </label>
      </div>

      <template v-if="section.kind === 'codes'">
        <div class="rows">
          <div v-for="(code, ci) in section.codes" :key="ci" class="row-code">
            <input
              class="code"
              :value="code.code"
              placeholder="код"
              @input="rename(section, { codes: section.codes.map((c, i) => (i === ci ? { ...c, code: ($event.target as HTMLInputElement).value } : c)) })"
            />
            <input
              :value="code.label"
              placeholder="расшифровка"
              @input="rename(section, { codes: section.codes.map((c, i) => (i === ci ? { ...c, label: ($event.target as HTMLInputElement).value } : c)) })"
            />
            <input
              type="color"
              :value="code.color"
              @input="rename(section, { codes: section.codes.map((c, i) => (i === ci ? { ...c, color: ($event.target as HTMLInputElement).value } : c)) })"
            />
            <button type="button" class="mini danger" title="Удалить код" @click="removeCode(section, ci)">×</button>
          </div>
        </div>
        <button type="button" class="mini" @click="addCode(section)">+ код</button>
      </template>

      <template v-else>
        <div class="grid3">
          <label class="f">
            <span>min</span>
            <input
              type="number"
              :value="section.min"
              @input="rename(section, { min: Number(($event.target as HTMLInputElement).value) })"
            />
          </label>
          <label class="f">
            <span>max</span>
            <input
              type="number"
              :value="section.max"
              @input="rename(section, { max: Number(($event.target as HTMLInputElement).value) })"
            />
          </label>
          <label class="f">
            <span>знаков</span>
            <input
              type="number"
              min="0"
              max="3"
              :value="section.digits ?? ''"
              placeholder="авто"
              @input="
                rename(section, {
                  digits: ($event.target as HTMLInputElement).value === ''
                    ? undefined
                    : Number(($event.target as HTMLInputElement).value),
                })
              "
            />
          </label>
        </div>

        <div class="rows">
          <div v-for="(stop, si) in section.stops" :key="si" class="row-stop">
            <input
              type="number"
              :value="stop.at"
              @input="rename(section, { stops: section.stops.map((s, i) => (i === si ? { ...s, at: Number(($event.target as HTMLInputElement).value) } : s)) })"
            />
            <input
              type="color"
              :value="stop.color"
              @input="rename(section, { stops: section.stops.map((s, i) => (i === si ? { ...s, color: ($event.target as HTMLInputElement).value } : s)) })"
            />
            <button type="button" class="mini danger" title="Удалить стоп" @click="removeStop(section, si)">×</button>
          </div>
        </div>
        <button type="button" class="mini" @click="addStop(section)">+ стоп</button>
      </template>
    </article>

    <div class="presets">
      <button type="button" class="mini" @click="addSection('codes')">+ секция кодов</button>
      <button type="button" class="mini" @click="addSection('number')">+ числовая</button>
    </div>
    <p v-if="!valid" class="err">Полоса не сохранится: проверь поля секций.</p>

    <datalist id="strip-fields">
      <option value="role">роль</option>
      <option value="influence">влияние</option>
      <option value="action">действие</option>
      <option value="attitude">отношение</option>
      <option value="team">команда</option>
      <option value="gender">пол</option>
    </datalist>
  </details>
</template>

<style scoped>
.strip-builder {
  border-top: 1px solid var(--pm-card-stroke, #d0d7de);
  margin-top: 10px;
  padding-top: 8px;
}
summary {
  cursor: pointer;
  font-weight: 600;
  font-size: 12px;
  color: var(--pm-ink-muted, #57606a);
  margin-bottom: 8px;
}
.toggle {
  display: flex;
  gap: 8px;
  align-items: center;
  font-size: 12px;
  margin-bottom: 8px;
}
.presets {
  display: flex;
  gap: 6px;
  align-items: center;
  margin-bottom: 4px;
}
.presets select {
  flex: 1;
  min-width: 0;
}
.mini {
  font-size: 11px;
  padding: 2px 6px;
}
.mini.danger {
  color: #cf222e;
}
.hint {
  font-size: 11px;
  color: var(--pm-ink-muted, #57606a);
  margin: 0 0 6px;
}
.err {
  font-size: 11px;
  color: #cf222e;
  margin: 4px 0;
}
.section {
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  border-radius: 6px;
  padding: 6px;
  margin-bottom: 6px;
}
.section-head {
  display: flex;
  gap: 6px;
  align-items: center;
  margin-bottom: 6px;
  font-size: 11px;
}
.badge {
  font-size: 10px;
  color: var(--pm-ink-muted, #57606a);
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  border-radius: 8px;
  padding: 0 5px;
}
.spacer {
  flex: 1;
}
.grid2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px;
}
.grid3 {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.f {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 10px;
  color: var(--pm-ink-muted, #57606a);
  margin-bottom: 4px;
}
.f input,
.f select {
  min-width: 0;
  font-size: 12px;
}
.rows {
  display: flex;
  flex-direction: column;
  gap: 3px;
  margin-bottom: 4px;
}
.row-code,
.row-stop {
  display: grid;
  gap: 4px;
  align-items: center;
}
.row-code {
  grid-template-columns: 44px 1fr 32px 22px;
}
.row-stop {
  grid-template-columns: 1fr 32px 22px;
}
.row-code .code {
  text-align: center;
}
input[type="color"] {
  width: 28px;
  height: 22px;
  padding: 0;
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  background: none;
}
.link {
  border: 0;
  background: none;
  color: #0969da;
  cursor: pointer;
  padding: 0;
  font-size: 11px;
  text-decoration: underline;
}
</style>
