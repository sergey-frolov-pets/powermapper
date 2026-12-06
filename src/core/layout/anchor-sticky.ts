/**
 * Якорь связи = грань + позиция на конкретной карточке.
 * Абсолютный along сдвигаем вместе с карточкой; при драге — липнет к кромке.
 */

import type { Box } from "./link";
import { edgeUsableRange, portAt, type Side } from "./ports";

export type StickyBox = Pick<Box, "x" | "y" | "width" | "height">;

function isHorizontal(side: Side): boolean {
  return side === "top" || side === "bottom";
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/** Сдвиг абсолютного along при переносе карточки (dx/dy). */
export function shiftAlong(side: Side, along: number, dx: number, dy: number): number {
  return along + (isHorizontal(side) ? dx : dy);
}

/**
 * Абсолютный along на новой коробке: явный along + дельта коробки,
 * иначе относительная позиция layout-точки на исходной карточке.
 */
export function stickyAlong(
  box: StickyBox,
  origin: StickyBox,
  side: Side,
  along: number | undefined,
  layoutPoint: { x: number; y: number },
): number {
  const { lo, hi } = edgeUsableRange(box, side);
  if (along !== undefined) {
    const shifted = shiftAlong(side, along, box.x - origin.x, box.y - origin.y);
    return clamp(shifted, lo, hi);
  }
  const rel = isHorizontal(side) ? layoutPoint.x - origin.x : layoutPoint.y - origin.y;
  const abs = (isHorizontal(side) ? box.x : box.y) + rel;
  return clamp(abs, lo, hi);
}

/** Точка якоря на карточке с учётом липкого along. */
export function stickyPort(
  box: StickyBox,
  origin: StickyBox,
  side: Side,
  along: number | undefined,
  layoutPoint: { x: number; y: number },
): { x: number; y: number } {
  return portAt(box, side, stickyAlong(box, origin, side, along, layoutPoint)).point;
}

/** Координата вдоль грани из точки (для сидирования драга). */
export function alongFromPoint(side: Side, point: { x: number; y: number }): number {
  return isHorizontal(side) ? point.x : point.y;
}
