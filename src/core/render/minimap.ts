/**
 * Математика миникарты: масштаб обзора и рамка видимой области.
 * Живёт вне компонента, чтобы проверяться тестами без DOM.
 */

import { readStorageBoolean, writeStorageItem } from "@/core/safe-storage";

/** Предпочтение «миникарта свёрнута» между сессиями. */
export const STORAGE_KEY_MINIMAP_COLLAPSED = "powermapper.minimapCollapsed";

export function loadMinimapCollapsed(): boolean {
  return readStorageBoolean(STORAGE_KEY_MINIMAP_COLLAPSED) === true;
}

export function saveMinimapCollapsed(collapsed: boolean): void {
  writeStorageItem(STORAGE_KEY_MINIMAP_COLLAPSED, collapsed ? "true" : "false");
}

export interface MinimapInput {
  layoutWidth: number;
  layoutHeight: number;
  /** Левый верхний угол содержимого: может быть отрицательным (рамка команды). */
  origin?: { x: number; y: number };
  /** Ширина обзора в пикселях. */
  width: number;
  scale: number;
  tx: number;
  ty: number;
  viewWidth: number;
  viewHeight: number;
}

export interface MinimapBox {
  /** Пикселей на единицу карты. */
  k: number;
  height: number;
  view: { x: number; y: number; w: number; h: number };
}

export function minimapBox(input: MinimapInput): MinimapBox {
  const k = input.width / Math.max(1, input.layoutWidth);
  const height = Math.max(24, input.layoutHeight * k);
  const s = input.scale > 0 ? input.scale : 1;
  const ox = input.origin?.x ?? 0;
  const oy = input.origin?.y ?? 0;
  const left = -input.tx / s - ox;
  const top = -input.ty / s - oy;
  const x0 = Math.max(0, Math.min(input.layoutWidth, left));
  const y0 = Math.max(0, Math.min(input.layoutHeight, top));
  const x1 = Math.max(0, Math.min(input.layoutWidth, left + input.viewWidth / s));
  const y1 = Math.max(0, Math.min(input.layoutHeight, top + input.viewHeight / s));
  return {
    k,
    height,
    view: {
      x: x0 * k,
      y: y0 * k,
      w: Math.max(6, (x1 - x0) * k),
      h: Math.max(6, (y1 - y0) * k),
    },
  };
}

/** Куда поставить tx/ty, чтобы центр вида оказался в точке карты. */
export function centerOn(
  worldX: number,
  worldY: number,
  scale: number,
  viewWidth: number,
  viewHeight: number,
): { tx: number; ty: number } {
  return {
    tx: viewWidth / 2 - worldX * scale,
    ty: viewHeight / 2 - worldY * scale,
  };
}
