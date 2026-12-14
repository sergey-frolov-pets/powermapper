<script setup lang="ts">
/**
 * Модалка конструктора полосы свойств карточек (BL-181).
 *
 * Полоса живёт на документе: состав секций одинаков для всех карточек. Секция —
 * либо список цветных кодов с расшифровкой в легенде, либо число с цветовой
 * шкалой (границы + стопы). Правки уходят в App пачками: один шаг истории на
 * спокойное редактирование, а не на каждую букву.
 */
import { computed, ref, watch } from "vue";
import { useAppLocale } from "@/composables/useAppLocale";
import { tt } from "@/constants/tooltipMessages";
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

const props = defineProps<{
  open: boolean;
  doc: PowerMapDoc;
  /** Внутри другой модалки: без своей подложки и шапки. */
  embedded?: boolean;
}>();
const emit = defineEmits<{
  (e: "update", strip: Strip): void;
  (e: "close"): void;
  (e: "touch"): void;
}>();

const clone = (strip: Strip): Strip => JSON.parse(JSON.stringify(strip)) as Strip;
const { locale } = useAppLocale();
function ttT(key: string): string {
  return tt(key, locale.value);
}
const model = ref<Strip>(clone(props.doc.strip));
let timer: ReturnType<typeof setTimeout> | undefined;

function syncFromDoc(): void {
  model.value = clone(props.doc.strip);
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      if (timer) {
        clearTimeout(timer);
        timer = undefined;
      }
      syncFromDoc();
      return;
    }
    if (!props.embedded) flush();
  },
);

watch(
  () => JSON.stringify(props.doc.strip),
  (json) => {
    // Отмена/импорт снаружи: если пачка ещё не ушла, не затираем правку.
    if (props.open && !timer) model.value = JSON.parse(json) as Strip;
  },
);

function flush(): void {
  const pending = Boolean(timer);
  if (timer) {
    clearTimeout(timer);
    timer = undefined;
  }
  if (props.embedded || pending) emit("update", clone(model.value));
}

function commit(next: Strip = model.value): void {
  model.value = next;
  if (props.embedded) {
    emit("touch");
    return;
  }
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = undefined;
    emit("update", clone(model.value));
  }, 250);
}

function close(): void {
  flush();
  emit("close");
}

function isDirty(): boolean {
  return JSON.stringify(model.value) !== JSON.stringify(props.doc.strip);
}

defineExpose({ flush, isDirty });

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
  if (patch.id !== undefined && patch.id !== section.id && section.field === section.id) {
    section.field = patch.id;
  }
  Object.assign(section, patch);
  commit();
}

function changeKind(section: StripSection, kind: StripSection["kind"]): void {
  if (section.kind === kind) return;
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
  <div
    v-if="open"
    :class="embedded ? 'embedded' : 'modal'"
    :role="embedded ? undefined : 'dialog'"
    :aria-modal="embedded ? undefined : true"
    aria-labelledby="strip-builder-title"
    @pointerdown.self="embedded ? undefined : close()"
  >
    <div :class="embedded ? 'embedded-box' : 'dialog'">
      <header v-if="!embedded" class="head">
        <h2 id="strip-builder-title">Полоса свойств карточек</h2>
        <button type="button" class="icon" :aria-label="ttT('strip.close')" @click="close">×</button>
      </header>

      <div class="body">
        <label class="builder-toggle">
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
          <button type="button" class="mini" :title="ttT('strip.preset')" @click="applyPreset">
            Применить
          </button>
        </div>
        <p class="builder-hint">{{ presetHint }}</p>

        <div class="presets">
          <button type="button" class="mini" @click="pickFile">Импорт из документа…</button>
          <input
            ref="fileInput"
            type="file"
            accept=".json,.powermap,.mmd,text/plain"
            hidden
            @change="onFile"
          />
        </div>
        <p v-if="importError" class="err">Импорт: {{ importError }}</p>

        <p v-if="duplicateIds.size" class="err">
          Повторяются id секций —
          <button type="button" class="link" @click="fixIds">исправить</button>
        </p>

        <article v-for="(section, index) in model.sections" :key="index" class="section">
          <header class="section-head">
            <strong>{{ section.label || section.id || "секция" }}</strong>
            <div class="kind-switch" role="group" aria-label="Вид секции">
              <span class="kind-thumb" :data-kind="section.kind" aria-hidden="true" />
              <button
                type="button"
                class="kind-side"
                :class="{ on: section.kind === 'codes' }"
                :aria-pressed="section.kind === 'codes'"
                @click="changeKind(section, 'codes')"
              >
                коды
              </button>
              <button
                type="button"
                class="kind-side"
                :class="{ on: section.kind === 'number' }"
                :aria-pressed="section.kind === 'number'"
                @click="changeKind(section, 'number')"
              >
                число
              </button>
            </div>
            <div class="spacer" />
            <button type="button" class="mini" :title="ttT('strip.up')" :disabled="index === 0" @click="moveSection(index, -1)">↑</button>
            <button
              type="button"
              class="mini"
              :title="ttT('strip.down')"
              :disabled="index === model.sections.length - 1"
              @click="moveSection(index, 1)"
            >
              ↓
            </button>
            <button type="button" class="mini danger" :title="ttT('strip.removeSection')" @click="removeSection(index)">×</button>
          </header>

          <div class="grid2">
            <label class="f">
              <span>Подпись</span>
              <input
                :value="section.label"
                @input="rename(section, { label: ($event.target as HTMLInputElement).value })"
              />
            </label>
            <label class="f">
              <span>id</span>
              <input
                :value="section.id"
                @input="rename(section, { id: ($event.target as HTMLInputElement).value })"
              />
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
                <button type="button" class="mini danger" :title="ttT('strip.removeCode')" @click="removeCode(section, ci)">×</button>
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
                <button type="button" class="mini danger" :title="ttT('strip.removeStop')" @click="removeStop(section, si)">×</button>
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
      </div>

      <footer v-if="!embedded" class="foot">
        <button type="button" class="primary" data-testid="strip-builder-done" @click="close">Готово</button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.modal {
  position: fixed;
  inset: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--ui-s4);
  background: rgba(13, 17, 23, 0.5);
}
.dialog {
  width: min(560px, 96vw);
  max-height: min(88vh, 860px);
  display: flex;
  flex-direction: column;
  background: var(--ui-surface);
  color: var(--ui-ink);
  font-family: var(--ui-font);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-r-lg);
  box-shadow: var(--ui-shadow-2);
  overflow: hidden;
}
.head {
  display: flex;
  align-items: center;
  gap: var(--ui-s2);
  padding: var(--ui-s3) var(--ui-s4);
  border-bottom: 1px solid var(--ui-border);
}
.head h2 {
  margin: 0;
  flex: 1;
  font-size: var(--ui-text-lg);
  font-weight: 600;
}
.icon {
  width: 32px;
  height: 32px;
  border: 0;
  border-radius: var(--ui-r-sm);
  background: transparent;
  color: var(--ui-ink-2);
  font-size: 22px;
  line-height: 1;
  cursor: pointer;
}
.icon:hover {
  background: var(--ui-surface-2);
  color: var(--ui-ink);
}
.body {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  padding: var(--ui-s3) var(--ui-s4);
}
.embedded-box {
  display: block;
}
.embedded .body {
  padding: 0;
  overflow: visible;
}
.foot {
  display: flex;
  justify-content: flex-end;
  gap: var(--ui-s2);
  padding: var(--ui-s3) var(--ui-s4);
  border-top: 1px solid var(--ui-border);
  background: var(--ui-surface);
}
.foot .primary {
  height: var(--ui-control);
  padding: 0 var(--ui-s4);
  border: 1px solid var(--ui-accent);
  border-radius: var(--ui-r-sm);
  background: var(--ui-accent);
  color: var(--ui-accent-ink);
  font: 500 var(--ui-text-sm) var(--ui-font);
  cursor: pointer;
}
.foot .primary:hover {
  background: var(--ui-accent-hover);
  border-color: var(--ui-accent-hover);
}
.builder-toggle {
  display: inline-flex;
  gap: 8px;
  align-items: center;
  width: fit-content;
  max-width: 100%;
  margin-bottom: var(--ui-s3);
  font-size: var(--ui-text-sm);
  color: var(--ui-ink);
  cursor: pointer;
}
.builder-toggle input {
  flex: none;
  accent-color: var(--ui-accent);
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
  height: var(--ui-control-sm);
  padding: 0 8px;
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--ui-r-sm);
  background: var(--ui-surface);
  color: var(--ui-ink);
  font: inherit;
}
.mini {
  height: var(--ui-control-sm);
  font-size: var(--ui-text-xs);
  padding: 0 8px;
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--ui-r-sm);
  background: var(--ui-surface);
  color: var(--ui-ink);
  cursor: pointer;
}
.mini:hover:not(:disabled) {
  background: var(--ui-surface-2);
}
.mini:disabled {
  opacity: 0.45;
  cursor: default;
}
.mini.danger {
  color: var(--ui-danger);
}
.builder-hint {
  font-size: var(--ui-text-xs);
  color: var(--ui-ink-2);
  margin: 0 0 var(--ui-s2);
  position: static;
  transform: none;
  white-space: normal;
  pointer-events: auto;
  background: none;
  border: 0;
  padding: 0;
}
.err {
  font-size: var(--ui-text-xs);
  color: var(--ui-danger);
  margin: 4px 0;
}
.section {
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-r-sm);
  background: var(--ui-surface-2);
  padding: var(--ui-s2);
  margin-bottom: var(--ui-s2);
}
.section-head {
  display: flex;
  gap: 6px;
  align-items: center;
  margin-bottom: 6px;
  font-size: var(--ui-text-xs);
}
.kind-switch {
  position: relative;
  display: inline-grid;
  flex: none;
  grid-template-columns: 1fr 1fr;
  align-items: center;
  padding: 2px;
  border: 1px solid var(--ui-border-strong);
  border-radius: 999px;
  background: var(--ui-surface);
}
.kind-thumb {
  position: absolute;
  top: 2px;
  bottom: 2px;
  left: 2px;
  width: calc(50% - 2px);
  border-radius: 999px;
  background: var(--ui-accent);
  transition: transform 0.16s ease;
}
.kind-thumb[data-kind="number"] {
  transform: translateX(100%);
}
.kind-side {
  position: relative;
  z-index: 1;
  height: 20px;
  padding: 0 9px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--ui-ink-2);
  font: 600 10px var(--ui-font);
  cursor: pointer;
}
.kind-side.on {
  color: var(--ui-accent-ink);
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
  color: var(--ui-ink-2);
  margin-bottom: 4px;
}
.f input,
.f select {
  min-width: 0;
  height: var(--ui-control-sm);
  padding: 0 7px;
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--ui-r-sm);
  background: var(--ui-surface);
  color: var(--ui-ink);
  font-size: var(--ui-text-sm);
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
  grid-template-columns: 44px 1fr 32px 26px;
}
.row-stop {
  grid-template-columns: 1fr 32px 26px;
}
.row-code .code {
  text-align: center;
}
.row-code input,
.row-stop input[type="number"] {
  height: var(--ui-control-sm);
  padding: 0 6px;
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--ui-r-sm);
  background: var(--ui-surface);
  color: var(--ui-ink);
  font-size: var(--ui-text-sm);
  min-width: 0;
}
input[type="color"] {
  width: 28px;
  height: 22px;
  padding: 0;
  border: 1px solid var(--ui-border);
  background: none;
}
.link {
  border: 0;
  background: none;
  color: var(--ui-accent);
  cursor: pointer;
  padding: 0;
  font-size: var(--ui-text-xs);
  text-decoration: underline;
}

@media (max-width: 600px) {
  .modal {
    align-items: stretch;
    justify-content: stretch;
    padding: 0;
  }
  .dialog {
    width: auto;
    max-height: none;
    height: 100dvh;
    border: none;
    border-radius: 0;
  }
  .head {
    padding-top: calc(var(--ui-s3) + env(safe-area-inset-top));
  }
  .foot {
    position: sticky;
    bottom: 0;
    padding-bottom: calc(var(--ui-s3) + env(safe-area-inset-bottom));
  }
  .foot .primary {
    flex: 1;
    height: 48px;
    font-size: var(--ui-text-md);
  }
  .grid2,
  .grid3 {
    grid-template-columns: 1fr;
  }
}
</style>
