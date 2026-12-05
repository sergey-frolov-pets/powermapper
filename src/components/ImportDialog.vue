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
/* Диалог импорта — на токенах обвязки (BL-161). */
.modal {
  position: fixed;
  inset: 0;
  background: rgba(13, 17, 23, 0.5);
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
  gap: var(--ui-s3);
  background: var(--ui-surface);
  color: var(--ui-ink);
  font-family: var(--ui-font);
  padding: var(--ui-s4) var(--ui-s4) var(--ui-s3);
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-r-md);
  box-shadow: var(--ui-shadow-2);
}
h2 {
  margin: 0;
  font-size: var(--ui-text-lg);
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
  border-radius: var(--ui-r-sm);
}
.band {
  position: absolute;
  left: 0;
  right: 0;
  height: 18px;
  background: var(--ui-danger-soft);
  border-left: 3px solid var(--ui-danger);
}
.band.hidden {
  display: none;
}
textarea {
  position: relative;
  flex: 1;
  resize: vertical;
  padding: 8px 10px;
  font: 12.5px/18px var(--ui-font-mono);
  color: var(--ui-ink);
  background: transparent;
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--ui-r-sm);
  outline-offset: 1px;
}
.issues {
  max-height: 148px;
  overflow: auto;
  font-size: var(--ui-text-sm);
}
.issues-head {
  color: var(--ui-danger);
  font-weight: 500;
  margin-bottom: var(--ui-s1);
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
  gap: var(--ui-s2);
  width: 100%;
  text-align: left;
  font: inherit;
  padding: 3px 6px;
  background: none;
  border: 1px solid transparent;
  border-radius: var(--ui-r-sm);
  cursor: pointer;
  color: var(--ui-ink);
}
.issue:hover,
.issue:focus-visible {
  background: var(--ui-danger-soft);
  border-color: var(--ui-danger);
}
.place {
  flex: none;
  font-weight: 600;
  color: var(--ui-danger);
  font-variant-numeric: tabular-nums;
}
.msg {
  flex: 1;
}
.ok {
  font-size: var(--ui-text-sm);
  color: var(--ui-success);
}
.row {
  display: flex;
  justify-content: flex-end;
  gap: var(--ui-s2);
}
.row button {
  height: var(--ui-control);
  padding: 0 var(--ui-s3);
  border: 1px solid var(--ui-border-strong);
  border-radius: var(--ui-r-sm);
  background: var(--ui-surface);
  color: var(--ui-ink);
  font: 500 var(--ui-text-sm) var(--ui-font);
  cursor: pointer;
  transition: background var(--ui-transition);
}
.row button:hover {
  background: var(--ui-surface-2);
}
.row button.primary {
  background: var(--ui-accent);
  border-color: var(--ui-accent);
  color: var(--ui-accent-ink);
}
.row button.primary:hover {
  background: var(--ui-accent-hover);
  border-color: var(--ui-accent-hover);
}

/* --- Телефон: диалог на весь экран, кнопки прилипают к низу --- */
@media (max-width: 600px) {
  .modal {
    align-items: stretch;
    justify-content: stretch;
  }
  .dialog {
    width: auto;
    max-height: none;
    height: 100dvh;
    box-sizing: border-box;
    gap: var(--ui-s2);
    padding: calc(var(--ui-s3) + env(safe-area-inset-top)) calc(var(--ui-s3) + env(safe-area-inset-right))
      0 calc(var(--ui-s3) + env(safe-area-inset-left));
    border: none;
    border-radius: 0;
  }
  h2 {
    font-size: var(--ui-text-md);
    padding-right: 40px;
  }
  .editor {
    min-height: 0;
  }
  textarea {
    font-size: 16px;
    line-height: 1.5;
    resize: none;
  }
  .issues {
    max-height: 30dvh;
  }
  .issue {
    min-height: 44px;
    align-items: center;
    font-size: var(--ui-text-md);
  }
  .row {
    position: sticky;
    bottom: 0;
    justify-content: stretch;
    gap: var(--ui-s2);
    padding: var(--ui-s2) 0 calc(var(--ui-s2) + env(safe-area-inset-bottom));
    background: var(--ui-surface);
    border-top: 1px solid var(--ui-border);
  }
  .row button {
    flex: 1;
    height: 48px;
    font-size: var(--ui-text-md);
  }
}
</style>
