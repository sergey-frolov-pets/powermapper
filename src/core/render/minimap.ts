/**
 * Математика миникарты: масштаб обзора и рамка видимой области.
 * Живёт вне компонента, чтобы проверяться тестами без DOM.
 */

export interface MinimapInput {
  layoutWidth: number;
  layoutHeight: number;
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
  const left = -input.tx / s;
  const top = -input.ty / s;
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
