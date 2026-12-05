import type { RenderedEdge, Point } from "./layout";

export interface PreviewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

function pathOf(points: readonly Point[]): string {
  return points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
}

/**
 * Cheap-режим перетаскивания: связь, касающаяся движимой карточки, рисуется
 * прямой от кромки до кромки. Полный роутинг считается на отпускании.
 */
export function previewBridge(
  edge: RenderedEdge,
  moved: PreviewBox,
  other: PreviewBox,
): RenderedEdge {
  const movedCenterY = moved.y + moved.height / 2;
  const otherCenterY = other.y + other.height / 2;
  const movedCenterX = moved.x + moved.width / 2;
  const otherCenterX = other.x + other.width / 2;
  const vertical = Math.abs(otherCenterY - movedCenterY) >= Math.abs(otherCenterX - movedCenterX);
  const points: Point[] = vertical
    ? [
        { x: movedCenterX, y: otherCenterY > movedCenterY ? moved.y + moved.height : moved.y },
        { x: otherCenterX, y: otherCenterY > movedCenterY ? other.y : other.y + other.height },
      ]
    : [
        { x: otherCenterX > movedCenterX ? moved.x + moved.width : moved.x, y: movedCenterY },
        { x: otherCenterX > movedCenterX ? other.x : other.x + other.width, y: otherCenterY },
      ];
  return { ...edge, d: pathOf(points), points };
}
