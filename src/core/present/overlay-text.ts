import {
  PRESENTATION_OVERLAY_TEXT_HEIGHT_RATIO,
  PRESENTATION_OVERLAY_TEXT_LINE_HEIGHT,
  PRESENTATION_OVERLAY_TEXT_MAX_PX,
  PRESENTATION_OVERLAY_TEXT_MIN_PX,
} from "@/core/present/constants";

export interface OverlayTextLine {
  text: string;
  /** Shift from the box center, in the same units as the font size. */
  centerOffset: number;
}

/** Доля ширины коробки, которую занимает один символ относительно кегля. */
const TEXT_CHAR_EM = 0.58;
/** Поля внутри облачка, чтобы строка не касалась обводки и хвоста. */
const TEXT_INNER = 0.82;

export function overlayTextFontSize(boxHeight: number): number {
  const scaled = Math.abs(boxHeight) * PRESENTATION_OVERLAY_TEXT_HEIGHT_RATIO;
  return Math.max(
    PRESENTATION_OVERLAY_TEXT_MIN_PX,
    Math.min(PRESENTATION_OVERLAY_TEXT_MAX_PX, scaled),
  );
}

/**
 * Кегль, при котором все строки помещаются в коробку и по ширине, и по высоте.
 * Ниже минимума не опускаемся только если коробка вообще без размера.
 */
export function overlayTextFontSizeForBox(width: number, height: number, text: string): number {
  const boxW = Math.abs(width);
  const boxH = Math.abs(height);
  if (boxW <= 0 || boxH <= 0) return overlayTextFontSize(boxH);
  const lines = text.split(/\r?\n/);
  const count = Math.max(1, lines.length);
  const longest = Math.max(1, ...lines.map((line) => [...line].length));
  const byHeight = boxH * PRESENTATION_OVERLAY_TEXT_HEIGHT_RATIO;
  const vertical = (boxH * TEXT_INNER) / (count * PRESENTATION_OVERLAY_TEXT_LINE_HEIGHT);
  const horizontal = (boxW * TEXT_INNER) / (longest * TEXT_CHAR_EM);
  const fitted = Math.min(byHeight, vertical, horizontal);
  if (!Number.isFinite(fitted) || fitted <= 0) return PRESENTATION_OVERLAY_TEXT_MIN_PX;
  return Math.min(PRESENTATION_OVERLAY_TEXT_MAX_PX, fitted);
}

/** Splits a note into lines and centers the block on the overlay. */
export function overlayTextLinePlacements(
  text: string,
  fontSize: number,
): OverlayTextLine[] {
  const lines = text.split(/\r?\n/);
  const lineHeight = fontSize * PRESENTATION_OVERLAY_TEXT_LINE_HEIGHT;
  const firstOffset = -((lines.length - 1) * lineHeight) / 2;
  return lines.map((line, index) => ({
    text: line,
    centerOffset: firstOffset + index * lineHeight,
  }));
}
