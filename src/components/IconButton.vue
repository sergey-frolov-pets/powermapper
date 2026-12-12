<script setup lang="ts">
import { computed, inject, ref, toRef, watch } from 'vue';
import {
  iconButtonTooltipsSuspendedKey,
  useLongPressTooltip,
} from '@/composables/useLongPressTooltip';

const props = withDefaults(
  defineProps<{
    label: string;
    disabled?: boolean;
    pressed?: boolean;
    primary?: boolean;
    success?: boolean;
    format?: boolean;
    extraClass?: string;
    preventMousedownDefault?: boolean;
    /** Показывать подсказку, даже когда панель опций её гасит. */
    keepTooltip?: boolean;
    size?: "sm" | "md";
  }>(),
  {
    disabled: false,
    pressed: undefined,
    primary: false,
    success: false,
    format: false,
    extraClass: undefined,
    preventMousedownDefault: false,
    keepTooltip: false,
    size: "md",
  },
);

const emit = defineEmits<{
  click: [event: MouseEvent];
}>();

const rootRef = ref<HTMLElement | null>(null);

const {
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onTouchStart,
  onTouchEnd,
  onTouchCancel,
  onMouseEnter,
  onMouseLeave,
  hideTooltip,
  hideTooltipOnActivate,
  consumeSuppressClick,
} = useLongPressTooltip(rootRef, toRef(props, 'label'));

const tooltipsSuspended = inject(iconButtonTooltipsSuspendedKey, computed(() => false));

watch(tooltipsSuspended, (suspended) => {
  if (suspended && !props.keepTooltip) {
    hideTooltip();
  }
});

function tooltipsBlocked(): boolean {
  return tooltipsSuspended.value && !props.keepTooltip;
}

function onMouseEnterGuarded(event: MouseEvent): void {
  if (tooltipsBlocked()) {
    return;
  }
  onMouseEnter(event);
}

function onPointerDownGuarded(event: PointerEvent): void {
  if (tooltipsBlocked()) {
    return;
  }
  onPointerDown(event);
}

function onTouchStartGuarded(event: TouchEvent): void {
  if (tooltipsBlocked()) {
    return;
  }
  onTouchStart(event);
}

function onMousedown(event: MouseEvent): void {
  if (props.preventMousedownDefault) {
    event.preventDefault();
  }
}

function onClick(event: MouseEvent): void {
  if (consumeSuppressClick()) {
    event.preventDefault();
    event.stopPropagation();
    return;
  }

  hideTooltipOnActivate();
  emit('click', event);
}
</script>

<template>
  <button
    ref="rootRef"
    type="button"
    class="icon-btn btn btn-icon"
    :class="[
      props.extraClass,
      {
        'btn-primary': primary,
        'btn-success': success,
        'btn-format': format,
        'icon-btn--pressed': pressed,
        'icon-btn--sm': size === 'sm',
      },
    ]"
    :disabled="disabled"
    :aria-label="label"
    :aria-pressed="pressed !== undefined ? pressed : undefined"
    @pointerdown="onPointerDownGuarded"
    @pointerup="onPointerUp"
    @pointercancel="onPointerCancel"
    @touchstart.passive="onTouchStartGuarded"
    @touchend="onTouchEnd"
    @touchcancel="onTouchCancel"
    @mouseenter="onMouseEnterGuarded"
    @mouseleave="onMouseLeave"
    @contextmenu.prevent
    @mousedown="onMousedown"
    @click="onClick"
  >
    <slot />
  </button>
</template>

<style scoped>
.icon-btn {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: 36px;
  min-width: 36px;
  height: 36px;
  min-height: 36px;
  padding: 0;
  line-height: 0;
  overflow: visible;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

.icon-btn :deep(svg) {
  display: block;
  flex-shrink: 0;
}

.icon-btn--sm {
  width: 26px;
  min-width: 26px;
  height: 26px;
  min-height: 26px;
}

.icon-btn--pressed {
  background: color-mix(in srgb, var(--accent, var(--ui-accent)) 14%, var(--surface, var(--ui-surface)));
  border-color: color-mix(in srgb, var(--accent, var(--ui-accent)) 40%, var(--border, var(--ui-border)));
}
</style>
