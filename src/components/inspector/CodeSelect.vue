<script setup lang="ts">
/**
 * Выбор кода полосы: чип как на карточке и расшифровка рядом.
 * Нативный select не красит option на телефоне.
 */
import { computed, onBeforeUnmount, ref, watch } from "vue";
import { CHIP_H, CHIP_STROKE, FULL_CHIP_FONT, contrastInk } from "@/core/layout/card";
import type { StripCode } from "@/core/model/strip";

const props = defineProps<{
  codes: StripCode[];
  value: string;
}>();

const emit = defineEmits<{
  pick: [code: string];
}>();

const open = ref(false);
const root = ref<HTMLElement | null>(null);

const current = computed(() => props.codes.find((code) => code.code === props.value) ?? null);

function chipStyle(code: StripCode): Record<string, string> {
  return {
    background: code.color,
    color: contrastInk(code.color),
    borderColor: CHIP_STROKE,
    height: `${CHIP_H}px`,
    fontSize: `${FULL_CHIP_FONT}px`,
  };
}

function toggle(): void {
  open.value = !open.value;
}

function pick(code: string): void {
  emit("pick", code);
  open.value = false;
}

function onPointerDown(event: PointerEvent): void {
  if (!root.value?.contains(event.target as Node)) open.value = false;
}

function onKey(event: KeyboardEvent): void {
  if (event.key === "Escape") open.value = false;
}

watch(open, (shown) => {
  if (shown) {
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKey);
    return;
  }
  document.removeEventListener("pointerdown", onPointerDown, true);
  document.removeEventListener("keydown", onKey);
});

onBeforeUnmount(() => {
  document.removeEventListener("pointerdown", onPointerDown, true);
  document.removeEventListener("keydown", onKey);
});
</script>

<template>
  <div ref="root" class="code-select">
    <button
      type="button"
      class="code-select-btn"
      :aria-expanded="open"
      aria-haspopup="listbox"
      @click="toggle"
    >
      <span v-if="current" class="strip-code" :style="chipStyle(current)">{{ current.code }}</span>
      <span class="code-label">{{ current ? current.label || current.code : value || "—" }}</span>
    </button>
    <ul v-if="open" class="code-menu" role="listbox">
      <li>
        <button type="button" class="code-option" role="option" :aria-selected="value === ''" @click="pick('')">
          <span class="code-label">—</span>
        </button>
      </li>
      <li v-for="code in codes" :key="code.code">
        <button
          type="button"
          class="code-option"
          role="option"
          :aria-selected="code.code === value"
          @click="pick(code.code)"
        >
          <span class="strip-code" :style="chipStyle(code)">{{ code.code }}</span>
          <span class="code-label">{{ code.label || code.code }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>
