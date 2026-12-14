<script setup lang="ts">
/**
 * Свойства карты: мета, вид и полоса. Экспорт и импорт — файл настроек,
 * без карточек и связей.
 */
import { onBeforeUnmount, ref, watch } from "vue";
import LinkStylesEditor from "@/components/LinkStylesEditor.vue";
import StripBuilder from "@/components/StripBuilder.vue";
import {
  addLinkStyle,
  removeLinkStyle,
  uniqueLinkStyleName,
  updateLinkStyle,
} from "@/core/edit/ops";
import type { LinkStyleDef, PowerMapDoc, Relation } from "@/core/model/doc";
import { parseMapProps, type MapProps } from "@/core/model/mapProps";
import type { Strip } from "@/core/model/strip";
import type { ThemeName } from "@/core/theme";

const STROKES = [
  { id: "solid", label: "сплошная" },
  { id: "dash", label: "штрих" },
  { id: "dot", label: "точки" },
  { id: "dashdot", label: "штрих-пунктир" },
] as const;

const THEMES: { id: ThemeName; label: string }[] = [
  { id: "light", label: "Светлая" },
  { id: "dark", label: "Тёмная" },
  { id: "mono", label: "Монохром" },
];

const props = defineProps<{
  open: boolean;
  doc: PowerMapDoc;
}>();

const emit = defineEmits<{
  apply: [props: MapProps, relations?: Relation[]];
  strip: [strip: Strip];
  export: [];
  close: [];
}>();

interface Draft {
  title: string;
  company: string;
  author: string;
  version: string;
  description: string;
  locale: string;
  theme: ThemeName;
  legendOn: boolean;
  comms: boolean;
  reportsStyle: (typeof STROKES)[number]["id"];
}

const draft = ref<Draft>(readDraft(props.doc));
const stylesDoc = ref(props.doc);
const importError = ref("");
const fileInput = ref<HTMLInputElement | null>(null);
const stripRef = ref<{ flush: () => void; isDirty: () => boolean } | null>(null);
const leaveAsk = ref(false);
const stripTick = ref(0);

function readDraft(doc: PowerMapDoc): Draft {
  return {
    title: doc.meta.title,
    company: doc.meta.company ?? "",
    author: doc.meta.author ?? "",
    version: doc.meta.version ?? "",
    description: doc.meta.description ?? "",
    locale: doc.meta.locale,
    theme: doc.meta.theme,
    legendOn: doc.legend.on,
    comms: doc.comms,
    reportsStyle: doc.reportsStyle,
  };
}

function toProps(value: Draft = draft.value, withTitle = true): MapProps {
  return {
    kind: "powermap-properties",
    version: 1,
    meta: {
      ...(withTitle ? { title: value.title } : {}),
      company: value.company,
      author: value.author,
      version: value.version,
      description: value.description,
      locale: value.locale,
      theme: value.theme,
    },
    legendOn: value.legendOn,
    comms: value.comms,
    reportsStyle: value.reportsStyle,
  };
}

function syncFromDoc(): void {
  draft.value = readDraft(props.doc);
  stylesDoc.value = props.doc;
  importError.value = "";
}

function stylesDirty(): boolean {
  return (
    JSON.stringify(stylesDoc.value.linkStyles) !== JSON.stringify(props.doc.linkStyles) ||
    JSON.stringify(stylesDoc.value.relations) !== JSON.stringify(props.doc.relations)
  );
}

function draftDirty(): boolean {
  return JSON.stringify(draft.value) !== JSON.stringify(readDraft(props.doc));
}

function dirty(): boolean {
  void stripTick.value;
  return draftDirty() || stylesDirty() || (stripRef.value?.isDirty() ?? false);
}

function onAddLink(): void {
  const name = uniqueLinkStyleName(stylesDoc.value, "link");
  const res = addLinkStyle(stylesDoc.value, { name, label: name });
  if (!res) return;
  stylesDoc.value = res.doc;
}

function onPatchLink(name: string, patch: Partial<LinkStyleDef>): void {
  const next = updateLinkStyle(stylesDoc.value, name, patch);
  if (!next || next === stylesDoc.value) return;
  stylesDoc.value = next;
}

function onRemoveLink(name: string): void {
  const next = removeLinkStyle(stylesDoc.value, name);
  if (next === stylesDoc.value) return;
  stylesDoc.value = next;
}

function save(): void {
  const title = draft.value.title.trim();
  const stylesChanged = stylesDirty();
  if (draftDirty() || stylesChanged) {
    const payload = toProps(draft.value, title !== "");
    if (stylesChanged) payload.linkStyles = stylesDoc.value.linkStyles;
    emit("apply", payload, stylesChanged ? stylesDoc.value.relations : undefined);
  }
  if (stripRef.value?.isDirty()) stripRef.value.flush();
  leaveAsk.value = false;
}

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    leaveAsk.value = false;
    syncFromDoc();
  },
);

watch(
  () => JSON.stringify(readDraft(props.doc)),
  () => {
    if (!props.open || dirty()) return;
    syncFromDoc();
  },
);

function close(): void {
  if (dirty()) {
    leaveAsk.value = true;
    return;
  }
  emit("close");
}

function discard(): void {
  leaveAsk.value = false;
  syncFromDoc();
  emit("close");
}

function saveAndClose(): void {
  save();
  emit("close");
}

function onKey(event: KeyboardEvent): void {
  if (!props.open || event.key !== "Escape") return;
  event.preventDefault();
  event.stopPropagation();
  if (leaveAsk.value) {
    leaveAsk.value = false;
    return;
  }
  close();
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

function onExport(): void {
  save();
  emit("export");
}

function pickFile(): void {
  fileInput.value?.click();
}

async function onFile(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  let json: unknown;
  try {
    json = JSON.parse(await file.text()) as unknown;
  } catch {
    importError.value = "это не JSON";
    return;
  }
  const parsed = parseMapProps(json);
  if (!parsed) {
    importError.value = "в файле нет свойств карты";
    return;
  }
  importError.value = "";
  emit("apply", parsed);
}

function onTitle(event: Event): void {
  const value = (event.target as HTMLInputElement).value;
  draft.value = { ...draft.value, title: value };
}

function field(key: keyof Draft, event: Event): void {
  const value = (event.target as HTMLInputElement).value;
  draft.value = { ...draft.value, [key]: value } as Draft;
}

function check(key: "legendOn" | "comms", event: Event): void {
  const value = (event.target as HTMLInputElement).checked;
  draft.value = { ...draft.value, [key]: value };
}
</script>

<template>
  <div v-if="open" class="modal" role="dialog" aria-modal="true" aria-labelledby="map-props-title" @pointerdown.self="close">
    <div class="dialog">
      <header class="head">
        <h2 id="map-props-title">Свойства карты</h2>
        <button type="button" class="save" data-testid="map-props-save" :disabled="!dirty()" @click="save">
          Сохранить
        </button>
        <button type="button" class="icon" aria-label="Закрыть" @click="close">×</button>
      </header>
      <div v-if="leaveAsk" class="leave" role="alertdialog" aria-label="Сохранить изменения">
        <p>Сохранить изменения?</p>
        <div class="leave-actions">
          <button type="button" class="save" data-testid="map-props-save-leave" @click="saveAndClose">Сохранить</button>
          <button type="button" data-testid="map-props-discard" @click="discard">Не сохранять</button>
          <button type="button" data-testid="map-props-stay" @click="leaveAsk = false">Отмена</button>
        </div>
      </div>
      <div class="body">
        <div class="row">
          <button type="button" class="mini" @click="onExport">Экспорт свойств карты…</button>
          <button type="button" class="mini" @click="pickFile">Импорт свойств карты…</button>
          <input ref="fileInput" type="file" accept=".json,application/json" hidden @change="onFile" />
        </div>
        <p v-if="importError" class="err">Импорт: {{ importError }}</p>
        <p class="note">В файле: название и вид, полоса свойств карточек, типы связей. Люди и сами связи не входят.</p>

        <div class="grid2">
          <label class="f">
            <span>Название</span>
            <input
              :value="draft.title"
              @input="onTitle"
            />
          </label>
          <label class="f">
            <span>Компания</span>
            <input :value="draft.company" @input="field('company', $event)" />
          </label>
          <label class="f">
            <span>Автор</span>
            <input :value="draft.author" @input="field('author', $event)" />
          </label>
          <label class="f">
            <span>Версия</span>
            <input :value="draft.version" @input="field('version', $event)" />
          </label>
        </div>
        <label class="f">
          <span>Описание</span>
          <textarea rows="2" :value="draft.description" @input="field('description', $event)" />
        </label>
        <div class="grid2">
          <label class="f">
            <span>Язык карты</span>
            <input :value="draft.locale" @input="field('locale', $event)" />
          </label>
          <label class="f">
            <span>Тема</span>
            <select :value="draft.theme" @change="field('theme', $event)">
              <option v-for="item in THEMES" :key="item.id" :value="item.id">{{ item.label }}</option>
            </select>
          </label>
          <label class="f">
            <span>Подчинение</span>
            <select :value="draft.reportsStyle" @change="field('reportsStyle', $event)">
              <option v-for="item in STROKES" :key="item.id" :value="item.id">{{ item.label }}</option>
            </select>
          </label>
        </div>
        <label class="check">
          <input type="checkbox" :checked="draft.legendOn" @change="check('legendOn', $event)" />
          <span>Показывать легенду</span>
        </label>
        <label class="check">
          <input type="checkbox" :checked="draft.comms" @change="check('comms', $event)" />
          <span>Показывать коммуникации</span>
        </label>

        <LinkStylesEditor
          plain
          :doc="stylesDoc"
          @add="onAddLink"
          @update="onPatchLink"
          @remove="onRemoveLink"
        />

        <h3>Полоса свойств</h3>
        <StripBuilder
          ref="stripRef"
          embedded
          :open="open"
          :doc="doc"
          @update="emit('strip', $event)"
          @touch="stripTick += 1"
        />
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal {
  position: fixed;
  inset: 0;
  z-index: 32;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--ui-s4);
  background: rgba(13, 17, 23, 0.5);
}
.dialog {
  width: min(640px, 96vw);
  max-height: min(90vh, 900px);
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
  font-size: var(--ui-text-md);
}
.save {
  flex: none;
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--ui-accent);
  border-radius: var(--ui-r-sm);
  background: var(--ui-accent);
  color: var(--ui-accent-ink);
  font: 500 12px var(--ui-font);
  cursor: pointer;
}
.save:disabled {
  opacity: 0.4;
  cursor: default;
}
.leave {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: var(--ui-s2);
  padding: var(--ui-s2) var(--ui-s4);
  background: var(--ui-warn-soft);
  border-bottom: 1px solid var(--ui-border);
}
.leave p {
  margin: 0;
  font-size: var(--ui-text-sm);
  font-weight: 650;
}
.leave-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.leave-actions button {
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--ui-r-sm);
  background: var(--ui-surface);
  color: var(--ui-ink);
  font: 500 12px var(--ui-font);
  cursor: pointer;
}
.icon {
  width: 32px;
  height: 32px;
  border: none;
  border-radius: var(--ui-r-sm);
  background: transparent;
  color: var(--ui-ink-2);
  font-size: 20px;
  cursor: pointer;
}
.body {
  overflow: auto;
  padding: var(--ui-s3) var(--ui-s4) var(--ui-s4);
}
.row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--ui-s2);
  margin-bottom: var(--ui-s2);
}
.note,
.err {
  margin: 0 0 var(--ui-s3);
  font-size: var(--ui-text-xs);
  color: var(--ui-ink-2);
}
.err {
  color: var(--ui-danger);
}
.grid2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
.f {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin-bottom: 8px;
  font-size: 11px;
  color: var(--ui-ink-2);
}
.f input,
.f select,
.f textarea {
  min-width: 0;
  padding: 6px 8px;
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--ui-r-sm);
  background: var(--ui-surface);
  color: var(--ui-ink);
  font: inherit;
  font-size: var(--ui-text-sm);
}
.check {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
  font-size: var(--ui-text-sm);
}
h3 {
  margin: var(--ui-s3) 0 var(--ui-s2);
  font-size: var(--ui-text-sm);
}
.mini {
  height: var(--ui-control-sm);
  padding: 0 10px;
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--ui-r-sm);
  background: var(--ui-surface);
  color: var(--ui-ink);
  font-size: var(--ui-text-sm);
  cursor: pointer;
}
.mini:hover {
  background: var(--ui-surface-2);
}
@media (max-width: 640px) {
  .grid2 {
    grid-template-columns: 1fr;
  }
}
</style>
