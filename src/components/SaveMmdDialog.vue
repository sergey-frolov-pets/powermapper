<script setup lang="ts">
import {
  MMD_PROFILE_LABELS,
  MMD_PROFILES,
  mmdPositionWarning,
  type MmdProfile,
} from "@/core/files";
import type { PowerMapDoc } from "@/core/model/doc";

defineProps<{
  open: boolean;
  doc: PowerMapDoc | null;
  profile: MmdProfile;
}>();

const emit = defineEmits<{
  close: [];
  "update:profile": [profile: MmdProfile];
  save: [profile: MmdProfile];
}>();
</script>

<template>
  <div v-if="open" class="modal-scrim" @click.self="emit('close')">
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="save-mmd-title" data-testid="save-mmd-dialog">
      <header class="modal-head">
        <h2 id="save-mmd-title">Сохранить .mmd</h2>
        <button type="button" class="icon-btn" aria-label="Закрыть" @click="emit('close')">×</button>
      </header>
      <p class="hint">Выберите профиль записи. По умолчанию — безопасный для любой версии code2graph.</p>
      <div class="profiles" role="radiogroup" aria-label="Профиль .mmd">
        <label v-for="id in MMD_PROFILES" :key="id" class="profile">
          <input
            type="radio"
            name="mmd-profile"
            :value="id"
            :checked="profile === id"
            @change="emit('update:profile', id)"
          />
          <span>{{ MMD_PROFILE_LABELS[id] }}</span>
        </label>
      </div>
      <p v-if="doc && mmdPositionWarning(doc, profile)" class="warn" role="status">
        {{ mmdPositionWarning(doc, profile) }}
      </p>
      <footer class="modal-actions">
        <button type="button" class="btn" @click="emit('close')">Отмена</button>
        <button type="button" class="btn btn-primary" data-testid="save-mmd-confirm" @click="emit('save', profile)">
          Сохранить
        </button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.modal-scrim {
  position: fixed;
  inset: 0;
  z-index: 40;
  display: grid;
  place-items: center;
  background: color-mix(in srgb, #111 35%, transparent);
  padding: 1rem;
}
.modal {
  width: min(420px, 100%);
  background: var(--pm-panel, var(--ui-surface));
  color: var(--pm-ink, var(--ui-ink));
  border: 1px solid var(--pm-border, var(--ui-border));
  border-radius: 12px;
  box-shadow: var(--ui-shadow-2, 0 12px 40px rgb(0 0 0 / 18%));
  padding: 1rem 1.1rem 1.1rem;
}
.modal-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin-bottom: 0.5rem;
}
.modal-head h2 {
  margin: 0;
  font-size: 1.05rem;
}
.icon-btn {
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 1.4rem;
  line-height: 1;
  cursor: pointer;
}
.hint {
  margin: 0 0 0.75rem;
  font-size: 0.9rem;
  color: var(--pm-muted, var(--ui-ink-3));
}
.profiles {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}
.profile {
  display: flex;
  gap: 0.5rem;
  align-items: flex-start;
  font-size: 0.92rem;
  cursor: pointer;
}
.warn {
  margin: 0.75rem 0 0;
  padding: 0.5rem 0.65rem;
  border-radius: 8px;
  background: color-mix(in srgb, #f0883e 18%, transparent);
  font-size: 0.85rem;
}
.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  margin-top: 1rem;
}
.btn {
  border: 1px solid var(--pm-border, var(--ui-border));
  background: var(--pm-surface, var(--ui-bg));
  color: inherit;
  border-radius: 8px;
  padding: 0.4rem 0.75rem;
  font: inherit;
  cursor: pointer;
}
.btn-primary {
  background: var(--pm-accent, var(--ui-accent));
  border-color: transparent;
  color: #fff;
}
</style>
