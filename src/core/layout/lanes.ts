/**
 * Разведение трасс связей: порты на одной кромке и параллельные секции
 * не должны слипаться. Общая «шина» подчинения от одного родителя к детям
 * сохраняется — это язык оргсхемы; сдвигаем чужие полки и влияния.
 */

import { cornerInset, geometryPath, splinePath, type LinkShape } from "./link";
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
  /** Id связи документа — для пропуска libavoid-трасс. */
  id?: string;
  /** Ручные изгибы: полки через них не сдвигаем. */
  via?: readonly Pt[];
}

const EPS = 0.6;
/** Минимальный зазор между якорями (even slots обычно шире). */
const CONTACT_GAP = 16;
/** Разнос параллельных полок (channel distribution). */
const LANE_GAP = 18;
const SHELF_BORDER = 10;
const MIN_SPAN = 8;
/** Если якорь ближе к углу — считаем его «угловым» и отодвигаем. */
const CORNER_NEAR = 14;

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

/**
 * Сторона кромки для точки. У угла смотрим на направление соседнего сегмента,
 * чтобы не приписать «верх» точке, которая пришла слева.
 */
function sideOf(card: LaneCard, p: Pt, toward?: Pt): Side | null {
  const onX = p.x >= card.x - EPS && p.x <= card.x + card.width + EPS;
  const onY = p.y >= card.y - EPS && p.y <= card.y + card.height + EPS;
  const top = onX && Math.abs(p.y - card.y) < 1.2;
  const bottom = onX && Math.abs(p.y - (card.y + card.height)) < 1.2;
  const left = onY && Math.abs(p.x - card.x) < 1.2;
  const right = onY && Math.abs(p.x - (card.x + card.width)) < 1.2;
  const hits = [
    top ? ("top" as const) : null,
    bottom ? ("bottom" as const) : null,
    left ? ("left" as const) : null,
    right ? ("right" as const) : null,
  ].filter((s): s is Side => s !== null);
  if (hits.length === 0) return null;
  if (hits.length === 1 || !toward) return hits[0];
  const dx = toward.x - p.x;
  const dy = toward.y - p.y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? (right ? "right" : hits[0]) : left ? "left" : hits[0];
  return dy >= 0 ? (bottom ? "bottom" : hits[0]) : top ? "top" : hits[0];
}

interface EndRef {
  route: LaneRoute;
  index: number;
  card: LaneCard;
  side: Side;
}

function collectEnds(routes: readonly LaneRoute[], cards: readonly LaneCard[]): EndRef[] {
  const ends: EndRef[] = [];
  for (const route of routes) {
    if (route.points.length < 2) continue;
    for (const index of [0, route.points.length - 1]) {
      const p = route.points[index];
      const neighbor = index === 0 ? route.points[1] : route.points[route.points.length - 2];
      for (const card of cards) {
        const side = sideOf(card, p, neighbor);
        if (!side) continue;
        ends.push({ route, index, card, side });
        break;
      }
    }
  }
  return ends;
}

function writePort(end: EndRef, next: number, horizontal: boolean, _cards: readonly LaneCard[] = []): void {
  const point = end.route.points[end.index];
  const neighbour =
    end.index === 0 ? end.route.points[1] : end.route.points[end.route.points.length - 2];
  const old = horizontal ? point.x : point.y;
  if (horizontal) point.x = next;
  else point.y = next;
  if (!neighbour) return;
  const aligned = horizontal
    ? Math.abs(neighbour.x - old) < EPS
    : Math.abs(neighbour.y - old) < EPS;
  if (!aligned) return;
  // Другой конец связи — на чужой карточке: не тянем, иначе ломаем её even-slots.
  const otherIndex = end.index === 0 ? end.route.points.length - 1 : 0;
  if (neighbour === end.route.points[otherIndex]) return;
  // Промежуточный stub того же пятачка — держим общий x/y.
  if (horizontal) neighbour.x = next;
  else neighbour.y = next;
}

/**
 * Даже одиночный якорь не должен сидеть в углу: отодвигаем внутрь стороны.
 */
export function nudgeOffCorners(routes: readonly LaneRoute[], cards: readonly LaneCard[]): void {
  for (const end of collectEnds(routes, cards)) {
    const card = end.card;
    const horizontal = end.side === "top" || end.side === "bottom";
    const inset = cornerInset(horizontal ? card.width : card.height);
    const lo = (horizontal ? card.x : card.y) + inset;
    const hi = (horizontal ? card.x + card.width : card.y + card.height) - inset;
    if (hi <= lo) continue;
    const point = end.route.points[end.index];
    const value = horizontal ? point.x : point.y;
    // Якорь не ближе 16 px к углу карточки (инвариант lanes-тестов).
    const edgeLo = (horizontal ? card.x : card.y) + 16;
    const edgeHi = (horizontal ? card.x + card.width : card.y + card.height) - 16;
    const nearLo = Math.abs(value - (horizontal ? card.x : card.y)) < CORNER_NEAR;
    const nearHi =
      Math.abs(value - (horizontal ? card.x + card.width : card.y + card.height)) < CORNER_NEAR;
    if (!nearLo && !nearHi && value >= edgeLo && value <= edgeHi) continue;
    writePort(end, clamp(value, Math.max(lo, edgeLo), Math.min(hi, edgeHi)), horizontal, cards);
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

/**
 * Коридор Y между якорями встречных граней (низ→верх / верх→низ).
 * Same-side U (оба низа) — null: полка снаружи, зажим не нужен.
 */
function portCorridorY(points: readonly Pt[]): { lo: number; hi: number } | null {
  if (points.length < 2) return null;
  const y0 = points[0].y;
  const y1 = points[points.length - 1].y;
  const lo = Math.min(y0, y1);
  const hi = Math.max(y0, y1);
  if (hi - lo < 20) return null;
  return { lo: lo + 4, hi: hi - 4 };
}

/**
 * Якоря на одной грани — равномерно i/(n+1)
 * (Simple Pipeline for Orthogonal Graph Drawing, arXiv:2309.01671).
 * Если уже even и с зазором — не трогаем (порты зафиксированы до роутинга).
 */
export function spreadContacts(routes: readonly LaneRoute[], cards: readonly LaneCard[]): void {
  const ends = collectEnds(routes, cards);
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
    const inset = cornerInset(horizontal ? card.width : card.height);
    const lo = (horizontal ? card.x : card.y) + inset;
    const hi = (horizontal ? card.x + card.width : card.y + card.height) - inset;
    if (hi <= lo) continue;
    const sorted = [...group].sort((a, b) => {
      const pa = a.route.points[a.index];
      const pb = b.route.points[b.index];
      return horizontal ? pa.x - pb.x : pa.y - pb.y;
    });
    // Только при слипании — иначе ручной along после драга сбросится в even-slot.
    let collided = false;
    for (let i = 1; i < sorted.length; i += 1) {
      const a = sorted[i - 1].route.points[sorted[i - 1].index];
      const b = sorted[i].route.points[sorted[i].index];
      const gap = horizontal ? Math.abs(b.x - a.x) : Math.abs(b.y - a.y);
      if (gap < CONTACT_GAP - 0.6) {
        collided = true;
        break;
      }
    }
    if (!collided) continue;
    // Минимальный раздвиг от текущих позиций: якорь не должен уезжать от
    // «своего» места (прямая связь важнее равномерных слотов).
    // Углы: якорь не ближе 16 px от кромки (стрелка не липнет к углу).
    const edgeLo = (horizontal ? card.x : card.y) + 16;
    const edgeHi = (horizontal ? card.x + card.width : card.y + card.height) - 16;
    const gl = Math.max(lo, Math.min(edgeLo, hi));
    const gh = Math.min(hi, Math.max(edgeHi, lo));
    const values = sorted.map((end) => {
      const p = end.route.points[end.index];
      return clamp(horizontal ? p.x : p.y, gl, gh);
    });
    for (let i = 1; i < values.length; i += 1) {
      const want = values[i - 1] + CONTACT_GAP;
      if (values[i] < want) values[i] = want;
    }
    for (let i = values.length - 2; i >= 0; i -= 1) {
      const want = values[i + 1] - CONTACT_GAP;
      if (values[i] > want) values[i] = want;
    }
    for (let i = 0; i < sorted.length; i += 1) {
      writePort(sorted[i], clamp(values[i], gl, gh), horizontal, cards);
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

/** Полка не должна лежать на верхней/нижней границе рамки команды. */
function hitsFrameHBorder(
  y: number,
  x0: number,
  x1: number,
  frames: readonly LaneCard[],
): boolean {
  return frames.some((f) => {
    if (!rangesOverlap(x0, x1, f.x, f.x + f.width)) return false;
    return Math.abs(y - f.y) < SHELF_BORDER || Math.abs(y - (f.y + f.height)) < SHELF_BORDER;
  });
}

/** Вертикаль не должна лежать на левой/правой границе рамки команды. */
function hitsFrameVBorder(
  x: number,
  y0: number,
  y1: number,
  frames: readonly LaneCard[],
): boolean {
  return frames.some((f) => {
    if (!(y1 > f.y + 0.5 && y0 < f.y + f.height - 0.5)) return false;
    return Math.abs(x - f.x) < SHELF_BORDER || Math.abs(x - (f.x + f.width)) < SHELF_BORDER;
  });
}

function shelfBlocked(
  y: number,
  x0: number,
  x1: number,
  cards: readonly LaneCard[],
  frames: readonly LaneCard[],
): boolean {
  return hitsCard(y, x0, x1, cards) || hitsFrameHBorder(y, x0, x1, frames);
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
 * Полки не кладём на тело карточки и на границы рамок команд.
 */
export function separateHorizontals(
  routes: readonly LaneRoute[],
  cards: readonly LaneCard[],
  frames: readonly LaneCard[] = [],
): void {
  const shelves = collectShelves(routes);
  if (shelves.length === 0) return;

  const taken: { y: number; x0: number; x1: number }[] = [];

  // Полки с ручным via: y фиксируем, иначе изгиб «уедет» с опорной точки.
  for (const shelf of shelves) {
    const vias = shelf.route.via ?? [];
    if (vias.length === 0) continue;
    const a = shelf.route.points[shelf.index];
    const b = shelf.route.points[shelf.index + 1];
    const x0 = Math.min(a.x, b.x);
    const x1 = Math.max(a.x, b.x);
    const hit = vias.some((v) => {
      if (Math.abs(v.y - a.y) < 1.5 && v.x >= x0 - 1 && v.x <= x1 + 1) return true;
      return (
        (Math.abs(v.x - a.x) < 1 && Math.abs(v.y - a.y) < 1) ||
        (Math.abs(v.x - b.x) < 1 && Math.abs(v.y - b.y) < 1)
      );
    });
    if (!hit) continue;
    // Вернуть полку на y ближайшего via, если A* чуть сдвинул.
    const viaY = vias.find((v) => Math.abs(v.x - a.x) < 1 || Math.abs(v.x - b.x) < 1 || (v.x >= x0 - 1 && v.x <= x1 + 1))?.y;
    if (viaY !== undefined && Math.abs(viaY - a.y) < 80) {
      a.y = viaY;
      b.y = viaY;
    }
    shelf.locked = true;
    taken.push({ y: a.y, x0, x1 });
  }

  // Полки одного родителя заранее разводим по Y — без общей «слипшейся» шины.
  const byParent = new Map<string, Shelf[]>();
  for (const shelf of shelves) {
    if (shelf.locked || shelf.route.kind !== "reports") continue;
    const first = shelves
      .filter((s) => s.route === shelf.route && !s.locked)
      .sort((a, b) => a.index - b.index)[0];
    if (first !== shelf) continue;
    const list = byParent.get(shelf.route.fromId) ?? [];
    list.push(shelf);
    byParent.set(shelf.route.fromId, list);
  }
  for (const group of byParent.values()) {
    if (group.length < 2) continue;
    const sorted = [...group].sort((a, b) => {
      const ax = (a.route.points[a.index].x + a.route.points[a.index + 1].x) / 2;
      const bx = (b.route.points[b.index].x + b.route.points[b.index + 1].x) / 2;
      return ax - bx;
    });
    const base = sorted.reduce((s, sh) => s + sh.route.points[sh.index].y, 0) / sorted.length;
    const span = LANE_GAP * (sorted.length - 1);
    let y = base - span / 2;
    for (const shelf of sorted) {
      const points = shelf.route.points;
      const a = points[shelf.index];
      const b = points[shelf.index + 1];
      const x0 = Math.min(a.x, b.x);
      const x1 = Math.max(a.x, b.x);
      const prev = shelf.index > 0 ? points[shelf.index - 1] : undefined;
      // Пятачок должен остаться снаружи карточки: полка — в сторону исходного stub.
      const outward = prev ? Math.sign(a.y - prev.y) || 1 : 1;
      // Коридор между якорями: иначе поиск «вниз» уводит полку за детей (петля вокруг).
      const band = portCorridorY(points);
      const free = (cand: number): boolean => {
        if (band && (cand < band.lo || cand > band.hi)) return false;
        if (shelfBlocked(cand, x0, x1, cards, frames)) return false;
        if (taken.some((t) => Math.abs(t.y - cand) < LANE_GAP && rangesOverlap(x0, x1, t.x0, t.x1))) {
          return false;
        }
        if (prev && stubBlocked(prev.x, prev.y, cand, cards)) return false;
        // Не разворачиваем пятачок внутрь карточки.
        if (prev && outward !== 0 && Math.sign(cand - prev.y) === -outward) return false;
        return true;
      };
      const seed = band ? clamp(y, band.lo, band.hi) : y;
      // Не уводим полку в карточку, на границу команды и на уже занятый уровень.
      let place = seed;
      if (!free(place)) {
        let ok = false;
        const maxStep = band ? Math.max(band.hi - band.lo, LANE_GAP) : 240;
        // Сначала в сторону stub, потом в противоположную — только внутри коридора.
        for (const dir of [outward, -outward]) {
          for (let step = LANE_GAP; step <= maxStep; step += LANE_GAP) {
            const cand = seed + dir * step;
            if (free(cand)) {
              place = cand;
              ok = true;
              break;
            }
          }
          if (ok) break;
        }
        // Лучше полка на рамке команды, чем обход через низ вокруг карты.
        if (!ok) place = seed;
      }
      a.y = place;
      b.y = place;
      // Якорь на карточке (points[0] / last) не трогаем — только полка и стык пятачка.
      shelf.locked = true;
      taken.push({ y: place, x0, x1 });
      y = band ? clamp(place + LANE_GAP, band.lo, band.hi) : place + LANE_GAP;
    }
  }

  // Одиночные полки подчинения тоже занимают уровень — влияния не должны лечь рядом.
  for (const shelf of shelves) {
    if (shelf.locked || shelf.route.kind !== "reports") continue;
    const a = shelf.route.points[shelf.index];
    const b = shelf.route.points[shelf.index + 1];
    shelf.locked = true;
    taken.push({ y: a.y, x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x) });
  }

  const movable = shelves
    .filter((s) => !s.locked)
    .sort((a, b) => {
      // Сначала влияния — уводим с полок подчинения.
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
    const band = portCorridorY(points);
    const crowded = (y: number): boolean => {
      if (band && (y < band.lo || y > band.hi)) return true;
      if (shelfBlocked(y, x0, x1, cards, frames)) return true;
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
    let next = band ? clamp(a.y, band.lo, band.hi) : a.y;
    if (crowded(next)) {
      let found = false;
      const maxStep = band ? Math.max(band.hi - band.lo, LANE_GAP) : 480;
      for (let step = LANE_GAP; step <= maxStep; step += LANE_GAP) {
        if (!crowded(next + step)) {
          next = next + step;
          found = true;
          break;
        }
        if (!crowded(next - step)) {
          next = next - step;
          found = true;
          break;
        }
      }
      // Нет свободного уровня в коридоре — оставляем зажатый next, без обхода снаружи.
      if (!found && !band) {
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
 * Не кладём вертикали на тело карточки и на боковые границы команд.
 */
export function separateVerticals(
  routes: readonly LaneRoute[],
  cards: readonly LaneCard[],
  frames: readonly LaneCard[] = [],
): void {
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
          (cards.some(
            (box) =>
              span.y > box.y + 0.5 &&
              span.y < box.y + box.height - 0.5 &&
              span.x1 > box.x + 0.5 &&
              span.x0 < box.x + box.width - 0.5,
          ) ||
            hitsFrameHBorder(span.y, span.x0, span.x1, frames)),
      );
    };
    const next = candidates.find((x) => {
      if (placed.some((item) => Math.abs(item.x - x) < LANE_GAP && y1 > item.y0 + 2 && y0 < item.y1 - 2)) {
        return false;
      }
      if (crossesCard(x, y0, y1) || hitsFrameVBorder(x, y0, y1, frames) || shelfCrosses(x)) {
        return false;
      }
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
      if (!sameX && !sameY) continue;
      const between = sameX
        ? b.y > Math.min(a.y, c.y) + EPS && b.y < Math.max(a.y, c.y) - EPS
        : b.x > Math.min(a.x, c.x) + EPS && b.x < Math.max(a.x, c.x) - EPS;
      if (!between) continue;
      out.splice(i, 1);
      changed = true;
      break;
    }
  }
  return out;
}

/**
 * Вернуть концы на кромку карточки: полки двигают стыки, якорь должен
 * остаться на perimeter (иначе «висит» в воздухе и визуально совпадает).
 */
function pinEndsToCards(routes: readonly LaneRoute[], cards: readonly LaneCard[]): void {
  for (const end of collectEnds(routes, cards)) {
    const card = end.card;
    const point = end.route.points[end.index];
    const neighbour =
      end.index === 0 ? end.route.points[1] : end.route.points[end.route.points.length - 2];
    switch (end.side) {
      case "top":
        point.y = card.y;
        break;
      case "bottom":
        point.y = card.y + card.height;
        break;
      case "left":
        point.x = card.x;
        break;
      case "right":
        point.x = card.x + card.width;
        break;
    }
    // Держим ортогональность пятачка: сосед делит x (верх/низ) или y (бока).
    if (!neighbour) continue;
    if (end.side === "top" || end.side === "bottom") {
      if (Math.abs(neighbour.x - point.x) < EPS || Math.abs(neighbour.y - point.y) < EPS) {
        // уже ось
      } else {
        neighbour.x = point.x;
      }
      if (end.side === "top" && neighbour.y > card.y - 1) neighbour.y = card.y - 1;
      if (end.side === "bottom" && neighbour.y < card.y + card.height + 1) {
        neighbour.y = card.y + card.height + 1;
      }
    } else {
      if (Math.abs(neighbour.x - point.x) >= EPS && Math.abs(neighbour.y - point.y) >= EPS) {
        neighbour.y = point.y;
      }
      if (end.side === "left" && neighbour.x > card.x - 1) neighbour.x = card.x - 1;
      if (end.side === "right" && neighbour.x < card.x + card.width + 1) {
        neighbour.x = card.x + card.width + 1;
      }
    }
  }
}

/**
 * Полный проход разведения: порты → горизонтали → вертикали.
 * Мутирует `points` у маршрутов; вызывающий обновляет SVG-путь.
 * `frames` — рамки команд: секции не должны лежать на их границах.
 */
export function separateLinkLanes(
  routes: LaneRoute[],
  cards: readonly LaneCard[],
  frames: readonly LaneCard[] = [],
  /**
   * Id связей из libavoid: якоря/полки уже разведены роутером.
   * Их не гоняем через separateHorizontals/Verticals (иначе снова зигзаги),
   * но участвуют в spreadContacts вместе с остальными.
   */
  libavoidIds: ReadonlySet<string> = new Set(),
): void {
  if (routes.length === 0) return;
  const isLib = (r: LaneRoute): boolean => Boolean(r.id && libavoidIds.has(r.id));
  const legacy = routes.filter((r) => !isLib(r));
  // Сначала отодвигаем от углов (в том числе одиночные), потом разводим соседей.
  nudgeOffCorners(routes, cards);
  if (routes.length >= 2) {
    spreadContacts(routes, cards);
    if (legacy.length) {
      separateHorizontals(legacy, cards, frames);
      separateVerticals(legacy, cards, frames);
      nudgeOffCorners(legacy, cards);
      spreadContacts(routes, cards);
    }
  }
  pinEndsToCards(routes, cards);
  nudgeOffCorners(routes, cards);
  for (const route of routes) {
    // Плотные сэмплы Безье почти вертикальны → isOrthogonal=true, compress
    // схлопывает дугу. Soft-ortho L/Z (мало точек) сжимаем как раньше.
    if (route.shape === "curve" && route.points.length > 6) continue;
    if (isLib(route)) continue;
    if (!isOrthogonal(route.points)) continue;
    const next = compressLane(route.points);
    route.points.length = 0;
    route.points.push(...next);
  }
  // После compress якоря снова на кромке и с зазором.
  pinEndsToCards(routes, cards);
  if (routes.length >= 2) spreadContacts(routes, cards);
  pinEndsToCards(routes, cards);
  // Even-slots на разных ширинах карточек разъезжают x — склеиваем вертикали.
  alignVerticalCorridors(legacy, cards);
  // Финальный зажим: якорь не должен вылезти за usable своей карточки.
  clampEndsToUsable(routes, cards);
  // После сдвига якорей (spread/clamp) восстанавливаем ортогональность.
  for (const route of routes) {
    if (route.shape === "curve" && route.points.length > 6) continue;
    if (!isOrthogonal(route.points) || route.points.some((p, i, arr) => {
      if (i === 0) return false;
      const a = arr[i - 1];
      return Math.abs(a.x - p.x) >= EPS && Math.abs(a.y - p.y) >= EPS;
    })) {
      const fixed = repairOrthogonal(route.points);
      route.points.length = 0;
      route.points.push(...fixed);
    }
  }
}

/** Разбить диагональные секции на L (после сдвига якорей). */
function repairOrthogonal(points: readonly Pt[]): Pt[] {
  if (points.length < 2) return points.map((p) => ({ x: p.x, y: p.y }));
  const out: Pt[] = [{ x: points[0].x, y: points[0].y }];
  for (let i = 1; i < points.length; i += 1) {
    const a = out[out.length - 1];
    const b = points[i];
    if (Math.abs(a.x - b.x) < EPS || Math.abs(a.y - b.y) < EPS) {
      out.push({ x: b.x, y: b.y });
      continue;
    }
    // Предпочитаем сначала шаг по нормали выхода (доля большего катета).
    const mid =
      Math.abs(a.x - b.x) >= Math.abs(a.y - b.y)
        ? { x: b.x, y: a.y }
        : { x: a.x, y: b.y };
    out.push(mid, { x: b.x, y: b.y });
  }
  return compressLane(out);
}

/** Зажать каждый конец в usable своей грани (без выталкивания чужого конца). */
function clampEndsToUsable(routes: readonly LaneRoute[], cards: readonly LaneCard[]): void {
  for (const end of collectEnds(routes, cards)) {
    const card = end.card;
    const horizontal = end.side === "top" || end.side === "bottom";
    const inset = cornerInset(horizontal ? card.width : card.height);
    // Якорь не ближе 16 px к углу карточки (инвариант lanes-тестов).
    const edgeLo = (horizontal ? card.x : card.y) + 16;
    const edgeHi = (horizontal ? card.x + card.width : card.y + card.height) - 16;
    const lo = Math.max((horizontal ? card.x : card.y) + inset, edgeLo);
    const hi = Math.min((horizontal ? card.x + card.width : card.y + card.height) - inset, edgeHi);
    if (hi < lo) continue;
    const point = end.route.points[end.index];
    const value = horizontal ? point.x : point.y;
    const next = clamp(value, lo, hi);
    if (Math.abs(next - value) < 0.01) continue;
    // Через writePort — иначе сдвиг якоря ломает ортогональность пятачка.
    writePort(end, next, horizontal, cards);
  }
}

/**
 * Короткие вертикальные влияния (релиз): один x на обоих концах.
 * Ломаные подчинения с обходом не трогаем — им разные x нужны для L/Z.
 */
function alignVerticalCorridors(routes: readonly LaneRoute[], cards: readonly LaneCard[]): void {
  const ends = collectEnds(routes, cards);
  const edgeBusy = new Map<string, number>();
  for (const end of ends) {
    const key = `${end.card.id}|${end.side}`;
    edgeBusy.set(key, (edgeBusy.get(key) ?? 0) + 1);
  }
  for (const route of routes) {
    if (route.kind === "reports") continue;
    if (route.points.length < 2) continue;
    const first = route.points[0];
    const last = route.points[route.points.length - 1];
    if (Math.abs(first.x - last.x) > 48) continue;
    if (Math.abs(first.y - last.y) < 20) continue;
    const a = ends.find((e) => e.route === route && e.index === 0);
    const b = ends.find((e) => e.route === route && e.index === route.points.length - 1);
    if (!a || !b) continue;
    if (a.side !== "top" && a.side !== "bottom") continue;
    if (b.side !== "top" && b.side !== "bottom") continue;
    // Много якорей на грани — even-slots важнее общего коридора.
    if ((edgeBusy.get(`${a.card.id}|${a.side}`) ?? 0) > 1) continue;
    if ((edgeBusy.get(`${b.card.id}|${b.side}`) ?? 0) > 1) continue;
    const insetA = cornerInset(a.card.width);
    const insetB = cornerInset(b.card.width);
    const lo = Math.max(a.card.x + insetA, b.card.x + insetB);
    const hi = Math.min(a.card.x + a.card.width - insetA, b.card.x + b.card.width - insetB);
    if (hi < lo) continue;
    const target = clamp(first.x, lo, hi);
    const shiftFrom = target - first.x;
    const shiftTo = target - last.x;
    if (Math.abs(shiftFrom) < 0.5 && Math.abs(shiftTo) < 0.5) continue;
    first.x = target;
    last.x = target;
    if (route.points.length > 2) {
      for (let i = 1; i < route.points.length - 1; i += 1) {
        const t = i / (route.points.length - 1);
        route.points[i].x += shiftFrom * (1 - t) + shiftTo * t;
      }
    }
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
  // Soft-ortho L/Z (мало точек) — скруглённая ломаная; плотный Безье — сплайн.
  const softOrthoCurve =
    route.shape === "curve" && isOrthogonal(points) && points.length <= 6;
  if (route.shape === "elbow" || softOrthoCurve) {
    route.d = rounded(points, 14);
  } else if (route.shape === "straight") {
    route.d = geometryPath({ points, from: route.from, to: route.to }, "straight");
  } else {
    // Плотные сэмплы Безье снова сглаживаем сплайном — как при первой отрисовке.
    route.d = splinePath(points);
  }
}
