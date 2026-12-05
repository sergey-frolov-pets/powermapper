<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import PowerCanvas from "@/components/PowerCanvas.vue";
import { parseMermaid } from "@/core/parse/adapter";
import { exportMermaid } from "@/core/parse/mermaid-export";
import { computeLayout, withPinned } from "@/core/layout/layout";
import { listDocs, loadDoc, saveDoc } from "@/data/idb/store";
import type { PowerMapDoc } from "@/core/model/doc";
import { SAMPLE_TEAMS } from "@/samples";
import {
  describeSelection,
  emptySelection,
  isSelectionEmpty,
  mergeSelection,
  setSingle,
  toggleTarget,
  type Selection,
  type Target,
} from "@/core/selection";

const doc = shallowRef<PowerMapDoc | null>(null);
const selection = ref<Selection>(emptySelection());
const errors = ref<string[]>([]);
const importOpen = ref(false);
const importText = ref(SAMPLE_TEAMS);
const docs = ref<{ id: string; title: string; updatedAt: number }[]>([]);
const saveState = ref<"idle" | "saving" | "saved">("idle");

const layout = computed(() => (doc.value ? computeLayout(doc.value) : null));

function loadSource(text: string): void {
  const res = parseMermaid(text);
  if (!res.ok || !res.doc) {
    errors.value = res.errors.map((e) => `строка ${e.line}: ${e.message}`);
    return;
  }
  errors.value = [];
  doc.value = res.doc;
  selection.value = emptySelection();
  importOpen.value = false;
}

function startSample(): void {
  loadSource(SAMPLE_TEAMS);
}

function onMove(id: string, x: number, y: number): void {
  if (!doc.value) return;
  doc.value = withPinned(doc.value, id, x, y);
}

function onPick(target: Target | null, additive: boolean): void {
  selection.value = additive && target ? toggleTarget(selection.value, target) : setSingle(target);
}

function onMarquee(found: Selection, additive: boolean): void {
  selection.value = additive ? mergeSelection(selection.value, found) : found;
}

function clearSelection(): void {
  selection.value = emptySelection();
}

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === "Escape") clearSelection();
}

onMounted(() => window.addEventListener("keydown", onKeyDown));

let saveTimer: ReturnType<typeof setTimeout> | null = null;

watch(
  doc,
  (next) => {
    if (!next) return;
    saveState.value = "saving";
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      await saveDoc(next);
      saveState.value = "saved";
      void refreshDocs();
    }, 600);
  },
  { flush: "post" },
);

onBeforeUnmount(() => {
  if (saveTimer) clearTimeout(saveTimer);
  window.removeEventListener("keydown", onKeyDown);
});

async function refreshDocs(): Promise<void> {
  try {
    docs.value = await listDocs();
  } catch {
    docs.value = [];
  }
}

async function openDoc(id: string): Promise<void> {
  const record = await loadDoc(id);
  if (record) {
    doc.value = record.doc;
    errors.value = [];
  }
}

const sourceText = computed(() => (doc.value ? exportMermaid(doc.value) : ""));

void refreshDocs();
</script>

<template>
  <main class="app">
    <aside class="sidebar">
      <h1>PowerMap Studio</h1>
      <div class="actions">
        <button type="button" class="primary" @click="startSample">Пример</button>
        <button type="button" @click="importOpen = !importOpen">Импорт</button>
      </div>
      <section v-if="docs.length" class="docs">
        <h2>Сохранённые</h2>
        <button v-for="d in docs" :key="d.id" type="button" class="doc" @click="openDoc(d.id)">
          {{ d.title }}
        </button>
      </section>
      <section v-if="doc" class="meta">
        <h2>{{ doc.meta.title }}</h2>
        <p>{{ doc.people.length }} человек · {{ doc.relations.length }} связей</p>
        <p class="state">{{ saveState === "saved" ? "сохранено" : saveState === "saving" ? "сохраняю…" : "" }}</p>
      </section>
    </aside>

    <section class="stage">
      <PowerCanvas
        v-if="doc && layout"
        :doc="doc"
        :layout="layout"
        :selection="selection"
        @move="onMove"
        @pick="onPick"
        @marquee="onMarquee"
      />
      <div v-if="!isSelectionEmpty(selection)" class="selection-bar">
        <span>{{ describeSelection(selection) }}</span>
        <button type="button" @click="clearSelection">Снять</button>
      </div>
      <div v-else class="empty">
        <p>Карта не загружена.</p>
        <button type="button" class="primary" @click="startSample">Открыть пример</button>
      </div>
    </section>

    <div v-if="importOpen" class="modal">
      <div class="dialog">
        <h2>Импорт Mermaid powermap</h2>
        <textarea v-model="importText" spellcheck="false" />
        <ul v-if="errors.length" class="errors">
          <li v-for="(e, i) in errors" :key="i">{{ e }}</li>
        </ul>
        <div class="row">
          <button type="button" @click="importOpen = false">Отмена</button>
          <button type="button" class="primary" @click="loadSource(importText)">Импортировать</button>
        </div>
      </div>
    </div>

    <details v-if="doc" class="source">
      <summary>Mermaid-представление</summary>
      <pre>{{ sourceText }}</pre>
    </details>
  </main>
</template>

<style scoped>
.app {
  display: grid;
  grid-template-columns: 260px 1fr;
  grid-template-rows: 1fr auto;
  gap: 12px;
  height: 100vh;
  padding: 12px;
  box-sizing: border-box;
  font-family: system-ui, sans-serif;
}
.sidebar {
  background: #f6f8fa;
  border: 1px solid #d0d7de;
  border-radius: 10px;
  padding: 12px;
  overflow: auto;
}
h1 {
  font-size: 15px;
  margin: 4px 0 12px;
}
h2 {
  font-size: 12px;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #57606a;
  margin: 16px 0 6px;
}
.actions {
  display: flex;
  gap: 6px;
}
button {
  font: 12px system-ui, sans-serif;
  padding: 5px 10px;
  border: 1px solid #d0d7de;
  border-radius: 6px;
  background: #fff;
  cursor: pointer;
}
button.primary {
  background: #1f883d;
  border-color: #1f883d;
  color: #fff;
}
.doc {
  display: block;
  width: 100%;
  text-align: left;
  margin-bottom: 4px;
}
.stage {
  position: relative;
  min-width: 0;
}
.selection-bar {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  gap: 10px;
  align-items: center;
  background: rgb(255 255 255 / 96%);
  border: 1px solid #d0d7de;
  border-radius: 8px;
  padding: 5px 8px 5px 12px;
  font: 12px system-ui, sans-serif;
  color: #1f2328;
  box-shadow: 0 2px 8px rgb(31 35 40 / 10%);
}
.selection-bar button {
  font: 12px system-ui, sans-serif;
  padding: 2px 8px;
  border: 1px solid #d0d7de;
  border-radius: 6px;
  background: #f6f8fa;
  cursor: pointer;
}
.empty {
  height: 100%;
  display: grid;
  place-content: center;
  gap: 10px;
  border: 1px dashed #d0d7de;
  border-radius: 10px;
  color: #57606a;
}
.modal {
  position: fixed;
  inset: 0;
  background: rgb(31 35 40 / 40%);
  display: grid;
  place-items: center;
}
.dialog {
  width: min(720px, 92vw);
  background: #fff;
  border-radius: 12px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
textarea {
  min-height: 260px;
  font: 12px/1.5 ui-monospace, monospace;
  padding: 10px;
  border: 1px solid #d0d7de;
  border-radius: 8px;
}
.row {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.errors {
  color: #cf222e;
  font-size: 12px;
  margin: 0;
  padding-left: 18px;
}
.state {
  font-size: 11px;
  color: #57606a;
}
.source {
  grid-column: 1 / -1;
  font-size: 12px;
}
.source pre {
  max-height: 220px;
  overflow: auto;
  background: #f6f8fa;
  padding: 10px;
  border-radius: 8px;
}
</style>
