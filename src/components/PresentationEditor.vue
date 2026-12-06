<script setup lang="ts">
import {
  PRESENTATION_PATH_KINDS,
  durationMsToSeconds,
  type PresentationPathKind,
  type PresentationTrack,
} from "@/core/present";

const props = defineProps<{
  track: PresentationTrack | null;
  index: number;
}>();

const emit = defineEmits<{
  select: [index: number];
  dwell: [viewpointId: string, seconds: number];
  transitionMs: [transitionId: string, seconds: number];
  path: [transitionId: string, kind: PresentationPathKind];
  note: [viewpointId: string, text: string];
  capture: [];
  updateFrame: [];
  remove: [];
  move: [direction: -1 | 1];
}>();

const PATH_LABELS: Record<PresentationPathKind, string> = {
  line: "Прямая",
  polyline: "Ломаная",
  quadratic: "Квадратичная",
  cubic: "Кубическая",
};

function viewpointNote(id: string): string {
  const overlay = props.track?.overlays.find(
    (item) => item.owner.kind === "viewpoint" && item.owner.id === id && item.shape === "text",
  );
  return overlay?.text ?? "";
}

function onDwell(id: string, raw: string): void {
  const seconds = Number(raw);
  if (!Number.isFinite(seconds)) return;
  emit("dwell", id, seconds);
}

function onTransition(id: string, raw: string): void {
  const seconds = Number(raw);
  if (!Number.isFinite(seconds)) return;
  emit("transitionMs", id, seconds);
}
</script>

<template>
  <aside class="present-edit" aria-label="Редактор сцен">
    <header class="present-edit-head">
      <h2>Сцены</h2>
      <div class="present-edit-actions">
        <button type="button" class="btn" data-testid="present-capture" @click="emit('capture')">+ Кадр</button>
        <button type="button" class="btn" data-testid="present-update-frame" :disabled="!track?.viewpoints.length" @click="emit('updateFrame')">
          Записать вид
        </button>
      </div>
    </header>

    <ol v-if="track?.viewpoints.length" class="present-edit-list">
      <li
        v-for="(vp, i) in track.viewpoints"
        :key="vp.id"
        class="present-edit-item"
        :class="{ on: i === index }"
      >
        <button type="button" class="present-edit-pick" @click="emit('select', i)">
          {{ i + 1 }}. {{ viewpointNote(vp.id).split("\n")[0] || `Кадр ${i + 1}` }}
        </button>
        <div v-if="i === index" class="present-edit-fields">
          <label class="field">
            <span>Пауза, с</span>
            <input
              type="number"
              min="0.1"
              step="0.1"
              :value="durationMsToSeconds(vp.dwellMs)"
              data-testid="present-dwell"
              @change="onDwell(vp.id, ($event.target as HTMLInputElement).value)"
            />
          </label>
          <label class="field">
            <span>Заметка</span>
            <textarea
              rows="2"
              :value="viewpointNote(vp.id)"
              data-testid="present-note-edit"
              @change="emit('note', vp.id, ($event.target as HTMLTextAreaElement).value)"
            />
          </label>
          <template v-if="track.transitions[i]">
            <label class="field">
              <span>Переход, с</span>
              <input
                type="number"
                min="0.1"
                step="0.1"
                :value="durationMsToSeconds(track.transitions[i]!.durationMs)"
                data-testid="present-transition"
                @change="onTransition(track.transitions[i]!.id, ($event.target as HTMLInputElement).value)"
              />
            </label>
            <label class="field">
              <span>Путь</span>
              <select
                :value="track.transitions[i]!.path"
                data-testid="present-path"
                @change="emit('path', track.transitions[i]!.id, ($event.target as HTMLSelectElement).value as PresentationPathKind)"
              >
                <option v-for="kind in PRESENTATION_PATH_KINDS" :key="kind" :value="kind">
                  {{ PATH_LABELS[kind] }}
                </option>
              </select>
            </label>
          </template>
          <div class="present-edit-row">
            <button type="button" class="btn" :disabled="i === 0" @click="emit('move', -1)">↑</button>
            <button type="button" class="btn" :disabled="i >= track.viewpoints.length - 1" @click="emit('move', 1)">↓</button>
            <button type="button" class="btn danger" data-testid="present-remove" @click="emit('remove')">Удалить</button>
          </div>
        </div>
      </li>
    </ol>
    <p v-else class="present-edit-empty">Нет сцен — сгенерируйте или добавьте кадр из текущего вида.</p>
  </aside>
</template>

<style scoped>
.present-edit {
  width: min(280px, 36vw);
  min-width: 220px;
  max-height: 100%;
  overflow: auto;
  padding: 0.75rem;
  background: var(--pm-panel, var(--ui-surface));
  border: 1px solid var(--pm-border, var(--ui-border));
  border-radius: var(--ui-r-md, 10px);
  box-shadow: var(--ui-shadow-1, none);
  color: var(--pm-ink, var(--ui-ink));
}
.present-edit-head {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  margin-bottom: 0.75rem;
}
.present-edit-head h2 {
  margin: 0;
  font-size: 0.95rem;
}
.present-edit-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}
.present-edit-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}
.present-edit-item {
  border: 1px solid var(--pm-border, var(--ui-border));
  border-radius: 8px;
  overflow: hidden;
}
.present-edit-item.on {
  border-color: var(--pm-accent, var(--ui-accent));
}
.present-edit-pick {
  width: 100%;
  text-align: left;
  border: 0;
  background: transparent;
  color: inherit;
  padding: 0.45rem 0.55rem;
  font: inherit;
  cursor: pointer;
}
.present-edit-fields {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  padding: 0 0.55rem 0.55rem;
  border-top: 1px solid var(--pm-border, var(--ui-border));
}
.field {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  font-size: 0.8rem;
  color: var(--pm-muted, var(--ui-ink-3));
}
.field input,
.field select,
.field textarea {
  font: inherit;
  color: var(--pm-ink, var(--ui-ink));
  background: var(--pm-surface, var(--ui-bg));
  border: 1px solid var(--pm-border, var(--ui-border));
  border-radius: 6px;
  padding: 0.3rem 0.4rem;
}
.present-edit-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}
.btn {
  border: 1px solid var(--pm-border, var(--ui-border));
  background: var(--pm-surface, var(--ui-bg));
  color: inherit;
  border-radius: 6px;
  padding: 0.25rem 0.5rem;
  font: inherit;
  cursor: pointer;
}
.btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.btn.danger {
  color: #cf222e;
}
.present-edit-empty {
  margin: 0;
  font-size: 0.85rem;
  color: var(--pm-muted, var(--ui-ink-3));
}
</style>
