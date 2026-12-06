/**
 * Геометрия кропа/ресайза аватара (BL-107) — без DOM, для тестов и worker.
 */

export interface SquareCrop {
  /** Левый верх квадрата на исходнике. */
  sx: number;
  sy: number;
  /** Сторона квадрата на исходнике. */
  side: number;
  /** Сторона выходного JPEG. */
  out: number;
}

/** Центральный квадрат и размер выхода (не меньше 24, не больше max и side). */
export function squareCrop(width: number, height: number, maxPx: number): SquareCrop {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error("Некорректный размер изображения");
  }
  const side = Math.min(width, height);
  const sx = (width - side) / 2;
  const sy = (height - side) / 2;
  const cap = Number.isFinite(maxPx) && maxPx > 0 ? maxPx : side;
  const out = Math.max(24, Math.min(cap, side));
  return { sx, sy, side, out };
}
