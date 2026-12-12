/**
 * Пиксельный размер PNG/SVG.
 * Авто — натуральный кадр карты × `EXPORT_PIXEL_SCALE`.
 * Ручной ввод: достаточно одной стороны, вторая считается по пропорции кадра
 * и вместе с первой умещается в 64…4096, не сжимая отношение в 1.
 */

export interface ImageSize {
  width: number;
  height: number;
}

export type SizeAxis = "width" | "height";

/** Печать A3: файл вдвое плотнее натурального SVG. */
export const EXPORT_PIXEL_SCALE = 2;

/** Отступ вокруг карты в экспорте, те же единицы, что width/height SVG. */
export const EXPORT_PADDING = 16;

export const MIN_IMAGE_SIDE = 64;
export const MAX_IMAGE_SIDE = 4096;

export interface SizePin {
  axis: SizeAxis;
  value: number;
}

function positive(value: number, fallback: number): number {
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

/**
 * Вписывает прямоугольник в 64…4096, сохраняя отношение сторон.
 * Если обе границы сразу не выполняются, приоритет у потолка:
 * короткая сторона может оказаться ниже 64, но не «1 вместо 2».
 */
export function fitImageSize(width: number, height: number): ImageSize {
  let w = positive(width, MIN_IMAGE_SIDE);
  let h = positive(height, MIN_IMAGE_SIDE);

  const shrinkToMax = (): void => {
    const maxSide = Math.max(w, h);
    if (maxSide > MAX_IMAGE_SIDE) {
      const factor = MAX_IMAGE_SIDE / maxSide;
      w *= factor;
      h *= factor;
    }
  };
  const growToMin = (): void => {
    const minSide = Math.min(w, h);
    if (minSide < MIN_IMAGE_SIDE) {
      const factor = MIN_IMAGE_SIDE / minSide;
      w *= factor;
      h *= factor;
    }
  };

  shrinkToMax();
  growToMin();
  shrinkToMax();

  let rw = Math.round(w);
  let rh = Math.round(h);
  if (rw > MAX_IMAGE_SIDE || rh > MAX_IMAGE_SIDE) {
    const factor = MAX_IMAGE_SIDE / Math.max(rw, rh);
    rw = Math.round(rw * factor);
    rh = Math.round(rh * factor);
  }
  return { width: Math.max(1, rw), height: Math.max(1, rh) };
}

/**
 * Одна заданная сторона. Вторая — `height / width` кадра.
 * `heightOverWidth` = 2 означает кадр вдвое выше, чем шире.
 */
export function sizeFromSide(
  axis: SizeAxis,
  value: number,
  heightOverWidth: number,
): ImageSize {
  const aspect = positive(heightOverWidth, 1);
  const requested = positive(value, MIN_IMAGE_SIDE);
  const width = axis === "width" ? requested : requested / aspect;
  const height = axis === "height" ? requested : requested * aspect;
  return fitImageSize(width, height);
}

/** Натуральный кадр × масштаб экспорта, без обрезки по 4096. */
export function scaledExportSize(diagram: ImageSize, pixelScale: number): ImageSize {
  const scale = positive(pixelScale, 1);
  return {
    width: Math.max(1, Math.round(positive(diagram.width, 1) * scale)),
    height: Math.max(1, Math.round(positive(diagram.height, 1) * scale)),
  };
}

export function diagramAspect(diagram: ImageSize): number {
  return positive(diagram.height, 1) / positive(diagram.width, 1);
}
