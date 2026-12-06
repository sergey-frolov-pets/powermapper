import type { LinkPath, RenderedEdge, Point } from "./layout";
import { orthogonalRoute, polylinePath } from "./route";
import { preferredSidePair, portAt } from "./ports";

export interface PreviewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

function pathOf(points: readonly Point[]): string {
  return points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
}

function alongPeer(side: "top" | "bottom" | "left" | "right", peer: PreviewBox): number {
  const c = { x: peer.x + peer.width / 2, y: peer.y + peer.height / 2 };
  return side === "top" || side === "bottom" ? c.x : c.y;
}

/**
 * Cheap-режим перетаскивания: связь, касающаяся движимой карточки, рисуется
 * от назначенных сторон (вне углов) до кромки. Полный роутинг — на отпускании.
 */
export function previewBridge(
  edge: RenderedEdge,
  fromBox: PreviewBox,
  toBox: PreviewBox,
): RenderedEdge {
  const via = edge.via ?? [];
  const [fromSide, toSide] = preferredSidePair(fromBox, toBox, "reports", via);
  const start = portAt(fromBox, fromSide, alongPeer(fromSide, toBox)).point;
  const end = portAt(toBox, toSide, alongPeer(toSide, fromBox)).point;

  if (via.length) {
    const points = orthogonalRoute([start, ...via, end]);
    return { ...edge, d: polylinePath(points), points, from: start, to: end };
  }

  const points: Point[] =
    Math.abs(start.x - end.x) < 0.5 || Math.abs(start.y - end.y) < 0.5
      ? [start, end]
      : fromSide === "left" || fromSide === "right"
        ? [
            start,
            { x: end.x, y: start.y },
            end,
          ]
        : [
            start,
            { x: start.x, y: end.y },
            end,
          ];
  return { ...edge, d: pathOf(points), points, from: start, to: end };
}

/**
 * Дешёвый предпросмотр связи при драге карточки: стороны по потоку, якоря
 * вне углов, L/прямая без полной трассировки — полный маршрут на отпускании.
 */
export function previewLink(link: LinkPath, fromBox: PreviewBox, toBox: PreviewBox): LinkPath {
  const via = link.relation.via ?? [];
  const [fromSide, toSide] = preferredSidePair(fromBox, toBox, link.relation.kind, via);
  const start = portAt(fromBox, fromSide, alongPeer(fromSide, toBox)).point;
  const end = portAt(toBox, toSide, alongPeer(toSide, fromBox)).point;
  let points: Point[];
  if (via.length) {
    points = [start, ...via, end];
  } else if (link.shape === "elbow" || link.shape === "curve") {
    if (Math.abs(start.x - end.x) < 0.5 || Math.abs(start.y - end.y) < 0.5) {
      points = [start, end];
    } else if (fromSide === "left" || fromSide === "right") {
      points = [start, { x: end.x, y: start.y }, end];
    } else {
      points = [start, { x: start.x, y: end.y }, end];
    }
  } else {
    points = [start, end];
  }
  return { ...link, from: start, to: end, points, d: pathOf(points) };
}
