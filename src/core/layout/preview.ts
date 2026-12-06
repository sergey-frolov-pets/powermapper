import type { LinkPath, RenderedEdge, Point } from "./layout";
import { orthogonalRoute, polylinePath } from "./route";
import { preferredSidePair, portAt } from "./ports";
import { stickyPort, type StickyBox } from "./anchor-sticky";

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

function cheapPoints(
  start: Point,
  end: Point,
  fromSide: "top" | "bottom" | "left" | "right",
  via: readonly Point[],
  shape?: LinkPath["shape"],
): Point[] {
  if (via.length) return [start, ...via, end];
  if (shape === "elbow" || shape === "curve") {
    if (Math.abs(start.x - end.x) < 0.5 || Math.abs(start.y - end.y) < 0.5) {
      return [start, end];
    }
    if (fromSide === "left" || fromSide === "right") {
      return [start, { x: end.x, y: start.y }, end];
    }
    return [start, { x: start.x, y: end.y }, end];
  }
  if (Math.abs(start.x - end.x) < 0.5 || Math.abs(start.y - end.y) < 0.5) {
    return [start, end];
  }
  if (fromSide === "left" || fromSide === "right") {
    return [start, { x: end.x, y: start.y }, end];
  }
  return [start, { x: start.x, y: end.y }, end];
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

  const points = cheapPoints(start, end, fromSide, [], "elbow");
  return { ...edge, d: pathOf(points), points, from: start, to: end };
}

/**
 * Дешёвый предпросмотр связи при драге карточки.
 * Явный якорь (грань + along на карточке) липнет к кромке; иначе — авто по потоку.
 */
export function previewLink(
  link: LinkPath,
  fromBox: PreviewBox,
  toBox: PreviewBox,
  fromOrigin: StickyBox = fromBox,
  toOrigin: StickyBox = toBox,
): LinkPath {
  const via = link.relation.via ?? [];
  const auto = preferredSidePair(fromBox, toBox, link.relation.kind, via);
  const fromSide = link.relation.fromSide ?? auto[0];
  const toSide = link.relation.toSide ?? auto[1];
  // Явная грань/along — липнем к карточке; иначе авто-коридор к центру соседа.
  const start =
    link.relation.fromSide !== undefined || link.relation.fromAlong !== undefined
      ? stickyPort(fromBox, fromOrigin, fromSide, link.relation.fromAlong, link.from)
      : portAt(fromBox, fromSide, alongPeer(fromSide, toBox)).point;
  const end =
    link.relation.toSide !== undefined || link.relation.toAlong !== undefined
      ? stickyPort(toBox, toOrigin, toSide, link.relation.toAlong, link.to)
      : portAt(toBox, toSide, alongPeer(toSide, fromBox)).point;
  const points = cheapPoints(start, end, fromSide, via, link.shape);
  return { ...link, from: start, to: end, points, d: pathOf(points) };
}
