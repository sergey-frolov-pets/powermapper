<script setup lang="ts">
/**
 * Загрузка папки или ZIP с фото → индекс файлов (BL-105).
 * Сопоставление с карточками — BL-106.
 */
import { ref, watch } from "vue";
import { indexPhotoFiles, indexPhotoZip, type PhotoIndex } from "@/core/photo/index-files";

const props = defineProps<{ open: boolean }>();

const emit = defineEmits<{
  (e: "close"): void;
  (e: "indexed", index: PhotoIndex): void;
}>();

const folderInput = ref<HTMLInputElement | null>(null);
const zipInput = ref<HTMLInputElement | null>(null);
const busy = ref(false);
const error = ref<string | null>(null);
const index = ref<PhotoIndex | null>(null);

watch(
  () => props.open,
  (open) => {
    if (!open) return;
    error.value = null;
  },
);

function pickFolder(): void {
  folderInput.value?.click();
}
function pickZip(): void {
  zipInput.value?.click();
}

async function onFolder(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const files = input.files;
  input.value = "";
  if (!files?.length) return;
  busy.value = true;
  error.value = null;
  try {
    const label = files[0]?.webkitRelativePath?.split("/")[0] || "папка";
    index.value = indexPhotoFiles(files, label);
    if (!index.value.entries.length) error.value = "В папке нет изображений";
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Не удалось прочитать папку";
    index.value = null;
  } finally {
    busy.value = false;
  }
}

async function onZip(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  busy.value = true;
  error.value = null;
  try {
    index.value = await indexPhotoZip(file, file.name);
    if (!index.value.entries.length) error.value = "В архиве нет изображений";
  } catch (err) {
    error.value = err instanceof Error ? err.message : "Не удалось прочитать ZIP";
    index.value = null;
  } finally {
    busy.value = false;
  }
}

function clear(): void {
  index.value = null;
  error.value = null;
}

function submit(): void {
  if (!index.value?.entries.length) return;
  emit("indexed", index.value);
}
</script>

<template>
  <div v-if="open" class="overlay" data-testid="photo-index" @pointerdown.self="emit('close')">
    <div class="dialog" role="dialog" aria-labelledby="photo-index-title">
      <h2 id="photo-index-title">Фото: папка или ZIP</h2>
      <p class="hint">Соберём индекс снимков. Привязка к карточкам — на следующем шаге.</p>

      <input
        ref="folderInput"
        type="file"
        class="visually-hidden"
        webkitdirectory
        directory
        multiple
        @change="onFolder"
      />
      <input
        ref="zipInput"
        type="file"
        class="visually-hidden"
        accept=".zip,application/zip"
        @change="onZip"
      />

      <div class="toolbar">
        <button type="button" class="primary" :disabled="busy" @click="pickFolder">Папка…</button>
        <button type="button" :disabled="busy" @click="pickZip">ZIP…</button>
        <button v-if="index" type="button" :disabled="busy" @click="clear">Сбросить</button>
        <span v-if="busy" class="status">Читаю…</span>
      </div>

      <p v-if="error" class="error" role="alert">{{ error }}</p>

      <template v-if="index">
        <p class="meta">
          {{ index.label }} · {{ index.source }} · {{ index.entries.length }} файл(ов)
        </p>
        <ul class="list">
          <li v-for="e in index.entries" :key="e.path">
            <span class="path">{{ e.path }}</span>
            <span class="stem">{{ e.stem }}</span>
          </li>
        </ul>
      </template>

      <div class="actions">
        <button
          type="button"
          class="primary"
          data-testid="photo-index-ok"
          :disabled="!index?.entries.length"
          @click="submit"
        >
          Дальше (сопоставление)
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
  width: min(640px, 100%);
  max-height: min(90vh, 720px);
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
}
.meta {
  margin: 0;
  font-size: 0.85rem;
  opacity: 0.75;
}
.error {
  margin: 0;
  color: var(--pm-danger, #b42318);
  font-size: 0.9rem;
}
.list {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 40vh;
  overflow: auto;
  border: 1px solid var(--pm-border, #d0d5dd);
  border-radius: 8px;
}
.list li {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 7px 10px;
  border-bottom: 1px solid var(--pm-border, #e4e7ec);
  font-size: 0.85rem;
}
.list li:last-child {
  border-bottom: 0;
}
.path {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.stem {
  opacity: 0.55;
  flex-shrink: 0;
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
