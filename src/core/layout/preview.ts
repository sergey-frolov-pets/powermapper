import type { LinkPath, RenderedEdge, Point } from "./layout";
import { orthogonalRoute, polylinePath } from "./route";
import { borderPoint } from "./link";

export interface PreviewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

function pathOf(points: readonly Point[]): string {
  return points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
}

/** Пересечение кромки прямоугольника с лучом из центра в сторону target. */
function border(box: PreviewBox, target: Point): Point {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const dx = target.x - cx;
  const dy = target.y - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const scale = Math.min(
    Math.abs(dx) < 1e-6 ? Infinity : box.width / 2 / Math.abs(dx),
    Math.abs(dy) < 1e-6 ? Infinity : box.height / 2 / Math.abs(dy),
  );
  return { x: cx + dx * scale, y: cy + dy * scale };
}

/**
 * Cheap-режим перетаскивания: связь, касающаяся движимой карточки, рисуется
 * от кромки до кромки (или через ручные изгибы). Полный роутинг — на отпускании.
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

  const via = edge.via ?? [];
  if (via.length) {
    const start = border(moved, via[0]);
    const end = border(other, via[via.length - 1]);
    const points = orthogonalRoute([start, ...via, end]);
    return { ...edge, d: polylinePath(points), points };
  }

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

/**
 * Дешёвый предпросмотр связи при драге карточки: кромка→кромка, без трассировки
 * в обход — полный маршрут считается на отпускании.
 */
export function previewLink(link: LinkPath, moved: PreviewBox, other: PreviewBox): LinkPath {
  const via = link.relation.via ?? [];
  const movedCenter = { x: moved.x + moved.width / 2, y: moved.y + moved.height / 2 };
  const otherCenter = { x: other.x + other.width / 2, y: other.y + other.height / 2 };
  const start = borderPoint(moved, via.length ? via[0] : otherCenter);
  const end = borderPoint(other, via.length ? via[via.length - 1] : movedCenter);
  let points: Point[];
  if (via.length) {
    points = [start, ...via, end];
  } else if (link.shape === "elbow") {
    const vertical =
      Math.abs(otherCenter.y - movedCenter.y) >= Math.abs(otherCenter.x - movedCenter.x);
    points = vertical
      ? [
          { x: start.x, y: start.y },
          { x: start.x, y: end.y },
          { x: end.x, y: end.y },
        ]
      : [
          { x: start.x, y: start.y },
          { x: end.x, y: start.y },
          { x: end.x, y: end.y },
        ];
  } else {
    points = [start, end];
  }
  return { ...link, from: start, to: end, points, d: pathOf(points) };
}
