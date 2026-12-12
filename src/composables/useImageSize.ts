import { computed, ref, watch, toValue, type MaybeRef } from "vue";
import {
  diagramAspect,
  scaledExportSize,
  sizeFromSide,
  type ImageSize,
  type SizeAxis,
  type SizePin,
  MIN_IMAGE_SIDE,
  MAX_IMAGE_SIDE,
  EXPORT_PIXEL_SCALE,
} from "@/core/export/size";

export type { ImageSize, SizeAxis, SizePin };
export { MIN_IMAGE_SIDE, MAX_IMAGE_SIDE, EXPORT_PIXEL_SCALE };

export const STORAGE_KEY_IMAGE_SIZE = "powermapper-image-size";
export const STORAGE_KEY_TRANSPARENT = "powermapper-export-transparent";

/** `null` — авто: натуральный кадр × масштаб экспорта. */
export type ImageSizeOverride = ImageSize | null;

function readStoredTransparent(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY_TRANSPARENT) === "1";
  } catch {
    return false;
  }
}

function readStoredPin(): SizePin | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_IMAGE_SIZE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SizePin & ImageSize>;
    if ((parsed.axis === "width" || parsed.axis === "height") && typeof parsed.value === "number") {
      return { axis: parsed.axis, value: parsed.value };
    }
    // Старый формат хранил обе стороны. Берём ширину, высоту пересчитает пропорция.
    if (typeof parsed.width === "number" && parsed.width > 0) {
      return { axis: "width", value: parsed.width };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Разрешение экспорта.
 * Авто — размер SVG × `pixelScale` (для карты это 2).
 * Ручной режим: пользователь задаёт ширину или высоту, вторая сторона
 * считается по пропорции кадра и не обрезается отдельно.
 */
export function useImageSize(diagram: MaybeRef<ImageSize>, pixelScale: MaybeRef<number> = 1) {
  const pin = ref<SizePin | null>(readStoredPin());
  const transparent = ref(readStoredTransparent());

  const frame = computed(() => toValue(diagram));
  const scale = computed(() => toValue(pixelScale));
  const aspect = computed(() => diagramAspect(frame.value));
  const naturalSize = computed(() => scaledExportSize(frame.value, scale.value));

  const activeSize = computed<ImageSize>(() => {
    if (!pin.value) return naturalSize.value;
    return sizeFromSide(pin.value.axis, pin.value.value, aspect.value);
  });

  const override = computed<ImageSizeOverride>(() => (pin.value ? activeSize.value : null));
  const isCustom = computed(() => pin.value !== null);

  function setTransparent(value: boolean): void {
    transparent.value = value;
    try {
      localStorage.setItem(STORAGE_KEY_TRANSPARENT, value ? "1" : "0");
    } catch {
      /* приватный режим — просто держим в памяти */
    }
  }

  function setWidth(width: number): void {
    pin.value = { axis: "width", value: width };
  }

  function setHeight(height: number): void {
    pin.value = { axis: "height", value: height };
  }

  function resetSize(): void {
    pin.value = null;
  }

  watch(
    pin,
    (value) => {
      try {
        if (value) {
          localStorage.setItem(STORAGE_KEY_IMAGE_SIZE, JSON.stringify(value));
        } else {
          localStorage.removeItem(STORAGE_KEY_IMAGE_SIZE);
        }
      } catch {
        // приватный режим / нет storage — размер просто не запомнится
      }
    },
    { deep: true },
  );

  return {
    naturalSize,
    override,
    transparent,
    activeSize,
    isCustom,
    setWidth,
    setHeight,
    resetSize,
    setTransparent,
  };
}
