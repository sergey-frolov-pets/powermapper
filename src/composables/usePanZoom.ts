import { computed, ref } from "vue";

export interface PanZoomState {
  scale: number;
  tx: number;
  ty: number;
}

/** Нижняя и верхняя граница масштаба редактора. */
export const PAN_ZOOM_MIN = 0.25;
export const PAN_ZOOM_MAX = 2.5;

/** Разбор поля «85%» / «85» → масштаб 0.85; иначе null. */
export function parseZoomPercent(raw: string): number | null {
  const cleaned = raw.replace(/%/g, "").replace(",", ".").trim();
  if (!cleaned) return null;
  const n = Number.parseFloat(cleaned);
  if (!Number.isFinite(n)) return null;
  return n / 100;
}

export function usePanZoom(initial: PanZoomState = { scale: 1, tx: 24, ty: 24 }) {
  const scale = ref(initial.scale);
  const tx = ref(initial.tx);
  const ty = ref(initial.ty);

  const MIN = PAN_ZOOM_MIN;
  const MAX = PAN_ZOOM_MAX;

  const transform = computed(() => `translate(${tx.value} ${ty.value}) scale(${scale.value})`);

  function screenToWorld(x: number, y: number): { x: number; y: number } {
    return { x: (x - tx.value) / scale.value, y: (y - ty.value) / scale.value };
  }

  /** Зум к точке под курсором: точка остаётся на месте. */
  function zoomAt(x: number, y: number, factor: number): void {
    const next = Math.min(MAX, Math.max(MIN, scale.value * factor));
    if (next === scale.value) return;
    const world = screenToWorld(x, y);
    scale.value = next;
    tx.value = x - world.x * next;
    ty.value = y - world.y * next;
  }

  /** Абсолютный масштаб с якорем в точке экрана. */
  function setScaleAt(x: number, y: number, nextScale: number): void {
    if (!Number.isFinite(nextScale)) return;
    const next = Math.min(MAX, Math.max(MIN, nextScale));
    if (next === scale.value) return;
    const world = screenToWorld(x, y);
    scale.value = next;
    tx.value = x - world.x * next;
    ty.value = y - world.y * next;
  }

  function onWheel(e: WheelEvent, origin: { left: number; top: number }): void {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
    zoomAt(e.clientX - origin.left, e.clientY - origin.top, factor);
  }

  let panning = false;
  let start = { x: 0, y: 0, tx: 0, ty: 0 };

  function startPan(e: PointerEvent): void {
    panning = true;
    start = { x: e.clientX, y: e.clientY, tx: tx.value, ty: ty.value };
  }

  function movePan(e: PointerEvent): void {
    if (!panning) return;
    tx.value = start.tx + (e.clientX - start.x);
    ty.value = start.ty + (e.clientY - start.y);
  }

  function endPan(): void {
    panning = false;
  }

  function fit(
    viewWidth: number,
    viewHeight: number,
    contentWidth: number,
    contentHeight: number,
    origin: { x: number; y: number } = { x: 0, y: 0 },
    minScale: number = MIN,
    align: "center" | "start" = "center",
  ): void {
    if (contentWidth <= 0 || contentHeight <= 0) return;
    const pad = 48;
    const s = Math.min(
      MAX,
      Math.max(Math.max(MIN, minScale), Math.min((viewWidth - pad * 2) / contentWidth, (viewHeight - pad * 2) / contentHeight)),
    );
    scale.value = s;
    // Содержимое может начинаться с отрицательных координат — компенсируем origin.
    // На узком экране вписывание упирается в нижний предел масштаба: показываем
    // начало карты (слева), а не середину с обрезанным заголовком команды.
    const start = align === "start";
    const left = start ? 12 : (viewWidth - contentWidth * s) / 2;
    tx.value = left - origin.x * s;
    ty.value = (start ? 12 : (viewHeight - contentHeight * s) / 2) - origin.y * s;
  }

  function reset(): void {
    scale.value = 1;
    tx.value = 24;
    ty.value = 24;
  }

  /** Прямая установка камеры (презентация): без клипа MIN/MAX зума редактора. */
  function setCamera(nextTx: number, nextTy: number, nextScale: number): void {
    if (!Number.isFinite(nextTx) || !Number.isFinite(nextTy) || !Number.isFinite(nextScale)) return;
    if (nextScale <= 0) return;
    tx.value = nextTx;
    ty.value = nextTy;
    scale.value = nextScale;
  }

  return {
    scale,
    tx,
    ty,
    transform,
    screenToWorld,
    zoomAt,
    setScaleAt,
    onWheel,
    startPan,
    movePan,
    endPan,
    fit,
    reset,
    setCamera,
  };
}
