/**
 * Разведение трасс связей: порты на одной кромке и параллельные секции
 * не должны слипаться. Общая «шина» подчинения от одного родителя к детям
 * сохраняется — это язык оргсхемы; сдвигаем чужие полки и влияния.
 */

import { geometryPath, splinePath, type LinkShape } from "./link";
import type { Pt } from "./ortho";

export interface LaneCard {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LaneRoute {
  points: Pt[];
  shape: LinkShape;
  kind: string;
  fromId: string;
  toId: string;
}

const EPS = 0.6;
const CONTACT_GAP = 14;
const LANE_GAP = 10;
const SHELF_BORDER = 10;
const MIN_SPAN = 8;

function rangesOverlap(a0: number, a1: number, b0: number, b1: number, pad = 2): boolean {
  return a1 > b0 + pad && a0 < b1 - pad;
}

function isOrthogonal(points: readonly Pt[]): boolean {
  if (points.length < 2) return false;
  for (let i = 0; i < points.length - 1; i += 1) {
    const dx = Math.abs(points[i + 1].x - points[i].x);
    const dy = Math.abs(points[i + 1].y - points[i].y);
    if (dx > EPS && dy > EPS) return false;
  }
  return true;
}

type Side = "top" | "bottom" | "left" | "right";

function sideOf(card: LaneCard, p: Pt): Side | null {
  const onX = p.x >= card.x - EPS && p.x <= card.x + card.width + EPS;
  const onY = p.y >= card.y - EPS && p.y <= card.y + card.height + EPS;
  if (onX && Math.abs(p.y - card.y) < 1.2) return "top";
  if (onX && Math.abs(p.y - (card.y + card.height)) < 1.2) return "bottom";
  if (onY && Math.abs(p.x - card.x) < 1.2) return "left";
  if (onY && Math.abs(p.x - (card.x + card.width)) < 1.2) return "right";
  return null;
}

interface EndRef {
  route: LaneRoute;
  index: number;
  card: LaneCard;
  side: Side;
}

/**
 * Точки входа на одной грани карточки разносим по кромке —
 * иначе стрелки сливаются в одну.
 */
export function spreadContacts(routes: readonly LaneRoute[], cards: readonly LaneCard[]): void {
  const ends: EndRef[] = [];
  for (const route of routes) {
    if (route.points.length < 2) continue;
    for (const index of [0, route.points.length - 1]) {
      const p = route.points[index];
      for (const card of cards) {
        const side = sideOf(card, p);
        if (!side) continue;
        ends.push({ route, index, card, side });
        break;
      }
    }
  }
  const groups = new Map<string, EndRef[]>();
  for (const end of ends) {
    const key = `${end.card.id}|${end.side}`;
    const list = groups.get(key) ?? [];
    list.push(end);
    groups.set(key, list);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const card = group[0].card;
    const horizontal = group[0].side === "top" || group[0].side === "bottom";
    const inset = Math.min(12, Math.max(4, (horizontal ? card.width : card.height) * 0.16));
    const lo = (horizontal ? card.x : card.y) + inset;
    const hi = (horizontal ? card.x + card.width : card.y + card.height) - inset;
    const sorted = [...group].sort((a, b) => {
      const pa = a.route.points[a.index];
      const pb = b.route.points[b.index];
      return horizontal ? pa.x - pb.x : pa.y - pb.y;
    });
    const step = Math.max(8, Math.min(CONTACT_GAP, (hi - lo) / Math.max(1, sorted.length - 1)));
    const span = step * (sorted.length - 1);
    const average =
      sorted.reduce((sum, end) => {
        const p = end.route.points[end.index];
        return sum + (horizontal ? p.x : p.y);
      }, 0) / sorted.length;
    let cursor = Math.min(hi - span, Math.max(lo, average - span / 2));
    for (const end of sorted) {
      const point = end.route.points[end.index];
      const next = Math.min(hi, Math.max(lo, cursor));
      const neighbour =
        end.index === 0 ? end.route.points[1] : end.route.points[end.route.points.length - 2];
      if (horizontal) {
        if (neighbour && Math.abs(neighbour.x - point.x) < EPS) neighbour.x = next;
        point.x = next;
      } else {
        if (neighbour && Math.abs(neighbour.y - point.y) < EPS) neighbour.y = next;
        point.y = next;
      }
      cursor += step;
    }
  }
}

interface Shelf {
  route: LaneRoute;
  index: number;
  locked: boolean;
}

function collectShelves(routes: readonly LaneRoute[]): Shelf[] {
  const out: Shelf[] = [];
  for (const route of routes) {
    if (!isOrthogonal(route.points)) continue;
    for (let index = 1; index < route.points.length - 2; index += 1) {
      const a = route.points[index];
      const b = route.points[index + 1];
      if (Math.abs(a.y - b.y) > EPS || Math.abs(a.x - b.x) < MIN_SPAN) continue;
      out.push({ route, index, locked: false });
    }
  }
  return out;
}

function hitsCard(y: number, x0: number, x1: number, cards: readonly LaneCard[]): boolean {
  return cards.some(
    (box) =>
      rangesOverlap(x0, x1, box.x, box.x + box.width) &&
      y > box.y - SHELF_BORDER &&
      y < box.y + box.height + SHELF_BORDER,
  );
}

function stubBlocked(
  x: number,
  y0: number,
  y1: number,
  cards: readonly LaneCard[],
): boolean {
  const lo = Math.min(y0, y1);
  const hi = Math.max(y0, y1);
  return cards.some(
    (box) => x > box.x + 0.5 && x < box.x + box.width - 0.5 && hi > box.y + 0.5 && lo < box.y + box.height - 0.5,
  );
}

/**
 * Горизонтальные полки: шина подчинения одного родителя остаётся общей,
 * остальные полки (влияния, чужие отчёты) уходим с занятых уровней.
 */
export function separateHorizontals(routes: readonly LaneRoute[], cards: readonly LaneCard[]): void {
  const shelves = collectShelves(routes);
  if (shelves.length === 0) return;

  // Общая шина: все горизонтали reports от одного fromId → одна y.
  const byParent = new Map<string, Shelf[]>();
  for (const shelf of shelves) {
    if (shelf.route.kind !== "reports") continue;
    const list = byParent.get(shelf.route.fromId) ?? [];
    list.push(shelf);
    byParent.set(shelf.route.fromId, list);
  }
  const taken: { y: number; x0: number; x1: number }[] = [];
  for (const group of byParent.values()) {
    const ys = group.map((s) => s.route.points[s.index].y);
    const mid = ys.slice().sort((a, b) => a - b)[Math.floor(ys.length / 2)];
    let x0 = Infinity;
    let x1 = -Infinity;
    for (const shelf of group) {
      const a = shelf.route.points[shelf.index];
      const b = shelf.route.points[shelf.index + 1];
      a.y = mid;
      b.y = mid;
      shelf.locked = true;
      x0 = Math.min(x0, a.x, b.x);
      x1 = Math.max(x1, a.x, b.x);
    }
    taken.push({ y: mid, x0, x1 });
  }

  const movable = shelves
    .filter((s) => !s.locked)
    .sort((a, b) => {
      // Сначала влияния — они чаще лежат на чужой шине.
      const ka = a.route.kind === "influence" ? 0 : 1;
      const kb = b.route.kind === "influence" ? 0 : 1;
      if (ka !== kb) return ka - kb;
      return a.route.points[a.index].y - b.route.points[b.index].y;
    });

  for (const shelf of movable) {
    const points = shelf.route.points;
    const index = shelf.index;
    const a = points[index];
    const b = points[index + 1];
    const x0 = Math.min(a.x, b.x);
    const x1 = Math.max(a.x, b.x);
    const crowded = (y: number): boolean => {
      if (hitsCard(y, x0, x1, cards)) return true;
      if (taken.some((t) => Math.abs(t.y - y) < LANE_GAP && rangesOverlap(x0, x1, t.x0, t.x1))) {
        return true;
      }
      if (index > 0 && stubBlocked(a.x, points[index - 1].y, y, cards)) return true;
      if (
        index + 1 < points.length - 1 &&
        stubBlocked(b.x, y, points[index + 2].y, cards) &&
        !stubBlocked(b.x, a.y, points[index + 2].y, cards)
      ) {
        return true;
      }
      return false;
    };
    let next = a.y;
    if (crowded(next)) {
      let found = false;
      for (let step = LANE_GAP; step <= 480; step += LANE_GAP) {
        if (!crowded(a.y + step)) {
          next = a.y + step;
          found = true;
          break;
        }
        if (!crowded(a.y - step)) {
          next = a.y - step;
          found = true;
          break;
        }
      }
      if (!found) {
        taken.push({ y: a.y, x0, x1 });
        continue;
      }
    }
    a.y = next;
    b.y = next;
    taken.push({ y: next, x0, x1 });
  }
}

interface Vert {
  route: LaneRoute;
  index: number;
}

/**
 * Вертикальные секции, лежащие друг на друге, разводим по X —
 * кроме коротких «пятачков» у кромки карточки.
 */
export function separateVerticals(routes: readonly LaneRoute[], cards: readonly LaneCard[]): void {
  const segments: Vert[] = [];
  for (const route of routes) {
    if (!isOrthogonal(route.points)) continue;
    for (let index = 0; index < route.points.length - 1; index += 1) {
      const a = route.points[index];
      const b = route.points[index + 1];
      if (Math.abs(a.x - b.x) > EPS || Math.abs(a.y - b.y) < MIN_SPAN) continue;
      // Концевые пятачки у карточки не трогаем — их уже развёл spreadContacts.
      if (index === 0 || index === route.points.length - 2) continue;
      segments.push({ route, index });
    }
  }
  const placed: { x: number; y0: number; y1: number }[] = [];
  // Зафиксируем вертикали шин подчинения как занятые, чтобы влияния не легли поверх.
  for (const route of routes) {
    if (route.kind !== "reports" || !isOrthogonal(route.points)) continue;
    for (let index = 0; index < route.points.length - 1; index += 1) {
      const a = route.points[index];
      const b = route.points[index + 1];
      if (Math.abs(a.x - b.x) > EPS) continue;
      placed.push({ x: a.x, y0: Math.min(a.y, b.y), y1: Math.max(a.y, b.y) });
    }
  }
  const crossesCard = (x: number, y0: number, y1: number): boolean =>
    cards.some(
      (box) =>
        x > box.x + 0.5 &&
        x < box.x + box.width - 0.5 &&
        y1 > box.y + 0.5 &&
        y0 < box.y + box.height - 0.5,
    );
  const movable = segments.filter((s) => s.route.kind !== "reports");
  for (const segment of movable) {
    const a = segment.route.points[segment.index];
    const b = segment.route.points[segment.index + 1];
    const y0 = Math.min(a.y, b.y);
    const y1 = Math.max(a.y, b.y);
    const candidates = [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5].map((step) => a.x + step * LANE_GAP);
    const shelfCrosses = (x: number): boolean => {
      const prev = segment.index > 0 ? segment.route.points[segment.index - 1] : undefined;
      const next = segment.route.points[segment.index + 2];
      const spans = [
        prev ? { y: a.y, x0: Math.min(prev.x, x), x1: Math.max(prev.x, x) } : undefined,
        next ? { y: b.y, x0: Math.min(next.x, x), x1: Math.max(next.x, x) } : undefined,
      ];
      return spans.some(
        (span) =>
          span !== undefined &&
          cards.some(
            (box) =>
              span.y > box.y + 0.5 &&
              span.y < box.y + box.height - 0.5 &&
              span.x1 > box.x + 0.5 &&
              span.x0 < box.x + box.width - 0.5,
          ),
      );
    };
    const next = candidates.find((x) => {
      if (placed.some((item) => Math.abs(item.x - x) < LANE_GAP && y1 > item.y0 + 2 && y0 < item.y1 - 2)) {
        return false;
      }
      if (crossesCard(x, y0, y1) || shelfCrosses(x)) return false;
      return true;
    });
    if (next === undefined) {
      placed.push({ x: a.x, y0, y1 });
      continue;
    }
    a.x = next;
    b.x = next;
    placed.push({ x: next, y0, y1 });
  }
}

/** Сжать коллинеарные точки после сдвигов полок. */
export function compressLane(points: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - p.x) < EPS && Math.abs(last.y - p.y) < EPS) continue;
    out.push({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
  }
  let changed = true;
  while (changed && out.length > 2) {
    changed = false;
    for (let i = 1; i < out.length - 1; i += 1) {
      const a = out[i - 1];
      const b = out[i];
      const c = out[i + 1];
      const sameX = Math.abs(a.x - b.x) < EPS && Math.abs(b.x - c.x) < EPS;
      const sameY = Math.abs(a.y - b.y) < EPS && Math.abs(b.y - c.y) < EPS;
      if (sameX || sameY) {
        out.splice(i, 1);
        changed = true;
        break;
      }
    }
  }
  return out;
}

/**
 * Полный проход разведения: порты → горизонтали → вертикали.
 * Мутирует `points` у маршрутов; вызывающий обновляет SVG-путь.
 */
export function separateLinkLanes(routes: LaneRoute[], cards: readonly LaneCard[]): void {
  if (routes.length < 2) return;
  spreadContacts(routes, cards);
  separateHorizontals(routes, cards);
  separateVerticals(routes, cards);
  for (const route of routes) {
    if (!isOrthogonal(route.points)) continue;
    const next = compressLane(route.points);
    route.points.length = 0;
    route.points.push(...next);
  }
}

/** Обновить path/from/to/mid после правки точек. */
export function refreshRouteDrawing(
  route: {
    points: Pt[];
    shape: LinkShape;
    d: string;
    from: Pt;
    to: Pt;
    mid: Pt;
  },
  rounded: (points: readonly Pt[], radius: number) => string,
): void {
  const points = route.points;
  if (points.length === 0) return;
  route.from = { ...points[0] };
  route.to = { ...points[points.length - 1] };
  const anchor = points[Math.floor((points.length - 1) / 2)] ?? points[0];
  route.mid = { x: Math.round(anchor.x * 10) / 10, y: Math.round((anchor.y - 12) * 10) / 10 };
  if (route.shape === "elbow" || (route.shape === "curve" && isOrthogonal(points))) {
    route.d = rounded(points, 14);
  } else if (route.shape === "straight") {
    route.d = geometryPath({ points, from: route.from, to: route.to }, "straight");
  } else {
    // Плотные сэмплы Безье снова сглаживаем сплайном — как при первой отрисовке.
    route.d = splinePath(points);
  }
}
