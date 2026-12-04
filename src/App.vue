<script setup lang="ts">
import { computed, ref } from "vue";
import { parseMermaid } from "@/core/parse/adapter";
import { exportMermaid } from "@/core/parse/mermaid-export";

const source = ref(`powermap
title Карта влияния
company Север
legend on
Директор [Иван Петров|Генеральный директор] role=D influence=L action=U attitude=++ gender=m
Финансы [Ольга Орлова|Финансовый директор] role=A influence=M action=S attitude=+ gender=f
Директор -> Финансы
Финансы -supporter-> Директор label=бюджет
`);

const result = computed(() => parseMermaid(source.value));
const doc = computed(() => (result.value.ok ? result.value.doc : null));
</script>

<template>
  <main class="app">
    <h1>PowerMap Studio · M0</h1>
    <section class="panes">
      <label class="pane">
        <span>Mermaid powermap</span>
        <textarea v-model="source" spellcheck="false" />
      </label>
      <div class="pane">
        <span>Документ</span>
        <pre v-if="doc">{{ exportMermaid(doc) }}</pre>
        <ul v-else class="errors">
          <li v-for="(e, i) in result.errors" :key="i">{{ e.line }}:{{ e.col }} — {{ e.message }}</li>
        </ul>
        <p v-if="doc" class="stats">
          людей: {{ doc.people.length }}, связей: {{ doc.relations.length }}
        </p>
      </div>
    </section>
  </main>
</template>

<style scoped>
.app {
  font-family: system-ui, sans-serif;
  padding: 16px;
}
.panes {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}
.pane {
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 13px;
}
textarea,
pre {
  min-height: 320px;
  padding: 12px;
  border: 1px solid #d0d7de;
  border-radius: 8px;
  font: 13px/1.45 ui-monospace, monospace;
  white-space: pre-wrap;
}
.errors {
  color: #cf222e;
}
.stats {
  color: #57606a;
}
</style>
