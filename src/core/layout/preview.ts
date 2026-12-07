import { linkGeometryDelta, type LinkPath, type RenderedEdge, type Point } from "./layout";
import { polylinePath } from "./route";
import { preferredSidePair, portAt, type Side } from "./ports";
import { stickyPort, type StickyBox } from "./anchor-sticky";
import {
  MIN_EDGE_STUB,
  routeEchelon,
  type EchCard,
  OccupiedSegments,
} from "./echelons";

export interface PreviewBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

function pathOf(points: readonly Point[]): string {
  return points.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
}

function alongPeer(side: Side, peer: PreviewBox): number {
  const c = { x: peer.x + peer.width / 2, y: peer.y + peer.height / 2 };
  return side === "top" || side === "bottom" ? c.x : c.y;
}

function normalOf(side: Side): Point {
  if (side === "top") return { x: 0, y: -1 };
  if (side === "bottom") return { x: 0, y: 1 };
  if (side === "left") return { x: -1, y: 0 };
  return { x: 1, y: 0 };
}

/**
 * Live-трасса при драге: эшелоны + пятачки ≥ 2×стрелки; via — опора маршрута.
 */
export interface DragRouteContext {
  /** Настоящие концы связи: без них routeEchelon считает своими первые карточки списка. */
  fromId?: string;
  toId?: string;
  /** Секции остальных связей: live-трасса не ложится на уже нарисованные. */
  occupied?: OccupiedSegments | null;
}

export function dragRoutePoints(
  start: Point,
  end: Point,
  fromSide: Side,
  toSide: Side,
  via: readonly Point[] = [],
  offset = MIN_EDGE_STUB,
  cards: readonly EchCard[] = [],
  ctx?: DragRouteContext,
): Point[] {
  if (Math.abs(start.x - end.x) < 0.5 && Math.abs(start.y - end.y) < 0.5) {
    return [start, end];
  }
  const stub = Math.max(offset, MIN_EDGE_STUB);
  const from = { point: start, normal: normalOf(fromSide) };
  const to = { point: end, normal: normalOf(toSide) };
  if (cards.length >= 2) {
    return routeEchelon({
      from,
      to,
      cards,
      via,
      stubLen: stub,
      gap: 12,
      fromId: ctx?.fromId ?? cards[0]?.id,
      toId: ctx?.toId ?? cards[1]?.id,
      occupied: ctx?.occupied ?? null,
    });
  }
  // Без карточек — минимальный ортогональный путь с пятачками.
  return routeEchelon({
    from,
    to,
    cards: [
      { id: "a", x: start.x - 40, y: start.y - 20, width: 80, height: 40 },
      { id: "b", x: end.x - 40, y: end.y - 20, width: 80, height: 40 },
    ],
    via,
    stubLen: stub,
    gap: 12,
    fromId: "a",
    toId: "b",
  });
}

/**
 * Cheap-режим перетаскивания: связь, касающаяся движимой карточки, рисуется
 * smoothstep от назначенных сторон. Полный роутинг — на отпускании.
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

  const cards: EchCard[] = [
    { id: "from", ...fromBox },
    { id: "to", ...toBox },
  ];
  const points = dragRoutePoints(start, end, fromSide, toSide, via, MIN_EDGE_STUB, cards);
  return { ...edge, d: via.length ? polylinePath(points) : pathOf(points), points, from: start, to: end };
}

/**
 * Дешёвый предпросмотр связи при драге карточки.
 * Явный якорь (грань + along на карточке) липнет к кромке; иначе — авто по потоку.
 * Via и labelAt едут вместе с переносимыми концами (как withPinnedMany).
 */
export function previewLink(
  link: LinkPath,
  fromBox: PreviewBox,
  toBox: PreviewBox,
  fromOrigin: StickyBox = fromBox,
  toOrigin: StickyBox = toBox,
): LinkPath {
  const fromDx = fromBox.x - fromOrigin.x;
  const fromDy = fromBox.y - fromOrigin.y;
  const toDx = toBox.x - toOrigin.x;
  const toDy = toBox.y - toOrigin.y;
  const fromMoved = Math.abs(fromDx) > 0.5 || Math.abs(fromDy) > 0.5;
  const toMoved = Math.abs(toDx) > 0.5 || Math.abs(toDy) > 0.5;
  const geo = linkGeometryDelta(
    fromMoved ? { dx: fromDx, dy: fromDy } : null,
    toMoved ? { dx: toDx, dy: toDy } : null,
  );
  const via = (link.relation.via ?? []).map((p) =>
    geo ? { x: p.x + geo.dx, y: p.y + geo.dy } : { ...p },
  );
  const auto = preferredSidePair(fromBox, toBox, link.relation.kind, via);
  const fromSide = link.relation.fromSide ?? auto[0];
  const toSide = link.relation.toSide ?? auto[1];
  const start =
    link.relation.fromSide !== undefined || link.relation.fromAlong !== undefined
      ? stickyPort(fromBox, fromOrigin, fromSide, link.relation.fromAlong, link.from)
      : portAt(fromBox, fromSide, alongPeer(fromSide, toBox)).point;
  const end =
    link.relation.toSide !== undefined || link.relation.toAlong !== undefined
      ? stickyPort(toBox, toOrigin, toSide, link.relation.toAlong, link.to)
      : portAt(toBox, toSide, alongPeer(toSide, fromBox)).point;
  const cards: EchCard[] = [
    { id: "from", ...fromBox },
    { id: "to", ...toBox },
  ];
  const points = dragRoutePoints(start, end, fromSide, toSide, via, MIN_EDGE_STUB, cards);
  const mid =
    link.relation.labelAt && geo
      ? {
          x: Math.round((link.relation.labelAt.x + geo.dx) * 10) / 10,
          y: Math.round((link.relation.labelAt.y + geo.dy) * 10) / 10,
        }
      : link.mid;
  return { ...link, from: start, to: end, points, d: pathOf(points), mid };
}
