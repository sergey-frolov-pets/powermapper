/**
 * Выпрямление связей после маршрутизации (требование 08.12).
 *
 * Маршрутизатор (libavoid / эшелоны) выбирает точки на кромках сам и часто
 * ставит их со сдвигом: линия получает лишний излом там, где её достаточно
 * сдвинуть на 10–40 px по грани. Правило: ЕСЛИ связь можно нарисовать прямой
 * за счёт смещения одного из якорей (в пределах usable-диапазона грани, с
 * зазором не меньше ширины стрелки, не задевая чужие карточки) — она прямая.
 *
 * Второй проход — баланс сегментов: у Z-ломаной полка ставится в середину
 * перпендикулярного пролёта, чтобы длины сегментов были ближе друг к другу.
 */

import type { LinkShape } from "./link";
import { cornerInset } from "./link";
import { blocked, type Rect } from "./ortho";
import { SegmentIndex } from "./segments";

export interface StraightCard extends Rect {
  id: string;
}

export interface StraightPt {
  x: number;
  y: number;
}

export interface StraightRoute {
  id: string;
  kind: string;
  shape: LinkShape;
  points: StraightPt[];
  fromId?: string;
  toId?: string;
  /** Обязательные точки — такие связи не трогаем. */
  via?: readonly StraightPt[];
}

/** Зазор между якорями на одной грани: ширина стрелки (7) + воздух. */
export const ANCHOR_GAP = 14;
/** Карточки не ближе этого к прямой линии связи. */
const CLEARANCE = 4;
/** Минимальная длина связи, чтобы вообще говорить о прямоте. */
const MIN_SPAN = 24;

const EPS = 0.6;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function usable(card: StraightCard, horizontal: boolean): { lo: number; hi: number } {
  const size = horizontal ? card.width : card.height;
  const inset = cornerInset(size);
  return horizontal
    ? { lo: card.x + inset, hi: card.x + card.width - inset }
    : { lo: card.y + inset, hi: card.y + card.height - inset };
}

/** Грань, с которой линия уходит: по первому сегменту. */
function exitSide(
  card: StraightCard,
  p0: StraightPt,
  p1: StraightPt,
): "top" | "bottom" | "left" | "right" | null {
  if (Math.abs(p0.x - p1.x) < EPS) {
    if (Math.abs(p0.y - card.y) < 1.2) return "top";
    if (Math.abs(p0.y - (card.y + card.height)) < 1.2) return "bottom";
  }
  if (Math.abs(p0.y - p1.y) < EPS) {
    if (Math.abs(p0.x - card.x) < 1.2) return "left";
    if (Math.abs(p0.x - (card.x + card.width)) < 1.2) return "right";
  }
  return null;
}

interface EndRef {
  route: StraightRoute;
  index: number;
  card: StraightCard;
  side: "top" | "bottom" | "left" | "right";
  /** Координата вдоль грани. */
  along: number;
}

function collectEnds(routes: readonly StraightRoute[], cards: readonly StraightCard[]): EndRef[] {
  const byId = new Map(cards.map((c) => [c.id, c]));
  const out: EndRef[] = [];
  for (const route of routes) {
    const pts = route.points;
    if (pts.length < 2 || !route.fromId || !route.toId) continue;
    const fromCard = byId.get(route.fromId);
    const toCard = byId.get(route.toId);
    if (!fromCard || !toCard) continue;
    const a = exitSide(fromCard, pts[0], pts[1]);
    if (a) {
      out.push({
        route,
        index: 0,
        card: fromCard,
        side: a,
        along: a === "top" || a === "bottom" ? pts[0].x : pts[0].y,
      });
    }
    const last = pts.length - 1;
    const b = exitSide(toCard, pts[last], pts[last - 1]);
    if (b) {
      out.push({
        route,
        index: last,
        card: toCard,
        side: b,
        along: b === "top" || b === "bottom" ? pts[last].x : pts[last].y,
      });
    }
  }
  return out;
}

const facing = (a: string, b: string): boolean =>
  (a === "bottom" && b === "top") ||
  (a === "top" && b === "bottom") ||
  (a === "right" && b === "left") ||
  (a === "left" && b === "right");

/**
 * Выпрямить связи, которым мешает только сдвинутый якорь.
 * Возвращает число выпрямленных.
 */
export function straightenLinks(
  routes: readonly StraightRoute[],
  cards: readonly StraightCard[],
): number {
  if (routes.length === 0) return 0;
  const ends = collectEnds(routes, cards);
  // Якоря по граням: чтобы не поставить два в одну точку.
  const byFace = new Map<string, EndRef[]>();
  for (const end of ends) {
    const key = `${end.card.id}|${end.side}`;
    const list = byFace.get(key) ?? [];
    list.push(end);
    byFace.set(key, list);
  }
  const obstacles: Rect[] = cards.map((c) => ({
    x: c.x - CLEARANCE,
    y: c.y - CLEARANCE,
    width: c.width + CLEARANCE * 2,
    height: c.height + CLEARANCE * 2,
  }));

  const index = new SegmentIndex(routes);
  let straightened = 0;
  for (const route of routes) {
    if (route.shape !== "elbow" || route.via?.length) continue;
    const pts = route.points;
    if (pts.length < 3) continue;
    const a = ends.find((e) => e.route === route && e.index === 0);
    const b = ends.find((e) => e.route === route && e.index === pts.length - 1);
    if (!a || !b || !facing(a.side, b.side)) continue;
    const horizontalAxis = a.side === "top" || a.side === "bottom";
    if (horizontalAxis !== (b.side === "top" || b.side === "bottom")) continue;

    const ra = usable(a.card, horizontalAxis);
    const rb = usable(b.card, horizontalAxis);
    const lo = Math.max(ra.lo, rb.lo);
    const hi = Math.min(ra.hi, rb.hi);
    if (hi - lo < 1) continue;

    // «Смещение одного якоря» в приоритете: сначала координата одного конца,
    // затем другого, и только потом середина.
    const candidates = [a.along, b.along, (a.along + b.along) / 2];
    const faceFree = (end: EndRef, value: number): boolean =>
      (byFace.get(`${end.card.id}|${end.side}`) ?? []).every(
        (other) => other === end || Math.abs(other.along - value) >= ANCHOR_GAP - 0.01,
      );

    const parallelClashHere = (p: StraightPt, q: StraightPt): boolean =>
      index.clash(route.id, p, q, ANCHOR_GAP - 4, 20);

    const target = candidates
      .map((c) => clamp(c, lo, hi))
      .find((c) => faceFree(a, c) && faceFree(b, c));
    if (target === undefined) continue;
    if (Math.abs(a.along - target) < 0.4 && Math.abs(b.along - target) < 0.4) continue;

    const start: StraightPt = horizontalAxis
      ? { x: target, y: pts[0].y }
      : { x: pts[0].x, y: target };
    const finish: StraightPt = horizontalAxis
      ? { x: target, y: pts[pts.length - 1].y }
      : { x: pts[pts.length - 1].x, y: target };
    if (Math.abs(
      horizontalAxis ? start.y - finish.y : start.x - finish.x,
    ) < MIN_SPAN) continue;
    // Прямая не должна резать чужие карточки.
    const foreign = obstacles.filter((_o, i) => {
      const card = cards[i];
      return card.id !== a.card.id && card.id !== b.card.id;
    });
    if (blocked(start, finish, foreign)) continue;
    // Прямая не должна лечь параллельно чужой линии вплотную (визуальная «каша»).
    if (parallelClashHere(start, finish)) continue;

    pts.length = 0;
    pts.push(start, finish);
    index.replace(route.id, pts);
    a.along = target;
    b.along = target;
    straightened += 1;
  }
  return straightened;
}

/**
 * Баланс сегментов Z-ломаной: полка в середине перпендикулярного пролёта,
 * чтобы длины сегментов были максимально близки друг к другу.
 * Возвращает число изменённых.
 */
export function balanceDoglegs(
  routes: readonly StraightRoute[],
  cards: readonly StraightCard[],
): number {
  const obstacles: Rect[] = cards.map((c) => ({
    x: c.x - CLEARANCE,
    y: c.y - CLEARANCE,
    width: c.width + CLEARANCE * 2,
    height: c.height + CLEARANCE * 2,
  }));
  const index = new SegmentIndex(routes);
  let changed = 0;
  for (const route of routes) {
    if (route.shape !== "elbow" || route.via?.length) continue;
    const pts = route.points;
    if (pts.length !== 4) continue;
    const [p0, p1, p2, p3] = pts;
    const verticalFirst = Math.abs(p0.x - p1.x) < EPS && Math.abs(p1.y - p2.y) < EPS;
    const horizontalFirst = Math.abs(p0.y - p1.y) < EPS && Math.abs(p1.x - p2.x) < EPS;
    if (!verticalFirst && !horizontalFirst) continue;
    const lenA = Math.hypot(p1.x - p0.x, p1.y - p0.y);
    const lenB = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    const lenC = Math.hypot(p3.x - p2.x, p3.y - p2.y);
    if (lenA + lenB + lenC < MIN_SPAN * 2) continue;
    // Уже близки (разброс ≤ 1.5×) — не трогаем.
    const mx = Math.max(lenA, lenB, lenC);
    const mn = Math.max(1, Math.min(lenA, lenB, lenC));
    if (mx / mn < 1.5) continue;
    const axis = verticalFirst ? "y" : "x";
    const mid = axis === "y" ? (p0.y + p3.y) / 2 : (p0.x + p3.x) / 2;
    const next: StraightPt[] = verticalFirst
      ? [
          { x: p0.x, y: p0.y },
          { x: p0.x, y: mid },
          { x: p3.x, y: mid },
          { x: p3.x, y: p3.y },
        ]
      : [
          { x: p0.x, y: p0.y },
          { x: mid, y: p0.y },
          { x: mid, y: p3.y },
          { x: p3.x, y: p3.y },
        ];
    // Первый сегмент не короче стрелки, и полка не должна лезть в карточки.
    const first = Math.abs(verticalFirst ? next[1].y - next[0].y : next[1].x - next[0].x);
    if (first < ANCHOR_GAP) continue;
    const seg1: [StraightPt, StraightPt] = [next[1], next[2]];
    void seg1;
    // Свои карточки (начало/конец) не считаем препятствием: пятачок идёт по кромке.
    const foreign = obstacles.filter((_o, i) => {
      const card = cards[i];
      return card.id !== route.fromId && card.id !== route.toId;
    });
    let cuts = false;
    for (let i = 0; i + 1 < next.length; i += 1) {
      if (blocked(next[i], next[i + 1], foreign)) {
        cuts = true;
        break;
      }
    }
    if (cuts) continue;
    // Полка не должна лечь на чужую линию: маршрутизатор развёл связи по
    // эшелонам, а «середина пролёта» у многих связей одна и та же (все полки
    // слипаются в одну линию — это и были тысячи наложений).
    if (index.clash(route.id, next[1], next[2], ANCHOR_GAP - 6, 12)) continue;
    if (index.clash(route.id, next[0], next[1], ANCHOR_GAP - 6, 12)) continue;
    if (index.clash(route.id, next[2], next[3], ANCHOR_GAP - 6, 12)) continue;
    // Полка не должна совпасть с прежней (иначе нет смысла).
    if (Math.abs(next[1].y - p1.y) < 1 && Math.abs(next[1].x - p1.x) < 1) continue;
    pts.length = 0;
    pts.push(...next);
    index.replace(route.id, pts);
    changed += 1;
  }
  return changed;
}

/**
 * Склеить коллинеарные пробеги: зигзаг вида 597→617→610→624 по одной оси
 * становится одним отрезком 597→624 (иначе «слишком много изгибов»).
 */
export function collapseRuns(routes: readonly StraightRoute[]): number {
  let changed = 0;
  for (const route of routes) {
    if (route.via?.length) continue;
    const pts = route.points;
    if (pts.length < 3) continue;
    const out: StraightPt[] = [pts[0]];
    let i = 1;
    while (i < pts.length) {
      const start = out[out.length - 1];
      const vertical = Math.abs(pts[i].x - start.x) < EPS;
      const horizontal = Math.abs(pts[i].y - start.y) < EPS;
      if (!vertical && !horizontal) {
        out.push(pts[i]);
        i += 1;
        continue;
      }
      let j = i;
      while (
        j < pts.length &&
        (vertical ? Math.abs(pts[j].x - start.x) < EPS : Math.abs(pts[j].y - start.y) < EPS)
      ) {
        j += 1;
      }
      out.push(pts[j - 1]);
      i = j;
    }
    if (out.length === pts.length && out.every((p, k) => p.x === pts[k].x && p.y === pts[k].y)) {
      continue;
    }
    pts.length = 0;
    pts.push(...out);
    changed += 1;
  }
  return changed;
}
