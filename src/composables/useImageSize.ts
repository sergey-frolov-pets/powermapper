import { computed, ref, watch } from "vue";

export const STORAGE_KEY_IMAGE_SIZE = "powermapper-image-size";
export const STORAGE_KEY_TRANSPARENT = "powermapper-export-transparent";

/** Фон экспорта прозрачный по умолчанию для PNG (как было), переключается в панели. */
function readStoredTransparent(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY_TRANSPARENT) === "1";
  } catch {
    return false;
  }
}

/** Границы ручного разрешения экспорта, px. */
export const MIN_IMAGE_SIDE = 64;
export const MAX_IMAGE_SIDE = 4096;

/** Натуральный размер рендера карты. */
export interface ImageSize {
  width: number;
  height: number;
}

/** `null` — «авто»: натуральный размер рендера. */
export type ImageSizeOverride = ImageSize | null;

function clampSide(value: number): number {
  if (!Number.isFinite(value)) return MIN_IMAGE_SIDE;
  return Math.min(MAX_IMAGE_SIDE, Math.max(MIN_IMAGE_SIDE, Math.round(value)));
}

function readStoredSize(): ImageSizeOverride {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_IMAGE_SIZE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ImageSize>;
    if (typeof parsed.width !== "number" || typeof parsed.height !== "number") return null;
    return { width: clampSide(parsed.width), height: clampSide(parsed.height) };
  } catch {
    return null;
  }
}

/**
 * Разрешение экспорта карты: «авто» (натуральный размер рендера) или
 * ручной ввод Ш×В в пикселях 64..4096. Флаг `lock` связывает пропорции:
 * при включённом ввод одной стороны пересчитывает вторую.
 */
export function useImageSize(natural: { width: number; height: number }) {
  const override = ref<ImageSizeOverride>(readStoredSize());
  const lock = ref(true);
  const transparent = ref(readStoredTransparent());

  const activeSize = computed<ImageSize>(() => override.value ?? natural);
  const isCustom = computed(() => override.value !== null);

  function setTransparent(value: boolean): void {
    transparent.value = value;
    try {
      localStorage.setItem(STORAGE_KEY_TRANSPARENT, value ? "1" : "0");
    } catch {
      /* приватный режим — просто держим в памяти */
    }
  }

  function setSize(width: number, height: number): void {
    override.value = { width: clampSide(width), height: clampSide(height) };
  }

  /** Меняет ширину; при замке высота пересчитывается по пропорции. */
  function setWidth(width: number): void {
    if (lock.value) {
      const base = activeSize.value;
      const ratio = base.width > 0 ? base.height / base.width : 1;
      const next = clampSide(width);
      setSize(next, clampSide(next * ratio));
      return;
    }
    setSize(width, activeSize.value.height);
  }

  /** Меняет высоту; при замке ширина пересчитывается по пропорции. */
  function setHeight(height: number): void {
    if (lock.value) {
      const base = activeSize.value;
      const ratio = base.height > 0 ? base.width / base.height : 1;
      const next = clampSide(height);
      setSize(clampSide(next * ratio), next);
      return;
    }
    setSize(activeSize.value.width, height);
  }

  function resetSize(): void {
    override.value = null;
  }

  function setLock(value: boolean): void {
    lock.value = value;
  }

  watch(
    override,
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
    override,
    lock,
    transparent,
    activeSize,
    isCustom,
    setSize,
    setWidth,
    setHeight,
    resetSize,
    setLock,
    setTransparent,
  };
}
