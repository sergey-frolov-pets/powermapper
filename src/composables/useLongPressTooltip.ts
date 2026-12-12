import {
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  type ComputedRef,
  type InjectionKey,
  type Ref,
} from 'vue';
import { useTooltipRegistry } from '@/composables/useTooltipRegistry';

/** Пока конфиг чата открыт, всплывающие подсказки в этой панели не показываем. */
export const iconButtonTooltipsSuspendedKey: InjectionKey<ComputedRef<boolean>> = Symbol(
  'iconButtonTooltipsSuspended',
);

const LONG_PRESS_MS = 400;
const TOOLTIP_HIDE_MS = 2200;
const TOOLTIP_OFFSET_PX = 8;
const VIEWPORT_MARGIN_PX = 8;
const TOOLTIP_ESTIMATED_HEIGHT_PX = 40;
const HOVER_FINE_QUERY = '(hover: hover) and (pointer: fine)';
const COARSE_POINTER_QUERY = '(pointer: coarse)';

export type TooltipPlacement = 'top' | 'bottom';
type TooltipMode = 'none' | 'hover' | 'press';

export function useLongPressTooltip(
  rootRef: Ref<HTMLElement | null>,
  label: Ref<string>,
) {
  const { show: showTooltipEntry, hide: hideTooltipEntry } = useTooltipRegistry();
  const tooltipId = Symbol('tooltip');
  const tooltipVisible = ref(false);
  const tooltipPlacement = ref<TooltipPlacement>('top');
  const suppressNextClick = ref(false);

  let pressTimer: ReturnType<typeof setTimeout> | null = null;
  let hideTimer: ReturnType<typeof setTimeout> | null = null;
  let activePointerId: number | null = null;
  let touchActive = false;
  let tooltipMode: TooltipMode = 'none';
  /** Тач не умеет hover: синтетический mouseenter после тапа оставлял тултип навсегда. */
  let suppressHover = false;
  let outsideDismissBound = false;

  function clearPressTimer(): void {
    if (pressTimer !== null) {
      clearTimeout(pressTimer);
      pressTimer = null;
    }
  }

  function clearHideTimer(): void {
    if (hideTimer !== null) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
  }

  function mediaMatches(query: string): boolean {
    return typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
  }

  function primaryCanHover(): boolean {
    if (typeof window.matchMedia !== 'function') return true;
    return window.matchMedia(HOVER_FINE_QUERY).matches;
  }

  function coarsePrimary(): boolean {
    return mediaMatches(COARSE_POINTER_QUERY);
  }

  function scheduleHide(): void {
    clearHideTimer();
    hideTimer = setTimeout(() => {
      hideTooltip();
    }, TOOLTIP_HIDE_MS);
  }

  function armAutoHideIfPress(): void {
    if (tooltipVisible.value && tooltipMode === 'press') {
      scheduleHide();
    }
  }

  function bindOutsideDismiss(): void {
    if (outsideDismissBound) return;
    outsideDismissBound = true;
    window.addEventListener('pointerdown', onDocumentPointerDown, true);
  }

  function unbindOutsideDismiss(): void {
    if (!outsideDismissBound) return;
    outsideDismissBound = false;
    window.removeEventListener('pointerdown', onDocumentPointerDown, true);
  }

  function onDocumentPointerDown(event: Event): void {
    if (!tooltipVisible.value) return;
    const anchor = rootRef.value;
    const target = event.target;
    if (anchor && target instanceof Node && anchor.contains(target)) return;
    hideTooltip();
  }

  function notePointerKind(event: PointerEvent): void {
    if (event.pointerType === 'touch' || event.pointerType === 'pen' || coarsePrimary()) {
      suppressHover = true;
      return;
    }
    if (event.pointerType === 'mouse') {
      suppressHover = false;
    }
  }

  function releasePointerCapture(): void {
    const el = rootRef.value;
    if (!el || activePointerId === null) return;

    if (typeof el.hasPointerCapture === 'function' && el.hasPointerCapture(activePointerId)) {
      try {
        el.releasePointerCapture(activePointerId);
      } catch {
        // ignore
      }
    }
  }

  function publishRegistryEntry(): void {
    const anchor = rootRef.value;
    if (!anchor || !tooltipVisible.value) {
      return;
    }

    showTooltipEntry({
      id: tooltipId,
      label: label.value,
      anchor,
      placement: tooltipPlacement.value,
    });
  }

  function clampTooltipPosition(): void {
    const anchor = rootRef.value;
    if (!anchor) return;

    const anchorRect = anchor.getBoundingClientRect();
    const tooltipHeight = TOOLTIP_ESTIMATED_HEIGHT_PX;

    const spaceAbove = anchorRect.top - VIEWPORT_MARGIN_PX;
    const spaceBelow = window.innerHeight - anchorRect.bottom - VIEWPORT_MARGIN_PX;
    let placement: TooltipPlacement = 'top';

    if (
      spaceAbove < tooltipHeight + TOOLTIP_OFFSET_PX &&
      spaceBelow > spaceAbove
    ) {
      placement = 'bottom';
    }

    tooltipPlacement.value = placement;
    publishRegistryEntry();
  }

  function schedulePositionUpdate(): void {
    void nextTick(() => {
      requestAnimationFrame(() => {
        clampTooltipPosition();
      });
    });
  }

  function hideTooltip(): void {
    tooltipVisible.value = false;
    hideTooltipEntry(tooltipId);
    tooltipMode = 'none';
    clearPressTimer();
    clearHideTimer();
    releasePointerCapture();
    activePointerId = null;
    touchActive = false;
    suppressNextClick.value = false;
    unbindOutsideDismiss();
  }

  function showTooltip(mode: 'hover' | 'press'): void {
    const anchor = rootRef.value;
    if (!anchor) {
      return;
    }

    tooltipMode = mode;
    tooltipVisible.value = true;
    clearHideTimer();

    if (mode === 'press') {
      suppressNextClick.value = true;

      if (typeof navigator.vibrate === 'function') {
        navigator.vibrate(12);
      }

      scheduleHide();
    } else {
      suppressNextClick.value = false;
    }

    bindOutsideDismiss();

    showTooltipEntry({
      id: tooltipId,
      label: label.value,
      anchor,
      placement: tooltipPlacement.value,
    });
    schedulePositionUpdate();
  }

  function startPressTimer(): void {
    clearPressTimer();
    if (tooltipMode === 'hover') {
      hideTooltip();
    }
    clearHideTimer();

    pressTimer = setTimeout(() => {
      showTooltip('press');
      pressTimer = null;
    }, LONG_PRESS_MS);
  }

  function fromTouchHover(event: MouseEvent | undefined): boolean {
    if (!event) return false;
    const withCaps = event as MouseEvent & { sourceCapabilities?: { firesTouchEvents?: boolean } };
    return Boolean(withCaps.sourceCapabilities?.firesTouchEvents);
  }

  function onMouseEnter(event?: MouseEvent): void {
    if (fromTouchHover(event)) return;
    if (suppressHover || activePointerId !== null || touchActive) return;
    if (!primaryCanHover()) return;
    if (tooltipMode === 'press') return;
    showTooltip('hover');
  }

  function onMouseLeave(): void {
    if (tooltipMode !== 'hover') return;
    hideTooltip();
  }

  function wantsLongPress(event: PointerEvent): boolean {
    if (event.pointerType === 'touch' || event.pointerType === 'pen') return true;
    return coarsePrimary();
  }

  function onPointerDown(event: PointerEvent): void {
    notePointerKind(event);
    if (event.button !== 0) return;
    // Мышь на десктопе — только hover. На телефоне долгое нажатие, даже если событие пришло как mouse.
    if (!wantsLongPress(event)) return;
    if (activePointerId !== null && activePointerId !== event.pointerId) return;

    activePointerId = event.pointerId;
    suppressNextClick.value = false;
    touchActive = event.pointerType === 'touch';

    const el = rootRef.value ?? (event.currentTarget as HTMLElement | null);
    if (el) {
      try {
        el.setPointerCapture(event.pointerId);
      } catch {
        // ignore
      }
    }

    startPressTimer();
  }

  function onPointerUp(event: PointerEvent): void {
    if (activePointerId !== null && event.pointerId !== activePointerId) return;

    clearPressTimer();
    releasePointerCapture();
    activePointerId = null;
    touchActive = false;
    armAutoHideIfPress();
  }

  function onPointerCancel(event: PointerEvent): void {
    if (activePointerId !== null && event.pointerId !== activePointerId) return;

    releasePointerCapture();

    if (tooltipMode === 'press') {
      hideTooltip();
    }
  }

  function onTouchStart(event: TouchEvent): void {
    suppressHover = true;
    if (event.touches.length !== 1) return;
    if (touchActive || activePointerId !== null) return;

    touchActive = true;
    suppressNextClick.value = false;
    startPressTimer();
  }

  function onTouchEnd(): void {
    if (!touchActive) return;

    clearPressTimer();
    touchActive = false;
    armAutoHideIfPress();
  }

  function hideTooltipOnActivate(): void {
    if (!tooltipVisible.value) return;
    if (tooltipMode === 'press' || suppressHover || !primaryCanHover()) {
      hideTooltip();
    }
  }

  function onTouchCancel(): void {
    if (!touchActive) return;

    if (tooltipMode === 'press') {
      hideTooltip();
      return;
    }

    clearPressTimer();
    touchActive = false;
  }

  function consumeSuppressClick(): boolean {
    if (!suppressNextClick.value) return false;
    suppressNextClick.value = false;
    return true;
  }

  function onViewportChange(): void {
    if (!tooltipVisible.value) return;
    clampTooltipPosition();
  }

  onMounted(() => {
    window.addEventListener('scroll', onViewportChange, true);
    window.addEventListener('resize', onViewportChange);
  });

  onBeforeUnmount(() => {
    window.removeEventListener('scroll', onViewportChange, true);
    window.removeEventListener('resize', onViewportChange);
    hideTooltip();
  });

  return {
    tooltipVisible,
    onMouseEnter,
    onMouseLeave,
    onPointerDown,
    onPointerUp,
    onPointerCancel,
    onTouchStart,
    onTouchEnd,
    onTouchCancel,
    hideTooltip,
    hideTooltipOnActivate,
    consumeSuppressClick,
  };
}
