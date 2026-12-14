<script setup lang="ts">
/**
 * Типы связей карты: создание, правка и удаление `linkStyles` (BL-182).
 * Правки уходят пачками в App — один шаг истории на спокойное редактирование.
 */
import { ref, watch } from "vue";
import type { LinkStyleDef, PowerMapDoc } from "@/core/model/doc";
import { ID_RE } from "@/core/edit/ops";
import { useAppLocale } from "@/composables/useAppLocale";
import { tt } from "@/constants/tooltipMessages";
import SidebarIconButton from "@/components/shell/SidebarIconButton.vue";

const { locale } = useAppLocale();
function tip(key: string): string {
  return tt(key, locale.value);
}

const props = defineProps<{ doc: PowerMapDoc; plain?: boolean }>();
const emit = defineEmits<{
  (e: "add"): void;
  (e: "update", name: string, patch: Partial<LinkStyleDef>): void;
  (e: "remove", name: string): void;
}>();

const clone = (list: LinkStyleDef[]): LinkStyleDef[] =>
  JSON.parse(JSON.stringify(list)) as LinkStyleDef[];
const model = ref<LinkStyleDef[]>(clone(props.doc.linkStyles));
let timer: ReturnType<typeof setTimeout> | undefined;
/** Имя, которое сейчас правим: при commit шлём rename отдельно. */
const renaming = ref<Record<string, string>>({});

watch(
  () => JSON.stringify(props.doc.linkStyles),
  (json) => {
    if (!timer) {
      model.value = JSON.parse(json) as LinkStyleDef[];
      renaming.value = {};
    }
  },
);

function schedule(run: () => void): void {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = undefined;
    run();
  }, 250);
}

function patchField(name: string, patch: Partial<LinkStyleDef>): void {
  const index = model.value.findIndex((l) => l.name === name);
  if (index < 0) return;
  const next = { ...model.value[index]!, ...patch };
  model.value[index] = next;
  // Шлём снимок целиком: при быстрых правках нескольких полей debounce
  // иначе оставил бы только последний ключ.
  schedule(() =>
    emit("update", name, {
      color: next.color,
      style: next.style,
      label: next.label,
      width: next.width,
      arrows: next.arrows,
    }),
  );
}

function onNameInput(name: string, raw: string): void {
  renaming.value = { ...renaming.value, [name]: raw };
  schedule(() => {
    const next = (renaming.value[name] ?? raw).trim();
    if (!next || next === name || !ID_RE.test(next)) return;
    emit("update", name, { name: next });
  });
}

function onRemove(name: string): void {
  if (timer) clearTimeout(timer);
  timer = undefined;
  emit("remove", name);
}
</script>

<template>
  <component :is="plain ? 'section' : 'details'" class="link-styles" :class="{ plain }">
    <h3 v-if="plain">Типы связей</h3>
    <summary v-else>Типы связей</summary>
    <p class="hint">Цвет, штрих и подпись для стрелок влияния. Имя — id в `.mmd` (`link mentor …`).</p>

    <article v-for="link in model" :key="link.name" class="section">
      <header class="section-head">
        <strong>{{ link.label || link.name }}</strong>
        <span class="swatch" :style="{ background: link.color }" aria-hidden="true" />
        <div class="spacer" />
        <SidebarIconButton
          name="trash"
          size="sm"
          danger
          :label="tip('sidebar.link.remove')"
          @click="onRemove(link.name)"
        />
      </header>

      <div class="grid2">
        <label class="f">
          <span>id</span>
          <input
            :value="renaming[link.name] ?? link.name"
            @input="onNameInput(link.name, ($event.target as HTMLInputElement).value)"
          />
        </label>
        <label class="f">
          <span>Подпись</span>
          <input
            :value="link.label"
            @input="patchField(link.name, { label: ($event.target as HTMLInputElement).value })"
          />
        </label>
      </div>

      <div class="grid3">
        <label class="f">
          <span>Цвет</span>
          <input
            type="color"
            :value="link.color"
            @input="patchField(link.name, { color: ($event.target as HTMLInputElement).value })"
          />
        </label>
        <label class="f">
          <span>Штрих</span>
          <select
            :value="link.style"
            @change="patchField(link.name, { style: ($event.target as HTMLSelectElement).value as LinkStyleDef['style'] })"
          >
            <option value="solid">сплошная</option>
            <option value="dash">пунктир</option>
            <option value="dot">точки</option>
            <option value="dashdot">штрих-пунктир</option>
          </select>
        </label>
        <label class="f">
          <span>Толщина</span>
          <input
            :value="link.width"
            inputmode="decimal"
            @input="patchField(link.name, { width: Number(($event.target as HTMLInputElement).value) || 1.4 })"
          />
        </label>
        <label class="f">
          <span>Стрелки</span>
          <select
            :value="link.arrows ?? 'end'"
            @change="patchField(link.name, { arrows: ($event.target as HTMLSelectElement).value as LinkStyleDef['arrows'] })"
          >
            <option value="end">в конце</option>
            <option value="both">с обеих сторон</option>
            <option value="none">без стрелок</option>
          </select>
        </label>
      </div>
    </article>

    <p v-if="!model.length" class="hint">Типов пока нет — встроенные supporter/enemy работают без объявления.</p>
    <SidebarIconButton name="plus" size="sm" test-id="link-style-add" :label="tip('sidebar.link.add')" @click="emit('add')" />
  </component>
</template>

<style scoped>
.link-styles:not(.plain) {
  border-top: 1px solid var(--ui-border);
  margin-top: 10px;
  padding-top: 8px;
}
.plain h3 {
  margin: var(--ui-s3) 0 var(--ui-s2);
  font-size: var(--ui-text-sm);
  color: var(--ui-ink);
}
summary {
  cursor: pointer;
  font-weight: 600;
  font-size: 12px;
  color: var(--ui-ink-2);
  margin-bottom: 8px;
}
.hint {
  font-size: 11px;
  color: var(--ui-ink-2);
  margin: 0 0 6px;
}
.section {
  border: 1px solid var(--ui-border);
  border-radius: var(--ui-r-sm);
  padding: 6px;
  margin-bottom: 6px;
}
.section-head {
  display: flex;
  gap: 6px;
  align-items: center;
  margin-bottom: 6px;
  font-size: 11px;
}
.swatch {
  width: 12px;
  height: 12px;
  border-radius: 2px;
  border: 1px solid var(--ui-border);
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
  grid-template-columns: 36px 1fr 1fr 1fr;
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
  font-size: 12px;
}
.mini {
  font-size: 11px;
  padding: 2px 6px;
}
input[type="color"] {
  width: 28px;
  height: 22px;
  padding: 0;
  border: 1px solid var(--ui-border);
  background: none;
}
</style>
