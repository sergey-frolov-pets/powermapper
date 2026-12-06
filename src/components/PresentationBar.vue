<script setup lang="ts">
defineProps<{
  playing: boolean;
  index: number;
  total: number;
  note?: string;
  fullscreen?: boolean;
}>();

const emit = defineEmits<{
  play: [];
  stop: [];
  prev: [];
  next: [];
  regenerate: [];
  fullscreen: [];
  exportGif: [];
  exportHtml: [];
}>();
</script>

<template>
  <div class="present-ui">
    <p v-if="note" class="present-note" data-testid="present-note">{{ note }}</p>
    <div class="present-bar" role="toolbar" aria-label="Презентация">
      <button type="button" class="btn" data-testid="present-prev" :disabled="total < 2" @click="emit('prev')">←</button>
      <button type="button" class="btn btn-primary" data-testid="present-play" @click="emit('play')">
        {{ playing ? "Пауза" : "Play" }}
      </button>
      <button type="button" class="btn" data-testid="present-next" :disabled="total < 2" @click="emit('next')">→</button>
      <span class="present-pos">{{ total ? index + 1 : 0 }} / {{ total }}</span>
      <button
        type="button"
        class="btn btn-quiet"
        data-testid="present-fullscreen"
        :aria-pressed="Boolean(fullscreen)"
        @click="emit('fullscreen')"
      >
        {{ fullscreen ? "Свернуть" : "На весь экран" }}
      </button>
      <button type="button" class="btn btn-quiet" data-testid="present-gif" @click="emit('exportGif')">GIF</button>
      <button type="button" class="btn btn-quiet" data-testid="present-html" @click="emit('exportHtml')">HTML</button>
      <button type="button" class="btn btn-quiet" data-testid="present-rebuild" @click="emit('regenerate')">Сцены заново</button>
      <button type="button" class="btn btn-quiet" data-testid="present-stop" @click="emit('stop')">Закрыть</button>
    </div>
  </div>
</template>

<style scoped>
.present-ui {
  position: absolute;
  left: 50%;
  bottom: 16px;
  transform: translateX(-50%);
  z-index: 6;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  max-width: min(92%, 42rem);
  pointer-events: none;
}
.present-note {
  margin: 0;
  padding: 0.55rem 0.9rem;
  border-radius: 10px;
  background: color-mix(in srgb, var(--pm-panel, #fff) 92%, transparent);
  border: 1px solid var(--pm-border, #d0d7de);
  box-shadow: 0 8px 24px color-mix(in srgb, var(--pm-ink, #111) 12%, transparent);
  color: var(--pm-ink, #111);
  font-size: 0.95rem;
  line-height: 1.35;
  white-space: pre-line;
  text-align: center;
  pointer-events: none;
}
.present-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--pm-panel, #fff);
  border: 1px solid var(--pm-border, #d0d7de);
  box-shadow: 0 8px 24px color-mix(in srgb, var(--pm-ink, #111) 12%, transparent);
  pointer-events: auto;
}
.present-pos {
  min-width: 4.5rem;
  text-align: center;
  font-size: 0.85rem;
  color: var(--pm-muted, #656d76);
}
.btn {
  border: 1px solid var(--pm-border, #d0d7de);
  background: var(--pm-surface, #fff);
  color: var(--pm-ink, #111);
  border-radius: 8px;
  padding: 0.35rem 0.7rem;
  font: inherit;
  cursor: pointer;
}
.btn:disabled {
  opacity: 0.45;
  cursor: default;
}
.btn-primary {
  background: var(--pm-accent, #0969da);
  border-color: transparent;
  color: #fff;
}
.btn-quiet {
  background: transparent;
}
</style>
