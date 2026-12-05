<script setup lang="ts">
/**
 * Импорт powermap-текста с разбором ошибок по месту (BL-133).
 *
 * Раньше ошибки были списком строк «строка 12: …» — номер есть, а найти её в
 * текстарии глазами ещё надо. Здесь ошибка ведёт к своему месту: подсветка на
 * слое под текстом, клик по ошибке ставит курсор и прокручивает к строке.
 */
import { computed, nextTick, ref, watch } from "vue";
import type { ExtParseError } from "@/vendor/code2graph/types";
import { LINE_HEIGHT, groupByLine, issueBands, lineRange, scrollTopFor, splitLines } from "@/core/import-issues";

const props = defineProps<{
  open: boolean;
  text: string;
  issues: ExtParseError[];
}>();

const emit = defineEmits<{
  (e: "update:text", value: string): void;
  (e: "close"): void;
  (e: "submit"): void;
}>();

const areaRef = ref<HTMLTextAreaElement | null>(null);
const scrollTop = ref(0);

const totalLines = computed(() => Math.max(1, splitLines(props.text).length));
const bands = computed(() =>
  issueBands(props.issues, totalLines.value, scrollTop.value).map((band) => ({
    ...band,
    // Полосы выше нуля держим в разметке, но обрезаем контейнером; скрываем ушедшие вверх целиком.
    hidden: !band.visible || band.top < -LINE_HEIGHT,
  })),
);
const groupedCount = computed(() => groupByLine(props.issues).length);

/** Переход к ошибке: курсор на строку, выделение всей строки, прокрутка по центру. */
async function goToIssue(issue: ExtParseError): Promise<void> {
  await nextTick();
  const area = areaRef.value;
  if (!area) return;
  area.focus();
  const { start, end } = lineRange(props.text, issue.line);
  const caret = issue.col > 0 ? Math.min(start + issue.col, end) : start;
  area.setSelectionRange(caret, end);
  area.scrollTop = scrollTopFor(issue.line, area.clientHeight, totalLines.value);
  scrollTop.value = area.scrollTop;
}

function onInput(event: Event): void {
  emit("update:text", (event.target as HTMLTextAreaElement).value);
}

function onScroll(): void {
  scrollTop.value = areaRef.value?.scrollTop ?? 0;
}

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    scrollTop.value = 0;
    void nextTick(() => {
      if (areaRef.value) areaRef.value.scrollTop = 0;
    });
  },
);
</script>

<template>
  <div v-if="open" class="modal">
    <div class="dialog">
      <h2>Импорт Mermaid powermap</h2>

      <div class="editor">
        <div class="bands" aria-hidden="true">
          <div
            v-for="band in bands"
            :key="band.line"
            class="band"
            :class="{ hidden: band.hidden }"
            :style="{ top: `${band.top}px` }"
            :title="band.message"
          />
        </div>
        <textarea
          ref="areaRef"
          :value="text"
          spellcheck="false"
          wrap="off"
          @input="onInput"
          @scroll="onScroll"
        />
      </div>

      <div v-if="issues.length" class="issues">
        <div class="issues-head">
          Ошибок: {{ issues.length }}<template v-if="groupedCount < issues.length"> в {{ groupedCount }} строках</template> — нажмите, чтобы перейти к месту
        </div>
        <ul>
          <li v-for="(issue, i) in issues" :key="i">
            <button type="button" class="issue" @click="goToIssue(issue)">
              <span class="place">стр. {{ issue.line }}<template v-if="issue.col > 0">:{{ issue.col + 1 }}</template></span>
              <span class="msg">{{ issue.message }}</span>
            </button>
          </li>
        </ul>
      </div>
      <div v-else class="ok">Синтаксис разбирается без ошибок.</div>

      <div class="row">
        <button type="button" @click="emit('close')">Отмена</button>
        <button type="button" class="primary" @click="emit('submit')">Импортировать</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.modal {
  position: fixed;
  inset: 0;
  background: rgba(27, 31, 36, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 20;
}
.dialog {
  width: min(760px, 92vw);
  max-height: 86vh;
  display: flex;
  flex-direction: column;
  gap: 10px;
  background: var(--pm-panel, #fff);
  padding: 16px 18px;
  border-radius: 10px;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.24);
}
h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}
.editor {
  position: relative;
  flex: 1 1 auto;
  min-height: 180px;
  display: flex;
}
.bands {
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
  border-radius: 8px;
}
.band {
  position: absolute;
  left: 0;
  right: 0;
  height: 18px;
  background: rgba(207, 34, 46, 0.12);
  border-left: 3px solid #cf222e;
}
.band.hidden {
  display: none;
}
textarea {
  position: relative;
  flex: 1;
  resize: vertical;
  padding: 8px 10px;
  font: 12.5px/18px ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--pm-ink, #1f2328);
  background: transparent;
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  border-radius: 8px;
  outline-offset: 1px;
}
.issues {
  max-height: 148px;
  overflow: auto;
  font-size: 12px;
}
.issues-head {
  color: #cf222e;
  margin-bottom: 4px;
}
.issues ul {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.issue {
  display: flex;
  gap: 8px;
  width: 100%;
  text-align: left;
  font: inherit;
  padding: 3px 6px;
  background: none;
  border: 1px solid transparent;
  border-radius: 6px;
  cursor: pointer;
  color: var(--pm-ink, #1f2328);
}
.issue:hover,
.issue:focus-visible {
  background: rgba(207, 34, 46, 0.08);
  border-color: rgba(207, 34, 46, 0.3);
}
.place {
  flex: none;
  font-weight: 600;
  color: #cf222e;
  font-variant-numeric: tabular-nums;
}
.msg {
  flex: 1;
}
.ok {
  font-size: 12px;
  color: #1a7f37;
}
.row {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
.row button {
  font: 12px system-ui, sans-serif;
  padding: 6px 12px;
  border: 1px solid var(--pm-card-stroke, #d0d7de);
  border-radius: 7px;
  background: #fff;
  cursor: pointer;
}
.row button.primary {
  background: #1f6feb;
  border-color: #1f6feb;
  color: #fff;
}
</style>
