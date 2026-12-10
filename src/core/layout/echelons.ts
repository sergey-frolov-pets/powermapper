/**
 * Эшелонный ортогональный роутинг связей.
 *
 * Между карточками строятся горизонтальные и вертикальные эшелоны (коридоры).
 * Маршрут — минимальный по числу секций, затем по длине; секции не накладываются.
 * Краевые секции подходят к грани строго под 90°, длина ≥ 2×высота стрелки.
 * Via (точка драга) — обязательная опора на эшелонах.
 */

import { findPairOverlaps, findSelfLoops, findStrictOverlaps, type LinkLike } from "./overlap";
import { findCloseSegments, MIN_LINK_GAP } from "./close-gap";

import { minimalRoute } from "./minimal";

export interface Pt {
  x: number;
  y: number;
}

export interface EchCard {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface EchPort {
  point: Pt;
  /** Единичная нормаль наружу от грани. */
  normal: Pt;
}

/** Высота маркера стрелки на холсте (markerHeight). */
export const ARROW_HEIGHT = 7;
/** Минимальная длина краевой секции (пятачка). */
export const MIN_EDGE_STUB = ARROW_HEIGHT * 2;
/** Разнос параллельных эшелонов / занятых секций. */
export const ECHELON_GAP = 14;
/** Минимальный зазор прямой связи до чужих карточек (решение 08.12: 6 px). */
export const DIRECT_CLEARANCE = 6;
/** До этого числа связей включается строгая доводка наложений (у портов). */
export const STRICT_OVERLAP_MAX_LINKS = 120;

const EPS = 0.55;
const BEND_PENALTY = 1e6;

function round10(n: number): number {
  return Math.round(n * 10) / 10;
}

function uniqueSorted(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const out: number[] = [];
  for (const v of sorted) {
    if (out.length === 0 || Math.abs(v - out[out.length - 1]) > EPS) out.push(v);
  }
  return out;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function insideStrict(p: Pt, r: EchCard): boolean {
  return (
    p.x > r.x + EPS &&
    p.x < r.x + r.width - EPS &&
    p.y > r.y + EPS &&
    p.y < r.y + r.height - EPS
  );
}

/** Осевой отрезок пересекает внутренность карточки (касание кромки — нет). */
function blocked(a: Pt, b: Pt, cards: readonly EchCard[]): boolean {
  const horizontal = Math.abs(a.y - b.y) < EPS;
  const x1 = Math.min(a.x, b.x);
  const x2 = Math.max(a.x, b.x);
  const y1 = Math.min(a.y, b.y);
  const y2 = Math.max(a.y, b.y);
  for (const r of cards) {
    if (horizontal) {
      if (a.y <= r.y + EPS || a.y >= r.y + r.height - EPS) continue;
      if (x2 <= r.x + EPS || x1 >= r.x + r.width - EPS) continue;
      return true;
    }
    if (a.x <= r.x + EPS || a.x >= r.x + r.width - EPS) continue;
    if (y2 <= r.y + EPS || y1 >= r.y + r.height - EPS) continue;
    return true;
  }
  return false;
}

/** Свободен ли осевой коридор a→b от карточек с зазором pad. */
function clearCorridor(a: Pt, b: Pt, cards: readonly EchCard[], pad: number): boolean {
  const horizontal = Math.abs(a.y - b.y) < EPS;
  if (!horizontal && Math.abs(a.x - b.x) >= EPS) return false;
  const lo = horizontal ? Math.min(a.x, b.x) : Math.min(a.y, b.y);
  const hi = horizontal ? Math.max(a.x, b.x) : Math.max(a.y, b.y);
  const axis = horizontal ? a.y : a.x;
  for (const r of cards) {
    const rLo = (horizontal ? r.x : r.y) - pad;
    const rHi = (horizontal ? r.x + r.width : r.y + r.height) + pad;
    const rAxisLo = (horizontal ? r.y : r.x) - pad;
    const rAxisHi = horizontal ? r.y + r.height + pad : r.x + r.width + pad;
    if (axis <= rAxisLo || axis >= rAxisHi) continue;
    if (hi <= rLo + EPS || lo >= rHi - EPS) continue;
    return false;
  }
  return true;
}

function compress(points: readonly Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - p.x) < EPS && Math.abs(last.y - p.y) < EPS) continue;
    out.push({ x: round10(p.x), y: round10(p.y) });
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
 * Убрать развороты на 180° («пошёл и вернулся»): такая петля — самопересечение.
 * Точки из `required` (via пользователя) не удаляем: ручная опора приоритетна.
 */
export function simplifyPath(
  points: readonly Pt[],
  required: readonly Pt[] = [],
  /** Можно ли схлопнуть участок a→c: false — оставить точку (иначе вернёмся на занятую полку). */
  canShortcut?: (a: Pt, c: Pt) => boolean,
): Pt[] {
  const isRequired = (p: Pt) =>
    required.some((q) => Math.abs(q.x - p.x) < EPS && Math.abs(q.y - p.y) < EPS);
  const out = compress(points);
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
      if (isRequired(b)) continue;
      // Разворот: следующая точка лежит между предыдущей и текущей.
      const back = sameX
        ? c.y >= Math.min(a.y, b.y) - EPS && c.y <= Math.max(a.y, b.y) + EPS
        : c.x >= Math.min(a.x, b.x) - EPS && c.x <= Math.max(a.x, b.x) + EPS;
      if (!back) continue;
      if (canShortcut && !canShortcut(a, c)) continue;
      out.splice(i, 1);
      changed = true;
      break;
    }
  }
  return out;
}

function stubPoint(port: EchPort, stubLen: number): Pt {
  return {
    x: port.point.x + port.normal.x * stubLen,
    y: port.point.y + port.normal.y * stubLen,
  };
}

/**
 * Занятые секции: горизонтали по Y, вертикали по X.
 * Наложение запрещено, если интервалы пересекаются ближе ECHELON_GAP.
 */
export class OccupiedSegments {
  private h: { y: number; x0: number; x1: number }[] = [];
  private v: { x: number; y0: number; y1: number }[] = [];
  /** Бакеты по оси: 8 px, чтобы freeH/freeV не сканировали все секции. */
  private hIndex = new Map<number, { y: number; x0: number; x1: number }[]>();
  private vIndex = new Map<number, { x: number; y0: number; y1: number }[]>();

  private static readonly BUCKET = 8;
  /** Полуширина поиска: зазор между эшелонами плюс допуск. */
  private static readonly BAND = ECHELON_GAP - 0.5;

  private bucketKey(axis: number): number {
    return Math.floor(axis / OccupiedSegments.BUCKET);
  }

  private bucketRange(axis: number): number[] {
    const b = OccupiedSegments.BUCKET;
    const band = OccupiedSegments.BAND;
    const lo = Math.floor((axis - band) / b);
    const hi = Math.floor((axis + band) / b);
    const out: number[] = [];
    for (let k = lo; k <= hi; k += 1) out.push(k);
    return out;
  }

  private indexPut<T>(index: Map<number, T[]>, key: number, item: T): void {
    const arr = index.get(key);
    if (arr) arr.push(item);
    else index.set(key, [item]);
  }

  clear(): void {
    this.h = [];
    this.v = [];
    this.hIndex.clear();
    this.vIndex.clear();
  }

  addPath(points: readonly Pt[]): void {
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      if (Math.abs(a.y - b.y) < EPS) {
        const x0 = Math.min(a.x, b.x);
        const x1 = Math.max(a.x, b.x);
        if (x1 - x0 < 1) continue;
        const seg = { y: a.y, x0, x1 };
        this.h.push(seg);
        this.indexPut(this.hIndex, this.bucketKey(a.y), seg);
      } else if (Math.abs(a.x - b.x) < EPS) {
        const y0 = Math.min(a.y, b.y);
        const y1 = Math.max(a.y, b.y);
        if (y1 - y0 < 1) continue;
        const seg = { x: a.x, y0, y1 };
        this.v.push(seg);
        this.indexPut(this.vIndex, this.bucketKey(a.x), seg);
      }
    }
  }

  /** Горизонтальный шаг на y между xA и xB свободен? */
  freeH(y: number, xA: number, xB: number): boolean {
    const x0 = Math.min(xA, xB);
    const x1 = Math.max(xA, xB);
    for (const key of this.bucketRange(y)) {
      const bucket = this.hIndex.get(key);
      if (!bucket) continue;
      for (const s of bucket) {
        if (
          Math.abs(s.y - y) < OccupiedSegments.BAND &&
          x1 > s.x0 + 1 &&
          x0 < s.x1 - 1
        ) {
          return false;
        }
      }
    }
    return true;
  }

  /** Минимальная дистанция оси y до занятых H-секций в диапазоне [xA,xB]. */
  distH(y: number, xA: number, xB: number): number {
    const x0 = Math.min(xA, xB);
    const x1 = Math.max(xA, xB);
    let best = Number.POSITIVE_INFINITY;
    for (const key of this.bucketRange(y)) {
      const bucket = this.hIndex.get(key);
      if (!bucket) continue;
      for (const s of bucket) {
        if (x1 <= s.x0 + 1 || x0 >= s.x1 - 1) continue;
        best = Math.min(best, Math.abs(s.y - y));
      }
    }
    return best;
  }

  /** Минимальная дистанция оси x до занятых V-секций в диапазоне [yA,yB]. */
  distV(x: number, yA: number, yB: number): number {
    const y0 = Math.min(yA, yB);
    const y1 = Math.max(yA, yB);
    let best = Number.POSITIVE_INFINITY;
    for (const key of this.bucketRange(x)) {
      const bucket = this.vIndex.get(key);
      if (!bucket) continue;
      for (const s of bucket) {
        if (y1 <= s.y0 + 1 || y0 >= s.y1 - 1) continue;
        best = Math.min(best, Math.abs(s.x - x));
      }
    }
    return best;
  }

  /** Вертикальный шаг на x между yA и yB свободен? */
  freeV(x: number, yA: number, yB: number): boolean {
    const y0 = Math.min(yA, yB);
    const y1 = Math.max(yA, yB);
    for (const key of this.bucketRange(x)) {
      const bucket = this.vIndex.get(key);
      if (!bucket) continue;
      for (const s of bucket) {
        if (
          Math.abs(s.x - x) < OccupiedSegments.BAND &&
          y1 > s.y0 + 1 &&
          y0 < s.y1 - 1
        ) {
          return false;
        }
      }
    }
    return true;
  }
}

/**
 * Координаты эшелонов: кромки карточек ± gap, середины щелей, якоря, via.
 */
export function buildEchelonAxes(
  cards: readonly EchCard[],
  extras: {
    xs?: readonly number[];
    ys?: readonly number[];
    gap?: number;
  } = {},
): { xs: number[]; ys: number[] } {
  const gap = extras.gap ?? 12;
  const xs: number[] = [...(extras.xs ?? [])];
  const ys: number[] = [...(extras.ys ?? [])];

  if (cards.length === 0) {
    return { xs: uniqueSorted(xs), ys: uniqueSorted(ys) };
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  const lefts: number[] = [];
  const rights: number[] = [];
  const tops: number[] = [];
  const bottoms: number[] = [];

  for (const c of cards) {
    lefts.push(c.x);
    rights.push(c.x + c.width);
    tops.push(c.y);
    bottoms.push(c.y + c.height);
    minX = Math.min(minX, c.x);
    maxX = Math.max(maxX, c.x + c.width);
    minY = Math.min(minY, c.y);
    maxY = Math.max(maxY, c.y + c.height);
    // Коридоры сразу за кромкой.
    xs.push(c.x - gap, c.x + c.width + gap);
    ys.push(c.y - gap, c.y + c.height + gap);
  }

  // Середины щелей между соседними вертикальными границами.
  const xBounds = uniqueSorted([...lefts, ...rights]);
  for (let i = 0; i < xBounds.length - 1; i += 1) {
    const a = xBounds[i];
    const b = xBounds[i + 1];
    if (b - a >= gap * 2 + 4) xs.push((a + b) / 2);
  }
  const yBounds = uniqueSorted([...tops, ...bottoms]);
  for (let i = 0; i < yBounds.length - 1; i += 1) {
    const a = yBounds[i];
    const b = yBounds[i + 1];
    if (b - a >= gap * 2 + 4) ys.push((a + b) / 2);
  }

  // Внешние эшелоны вокруг карты.
  const pad = Math.max(gap * 2, MIN_EDGE_STUB + ECHELON_GAP);
  xs.push(minX - pad, maxX + pad);
  ys.push(minY - pad, maxY + pad);

  return { xs: uniqueSorted(xs), ys: uniqueSorted(ys) };
}

function nearestIndex(values: number[], v: number): number {
  let best = 0;
  let bestD = Math.abs(values[0] - v);
  for (let i = 1; i < values.length; i += 1) {
    const d = Math.abs(values[i] - v);
    if (d < bestD) {
      best = i;
      bestD = d;
    }
  }
  return best;
}

function indexOfExact(values: number[], v: number): number {
  let lo = 0;
  let hi = values.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const d = values[mid] - v;
    if (Math.abs(d) <= EPS) return mid;
    if (d < 0) lo = mid + 1;
    else hi = mid - 1;
  }
  return nearestIndex(values, v);
}

class Heap {
  private keys: number[] = [];
  private vals: number[] = [];

  get size(): number {
    return this.keys.length;
  }

  push(key: number, val: number): void {
    this.keys.push(key);
    this.vals.push(val);
    let i = this.keys.length - 1;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.keys[parent] <= this.keys[i]) break;
      this.swap(parent, i);
      i = parent;
    }
  }

  pop(): { key: number; val: number } | null {
    if (this.keys.length === 0) return null;
    const key = this.keys[0];
    const val = this.vals[0];
    const lastKey = this.keys.pop()!;
    const lastVal = this.vals.pop()!;
    if (this.keys.length > 0) {
      this.keys[0] = lastKey;
      this.vals[0] = lastVal;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let best = i;
        if (l < this.keys.length && this.keys[l] < this.keys[best]) best = l;
        if (r < this.keys.length && this.keys[r] < this.keys[best]) best = r;
        if (best === i) break;
        this.swap(i, best);
        i = best;
      }
    }
    return { key, val };
  }

  private swap(a: number, b: number): void {
    const k = this.keys[a];
    this.keys[a] = this.keys[b];
    this.keys[b] = k;
    const v = this.vals[a];
    this.vals[a] = this.vals[b];
    this.vals[b] = v;
  }
}

/**
 * A* по сетке эшелонов: сначала минимум изгибов, потом длина.
 * Учитывает занятые секции (запрет наложения).
 */
function routeGrid(
  start: Pt,
  end: Pt,
  xs: number[],
  ys: number[],
  cards: readonly EchCard[],
  occupied: OccupiedSegments | null,
): Pt[] | null {
  if (Math.abs(start.x - end.x) < EPS && Math.abs(start.y - end.y) < EPS) {
    return [{ x: start.x, y: start.y }];
  }
  if (
    (Math.abs(start.x - end.x) < EPS || Math.abs(start.y - end.y) < EPS) &&
    !blocked(start, end, cards) &&
    (!occupied ||
      (Math.abs(start.y - end.y) < EPS
        ? occupied.freeH(start.y, start.x, end.x)
        : occupied.freeV(start.x, start.y, end.y)))
  ) {
    return compress([start, end]);
  }

  const allXs = uniqueSorted([...xs, start.x, end.x]);
  const allYs = uniqueSorted([...ys, start.y, end.y]);
  const sx = indexOfExact(allXs, start.x);
  const sy = indexOfExact(allYs, start.y);
  const ex = indexOfExact(allXs, end.x);
  const ey = indexOfExact(allYs, end.y);
  const W = allXs.length;
  const H = allYs.length;

  const node = (xi: number, yi: number, dir: number): number => (yi * W + xi) * 3 + dir;
  const total = W * H * 3;
  const dist = new Float64Array(total).fill(Number.POSITIVE_INFINITY);
  const prev = new Int32Array(total).fill(-1);
  const done = new Uint8Array(total);
  const heap = new Heap();

  dist[node(sx, sy, 0)] = 0;
  heap.push(0, node(sx, sy, 0));
  const goals = [0, 1, 2].map((d) => node(ex, ey, d));

  while (heap.size) {
    const top = heap.pop()!;
    const id = top.val;
    if (done[id]) continue;
    done[id] = 1;
    if (goals.includes(id)) break;

    const dir = id % 3;
    const cell = (id - dir) / 3;
    const xi = cell % W;
    const yi = (cell - xi) / W;

    const steps: { xi: number; yi: number; dir: number }[] = [];
    if (xi > 0) steps.push({ xi: xi - 1, yi, dir: 1 });
    if (xi < W - 1) steps.push({ xi: xi + 1, yi, dir: 1 });
    if (yi > 0) steps.push({ xi, yi: yi - 1, dir: 2 });
    if (yi < H - 1) steps.push({ xi, yi: yi + 1, dir: 2 });

    for (const step of steps) {
      const a: Pt = { x: allXs[xi], y: allYs[yi] };
      const b: Pt = { x: allXs[step.xi], y: allYs[step.yi] };
      if (blocked(a, b, cards)) continue;
      if (occupied) {
        const ok =
          step.dir === 1 ? occupied.freeH(a.y, a.x, b.x) : occupied.freeV(a.x, a.y, b.y);
        if (!ok) continue;
      }
      // Узлы внутри карточек запрещены (кроме старта/финиша).
      const atGoal =
        Math.abs(b.x - end.x) < EPS && Math.abs(b.y - end.y) < EPS;
      const atStart =
        Math.abs(b.x - start.x) < EPS && Math.abs(b.y - start.y) < EPS;
      if (!atGoal && !atStart && cards.some((c) => insideStrict(b, c))) continue;

      const len = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
      const bend = dir !== 0 && dir !== step.dir ? BEND_PENALTY : 0;
      const cost = dist[id] + len + bend;
      const nid = node(step.xi, step.yi, step.dir);
      if (cost + EPS < dist[nid]) {
        dist[nid] = cost;
        prev[nid] = id;
        // Манхэттен до финиша — нижняя граница, A* не теряет оптимальность.
        const h = Math.abs(b.x - end.x) + Math.abs(b.y - end.y);
        heap.push(cost + h, nid);
      }
    }
  }

  let best = -1;
  for (const id of goals) {
    if (dist[id] < Number.POSITIVE_INFINITY && (best < 0 || dist[id] < dist[best])) best = id;
  }
  if (best < 0) {
    // Путь не найден — вызывающий расширит эшелоны и повторит.
    // Раньше здесь был fallback L без учёта занятости: он и давал наложения.
    return null;
  }

  const chain: Pt[] = [];
  let cur = best;
  while (cur >= 0) {
    const dir = cur % 3;
    const cell = (cur - dir) / 3;
    const xi = cell % W;
    const yi = (cell - xi) / W;
    chain.push({ x: allXs[xi], y: allYs[yi] });
    cur = prev[cur];
  }
  chain.reverse();
  // Привязать концы к точным координатам (не ближайшему эшелону).
  if (chain.length) {
    chain[0] = { x: start.x, y: start.y };
    chain[chain.length - 1] = { x: end.x, y: end.y };
  }
  return compress(chain);
}

/** Свободна ли вся ломаная: карточки и занятые секции. */
function pathFree(
  points: readonly Pt[],
  cards: readonly EchCard[],
  occupied: OccupiedSegments | null,
): boolean {
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if (blocked(a, b, cards)) return false;
    if (!occupied) continue;
    if (Math.abs(a.y - b.y) < EPS) {
      if (!occupied.freeH(a.y, a.x, b.x)) return false;
    } else if (!occupied.freeV(a.x, a.y, b.y)) {
      return false;
    }
  }
  return true;
}

/**
 * Крайний случай, когда A* не нашёл путь: L или Z со сдвигом занятой полки
 * на ближайший свободный эшелон (шаг ECHELON_GAP, до 12 шагов).
 * Дешевле расширения сетки и не даёт наложений «по умолчанию».
 */
function fallbackLegs(
  waypoints: readonly Pt[],
  cards: readonly EchCard[],
  occupied: OccupiedSegments | null,
  axes: { xs: readonly number[]; ys: readonly number[] },
): Pt[] {
  const out: Pt[] = [waypoints[0]];
  for (let i = 0; i < waypoints.length - 1; i += 1) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const candidates: Pt[][] = [
      [a, { x: b.x, y: a.y }, b],
      [a, { x: a.x, y: b.y }, b],
    ];
    // Все эшелоны карты: первый свободный даст обход без наложения.
    const near = (v: number, target: number) => Math.abs(v - target);
    const ys = [...axes.ys].sort((p1, p2) => near(p1, a.y) - near(p2, a.y));
    for (const y of ys) {
      candidates.push([a, { x: a.x, y }, { x: b.x, y }, b]);
    }
    const xs = [...axes.xs].sort((p1, p2) => near(p1, b.x) - near(p2, b.x));
    for (const x of xs) {
      candidates.push([a, { x, y: a.y }, { x, y: b.y }, b]);
    }
    // Ближние сдвиги первыми: короткий обход лучше внешнего.
    for (let k = 1; k <= 6; k += 1) {
      for (const sign of [1, -1]) {
        const y = a.y + sign * k * ECHELON_GAP;
        candidates.push([a, { x: a.x, y }, { x: b.x, y }, b]);
        const x = b.x + sign * k * ECHELON_GAP;
        candidates.push([a, { x, y: a.y }, { x, y: b.y }, b]);
      }
    }
    let leg: Pt[] | null = null;
    for (const cand of candidates) {
      const clean = compress(cand);
      if (pathFree(clean, cards, occupied)) {
        leg = clean;
        break;
      }
    }
    // Последний resort: ортогональный L (диагональ прошла бы сквозь карточки
    // и осталась бы вне детектора H/V). Наличие занятости здесь уже не проверяем.
    if (!leg) leg = compress([a, { x: b.x, y: a.y }, b]);
    for (const p of leg.slice(1)) out.push(p);
  }
  return compress(out);
}

export interface EchelonRouteInput {
  from: EchPort;
  to: EchPort;
  cards: readonly EchCard[];
  /** Обязательные опоры (драг точки на связи). */
  via?: readonly Pt[];
  gap?: number;
  stubLen?: number;
  occupied?: OccupiedSegments | null;
  /** Id карточек концов — их не считаем блокерами для пятачка. */
  fromId?: string;
  toId?: string;
}

/**
 * Маршрут якорь→якорь (и через via) по эшелонам.
 * Краевые секции: 90° к грани, длина ≥ stubLen.
 */
/**
 * Снап якорей (10.12): якоря разошлись незначительно (≤ SNAP_TOL) — попробовать
 * притянуть первый или второй якорь к общей оси. Из двух опций берём максимально
 * удалённую от соседних связей (occupied). Коллинеарный случай (delta ≈ 0)
 * тоже покрывается: обе оси совпадают.
 */
const SNAP_TOL = 14;

export function trySnapStraight(
  input: EchelonRouteInput,
  blockers: readonly EchCard[],
): Pt[] | null {
  if (input.via && input.via.length > 0) return null;
  const f = input.from;
  const t = input.to;
  const hNorm = Math.abs(f.normal.x) > 0.5 && Math.abs(t.normal.x) > 0.5;
  const vNorm = Math.abs(f.normal.y) > 0.5 && Math.abs(t.normal.y) > 0.5;
  if (!hNorm && !vNorm) return null;
  const delta = hNorm ? t.point.y - f.point.y : t.point.x - f.point.x;
  if (Math.abs(delta) > SNAP_TOL) return null;
  const occupied = input.occupied ?? null;
  const fA = hNorm ? f.point.y : f.point.x;
  const tA = hNorm ? t.point.y : t.point.x;
  let bestPts: Pt[] | null = null;
  let bestDist = -1;
  for (const axis of [fA, tA]) {
    const a = hNorm ? { x: f.point.x, y: axis } : { x: axis, y: f.point.y };
    const b = hNorm ? { x: t.point.x, y: axis } : { x: axis, y: t.point.y };
    // Связь должна уходить от граней навстречу друг другу, а не «сквозь» них.
    const forwardX = Math.sign(b.x - a.x) === Math.sign(f.normal.x) &&
      Math.sign(a.x - b.x) === Math.sign(t.normal.x);
    const forwardY = Math.sign(b.y - a.y) === Math.sign(f.normal.y) &&
      Math.sign(a.y - b.y) === Math.sign(t.normal.y);
    const forward = hNorm ? forwardX : forwardY;
    const freeOccupied =
      !occupied ||
      (hNorm
        ? occupied.freeH(axis, Math.min(a.x, b.x), Math.max(a.x, b.x))
        : occupied.freeV(axis, Math.min(a.y, b.y), Math.max(a.y, b.y)));
    if (!forward || !freeOccupied) continue;
    // Сдвинутый якорь не должен попадать в чужую карточку.
    const movedFrom = Math.abs(axis - fA) > 0.5;
    const anchorPt = movedFrom ? b : a;
    // Сдвинутый якорь остаётся на своей грани — не ближе 16 px к её углам
    // (инвариант lanes-тестов: якоря не липнут к углам карточек).
    const ownId = movedFrom ? input.toId : input.fromId;
    const ownCard = input.cards.find((c) => c.id === ownId);
    if (ownCard) {
      const corners: Pt[] = [
        { x: ownCard.x, y: ownCard.y },
        { x: ownCard.x + ownCard.width, y: ownCard.y },
        { x: ownCard.x, y: ownCard.y + ownCard.height },
        { x: ownCard.x + ownCard.width, y: ownCard.y + ownCard.height },
      ];
      if (corners.some((c) => Math.hypot(anchorPt.x - c.x, anchorPt.y - c.y) < 16)) continue;
    }
    const anchorCard = blockers.find(
      (c) =>
        anchorPt.x > c.x - DIRECT_CLEARANCE &&
        anchorPt.x < c.x + c.width + DIRECT_CLEARANCE &&
        anchorPt.y > c.y - DIRECT_CLEARANCE &&
        anchorPt.y < c.y + c.height + DIRECT_CLEARANCE,
    );
    if (anchorCard) continue;
    if (!clearCorridor(a, b, blockers, DIRECT_CLEARANCE)) continue;
    // Оценка: максимально удалённая от соседних связей.
    const dist = !occupied
      ? Math.abs(axis - fA) + Math.abs(axis - tA)
      : hNorm
        ? occupied.distH(axis, Math.min(a.x, b.x), Math.max(a.x, b.x))
        : occupied.distV(axis, Math.min(a.y, b.y), Math.max(a.y, b.y));
    if (dist > bestDist) {
      bestDist = dist;
      bestPts = [a, b];
    }
  }
  return bestPts;
}

export function routeEchelon(input: EchelonRouteInput): Pt[] {
  const gap = input.gap ?? 12;
  const stubLen = Math.max(input.stubLen ?? MIN_EDGE_STUB, MIN_EDGE_STUB);
  const occupied = input.occupied ?? null;
  const via = input.via ?? [];

  // Минимальная трасса первой (требование 08.12): прямая / L / Z / U между
  // выбранными гранями. Эшелонный A* — только когда она упирается в карточку
  // или ложится на уже нарисованную линию.
  const blockersEarly = input.cards.filter(
    (c) => c.id !== input.fromId && c.id !== input.toId,
  );
  if (via.length === 0) {
    const snapped = trySnapStraight(input, blockersEarly);
    if (snapped) return snapped;
    const mini = minimalRoute({
      from: { point: input.from.point, normal: input.from.normal },
      to: { point: input.to.point, normal: input.to.normal },
      stub: stubLen,
      cards: input.cards,
      fromId: input.fromId,
      toId: input.toId,
      clearance: DIRECT_CLEARANCE,
      occupied,
    });
    if (mini) return mini;
  }

  const fromCard = input.fromId
    ? input.cards.find((c) => c.id === input.fromId)
    : undefined;
  const toCard = input.toId
    ? input.cards.find((c) => c.id === input.toId)
    : undefined;
  // Блокеры: чужие карточки (свои — только тело, пятачок снаружи).
  const blockers = input.cards.filter((c) => c.id !== input.fromId && c.id !== input.toId);

  // Прямая связь (эвристика 08.12): якоря выровнены на одну ось и коридор чист
  // на DIRECT_CLEARANCE — ведём один отрезок вместо Z-ступеньки через эшелон.
  if (via.length === 0) {
    const f = input.from;
    const t = input.to;
    const hNorm = Math.abs(f.normal.x) > 0.5 && Math.abs(t.normal.x) > 0.5;
    const vNorm = Math.abs(f.normal.y) > 0.5 && Math.abs(t.normal.y) > 0.5;
    const collinear =
      (hNorm && Math.abs(f.point.y - t.point.y) < 0.5) ||
      (vNorm && Math.abs(f.point.x - t.point.x) < 0.5);
    // Снап-случаи (малое расхождение якорей) уже разобраны в trySnapStraight
    // до minimalRoute; здесь — только точная коллинейность.
    if (collinear) {
      const fA = hNorm ? f.point.y : f.point.x;
      const axis = fA;
      const a = hNorm ? { x: f.point.x, y: axis } : { x: axis, y: f.point.y };
      const b = hNorm ? { x: t.point.x, y: axis } : { x: axis, y: t.point.y };
      // Связь должна уходить от граней навстречу друг другу, а не «сквозь» них.
      const forwardX = Math.sign(b.x - a.x) === Math.sign(f.normal.x) &&
        Math.sign(a.x - b.x) === Math.sign(t.normal.x);
      const forwardY = Math.sign(b.y - a.y) === Math.sign(f.normal.y) &&
        Math.sign(a.y - b.y) === Math.sign(t.normal.y);
      const forward = hNorm ? forwardX : forwardY;
      const freeOccupied =
        !occupied ||
        (hNorm
          ? occupied.freeH(axis, Math.min(a.x, b.x), Math.max(a.x, b.x))
          : occupied.freeV(axis, Math.min(a.y, b.y), Math.max(a.y, b.y)));
      if (forward && freeOccupied && clearCorridor(a, b, blockers, DIRECT_CLEARANCE)) {
        return [a, b];
      }
    }
  }

  let stubA = stubPoint(input.from, stubLen);
  let stubB = stubPoint(input.to, stubLen);

  // Если пятачок попал в чужую карточку — укорачиваем до свободного.
  const clearStub = (port: EchPort, prefer: number): Pt => {
    for (let t = prefer; t >= 2; t -= 2) {
      const p = stubPoint(port, t);
      if (!blockers.some((c) => insideStrict(p, c))) return p;
    }
    return stubPoint(port, Math.min(prefer, 4));
  };
  stubA = clearStub(input.from, stubLen);
  stubB = clearStub(input.to, stubLen);

  // Same-side (оба вправо / оба вниз…): компактный U по внешней шине (≤4 изгиба).
  const sameSide =
    Math.abs(input.from.normal.x) === Math.abs(input.to.normal.x) &&
    Math.abs(input.from.normal.y) === Math.abs(input.to.normal.y) &&
    Math.sign(input.from.normal.x || input.from.normal.y) ===
      Math.sign(input.to.normal.x || input.to.normal.y);

  if (sameSide && via.length === 0) {
    const busPad = Math.max(stubLen, gap) + ECHELON_GAP;
    let busX = 0;
    let busY = 0;
    let useX = false;
    if (Math.abs(input.from.normal.x) > 0.5) {
      useX = true;
      // Шина за всеми карточками, пересекающими коридор по Y.
      const yLo = Math.min(stubA.y, stubB.y) - gap;
      const yHi = Math.max(stubA.y, stubB.y) + gap;
      let bus =
        input.from.normal.x > 0 ? Math.max(stubA.x, stubB.x) : Math.min(stubA.x, stubB.x);
      for (const c of input.cards) {
        if (c.y + c.height < yLo || c.y > yHi) continue;
        if (input.from.normal.x > 0) bus = Math.max(bus, c.x + c.width + busPad);
        else bus = Math.min(bus, c.x - busPad);
      }
      busX = bus;
    } else {
      const xLo = Math.min(stubA.x, stubB.x) - gap;
      const xHi = Math.max(stubA.x, stubB.x) + gap;
      let bus =
        input.from.normal.y > 0 ? Math.max(stubA.y, stubB.y) : Math.min(stubA.y, stubB.y);
      for (const c of input.cards) {
        if (c.x + c.width < xLo || c.x > xHi) continue;
        if (input.from.normal.y > 0) bus = Math.max(bus, c.y + c.height + busPad);
        else bus = Math.min(bus, c.y - busPad);
      }
      busY = bus;
    }
    // Если внешняя шина занята (связями или карточками) — сдвигаем на свободный эшелон.
    const busCrossesCard = (axis: number, horizontal: boolean): boolean => {
      const lo = horizontal ? Math.min(stubA.y, stubB.y) : Math.min(stubA.x, stubB.x);
      const hi = horizontal ? Math.max(stubA.y, stubB.y) : Math.max(stubA.x, stubB.x);
      for (const c of input.cards) {
        const cLo = horizontal ? c.y : c.x;
        const cHi = horizontal ? c.y + c.height : c.x + c.width;
        const cAxisLo = horizontal ? c.x : c.y;
        const cAxisHi = horizontal ? c.x + c.width : c.y + c.height;
        if (axis <= cAxisLo + EPS || axis >= cAxisHi - EPS) continue;
        if (hi <= cLo + EPS || lo >= cHi - EPS) continue;
        return true;
      }
      return false;
    };
    const shiftBus = (base: number, horizontal: boolean): number => {
      for (let step = 0; step <= 24; step += 1) {
        for (const dir of step === 0 ? [0] : [1, -1]) {
          const cand = base + dir * step * ECHELON_GAP;
          const free =
            !occupied ||
            (horizontal ? occupied.freeV(cand, stubA.y, stubB.y) : occupied.freeH(cand, stubA.x, stubB.x));
          if (free && !busCrossesCard(cand, horizontal)) return cand;
        }
      }
      return base;
    };
    if (useX) busX = shiftBus(busX, true);
    else busY = shiftBus(busY, false);
    const u = useX
      ? compress([
          input.from.point,
          stubA,
          { x: busX, y: stubA.y },
          { x: busX, y: stubB.y },
          stubB,
          input.to.point,
        ])
      : compress([
          input.from.point,
          stubA,
          { x: stubA.x, y: busY },
          { x: stubB.x, y: busY },
          stubB,
          input.to.point,
        ]);
    // Горизонтали пятачок→шина (same-side left/right) не должны лечь на занятые полки.
    let uFree = true;
    if (occupied) {
      for (let i = 0; i < u.length - 1; i += 1) {
        const a = u[i];
        const b = u[i + 1];
        if (Math.abs(a.y - b.y) < EPS) {
          if (!occupied.freeH(a.y, a.x, b.x)) {
            uFree = false;
            break;
          }
        } else if (!occupied.freeV(a.x, a.y, b.y)) {
          uFree = false;
          break;
        }
      }
    }
    if (uFree) return u;
    // Иначе — общий роутер с учётом occupied.
  }

  // Блокеры только в коридоре маршрута — иначе 200 карточек убивают A*.
  const margin = 220;
  const loX = Math.min(stubA.x, stubB.x, ...via.map((p) => p.x)) - margin;
  const hiX = Math.max(stubA.x, stubB.x, ...via.map((p) => p.x)) + margin;
  const loY = Math.min(stubA.y, stubB.y, ...via.map((p) => p.y)) - margin;
  const hiY = Math.max(stubA.y, stubB.y, ...via.map((p) => p.y)) + margin;
  const nearCards = input.cards.filter(
    (c) => c.x < hiX && c.x + c.width > loX && c.y < hiY && c.y + c.height > loY,
  );
  const nearBlockers = nearCards.filter((c) => c.id !== input.fromId && c.id !== input.toId);

  // Эшелоны: карточки коридора + пятачки + via.
  const axes = buildEchelonAxes(nearCards.length ? nearCards : input.cards, {
    gap,
    xs: [stubA.x, stubB.x, ...via.map((p) => p.x), input.from.point.x, input.to.point.x],
    ys: [stubA.y, stubB.y, ...via.map((p) => p.y), input.from.point.y, input.to.point.y],
  });

  // Свои карточки тоже блокеры для середины пути (не ползти по ним).
  const hard: EchCard[] = [...nearBlockers];
  if (fromCard) hard.push(fromCard);
  if (toCard) hard.push(toCard);

  // Быстрый L/Z без A*, если прямые секции свободны.
  if (via.length === 0) {
    const tryQuick = (pts: Pt[]): Pt[] | null => {
      const clean = compress(pts);
      for (let i = 0; i < clean.length - 1; i += 1) {
        if (blocked(clean[i], clean[i + 1], hard)) return null;
        if (
          occupied &&
          (Math.abs(clean[i].y - clean[i + 1].y) < EPS
            ? !occupied.freeH(clean[i].y, clean[i].x, clean[i + 1].x)
            : !occupied.freeV(clean[i].x, clean[i].y, clean[i + 1].y))
        ) {
          return null;
        }
      }
      return clean;
    };
    const z1 = tryQuick([
      input.from.point,
      stubA,
      { x: stubB.x, y: stubA.y },
      stubB,
      input.to.point,
    ]);
    const z2 = tryQuick([
      input.from.point,
      stubA,
      { x: stubA.x, y: stubB.y },
      stubB,
      input.to.point,
    ]);
    const pick =
      z1 && z2
        ? z1.length <= z2.length
          ? z1
          : z2
        : z1 ?? z2;
    if (pick) return ensureEdgeStubs(pick, input.from, input.to, stubLen);
  }

  const waypoints: Pt[] = [stubA, ...via, stubB];
  const legs = (): Pt[] | null => {
    const core: Pt[] = [waypoints[0]];
    for (let i = 0; i < waypoints.length - 1; i += 1) {
      const leg = routeGrid(waypoints[i], waypoints[i + 1], axes.xs, axes.ys, hard, occupied);
      if (!leg) return null;
      for (const p of leg.slice(1)) core.push(p);
    }
    return core;
  };
  let core = legs();
  if (!core) core = fallbackLegs(waypoints, hard, occupied, axes);

  // Собрать: якорь → пятачок → … → пятачок → якорь. Первая/последняя секции по нормали.
  let out = compress([input.from.point, ...core, input.to.point]);
  out = ensureEdgeStubs(out, input.from, input.to, stubLen);
  // compress схлопывает via на прямой полке — вернуть обязательные опоры пользователя.
  if (via.length) out = keepRequired(out, via);
  // Никаких разворотов на 180°: это самопересечение. Via не трогаем.
  const simplified = simplifyPath(out, via, (a, c) =>
    !occupied || pathFree([a, c], hard, occupied),
  );
  // compress внутри simplifyPath мог снять via, лежащую на прямой, — вернуть.
  return via.length ? keepRequired(simplified, via) : simplified;
}

/** Вставить обязательные точки, даже если они лежат на коллинеарном участке. */
function keepRequired(points: Pt[], required: readonly Pt[]): Pt[] {
  let out = points;
  for (const p of required) {
    if (out.some((q) => Math.abs(q.x - p.x) < EPS && Math.abs(q.y - p.y) < EPS)) continue;
    let best = 0;
    let bestD = Number.POSITIVE_INFINITY;
    for (let i = 0; i < out.length - 1; i += 1) {
      const a = out[i];
      const b = out[i + 1];
      const onX = Math.abs(a.x - b.x) < EPS && Math.abs(p.x - a.x) < EPS;
      const onY = Math.abs(a.y - b.y) < EPS && Math.abs(p.y - a.y) < EPS;
      const between = onX
        ? p.y >= Math.min(a.y, b.y) - EPS && p.y <= Math.max(a.y, b.y) + EPS
        : onY
          ? p.x >= Math.min(a.x, b.x) - EPS && p.x <= Math.max(a.x, b.x) + EPS
          : false;
      if (between) {
        out = [...out.slice(0, i + 1), { x: p.x, y: p.y }, ...out.slice(i + 1)];
        best = -1;
        break;
      }
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy || 1;
      const t = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
      const d = Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best < 0) continue;
    const a = out[best];
    const b = out[best + 1];
    const mid: Pt[] = [];
    if (Math.abs(a.x - p.x) >= EPS && Math.abs(a.y - p.y) >= EPS) {
      mid.push(Math.abs(a.x - p.x) >= Math.abs(a.y - p.y) ? { x: p.x, y: a.y } : { x: a.x, y: p.y });
    }
    mid.push({ x: p.x, y: p.y });
    if (Math.abs(b.x - p.x) >= EPS && Math.abs(b.y - p.y) >= EPS) {
      mid.push(Math.abs(b.x - p.x) >= Math.abs(b.y - p.y) ? { x: p.x, y: b.y } : { x: b.x, y: p.y });
    }
    out = [...out.slice(0, best + 1), ...mid, ...out.slice(best + 1)];
  }
  return out;
}

/** Краевые секции строго по нормали и не короче stubLen (если есть место). */
function ensureEdgeStubs(
  points: readonly Pt[],
  from: EchPort,
  to: EchPort,
  stubLen: number,
): Pt[] {
  if (points.length < 2) return points.map((p) => ({ ...p }));
  const out = points.map((p) => ({ x: p.x, y: p.y }));
  const start = out[0];
  const end = out[out.length - 1];

  const fixStart = (): void => {
    const want = stubPoint(from, stubLen);
    // Второй узел должен лежать на луче нормали.
    if (out.length === 2) {
      out.splice(1, 0, want);
      return;
    }
    const n = from.normal;
    if (Math.abs(n.x) > 0.5) {
      // Горизонтальный пятачок: y = start.y, x сдвинут.
      out[1] = { x: want.x, y: start.y };
      // Если дальше диагональ — вставим угол.
      if (out.length > 2 && Math.abs(out[1].x - out[2].x) > EPS && Math.abs(out[1].y - out[2].y) > EPS) {
        out.splice(2, 0, { x: out[1].x, y: out[2].y });
      }
    } else {
      out[1] = { x: start.x, y: want.y };
      if (out.length > 2 && Math.abs(out[1].x - out[2].x) > EPS && Math.abs(out[1].y - out[2].y) > EPS) {
        out.splice(2, 0, { x: out[2].x, y: out[1].y });
      }
    }
  };

  const fixEnd = (): void => {
    const want = stubPoint(to, stubLen);
    if (out.length === 2) {
      out.splice(1, 0, want);
      return;
    }
    const n = to.normal;
    const last = out.length - 1;
    if (Math.abs(n.x) > 0.5) {
      out[last - 1] = { x: want.x, y: end.y };
      if (
        last >= 2 &&
        Math.abs(out[last - 2].x - out[last - 1].x) > EPS &&
        Math.abs(out[last - 2].y - out[last - 1].y) > EPS
      ) {
        out.splice(last - 1, 0, { x: out[last - 1].x, y: out[last - 2].y });
      }
    } else {
      out[last - 1] = { x: end.x, y: want.y };
      if (
        last >= 2 &&
        Math.abs(out[last - 2].x - out[last - 1].x) > EPS &&
        Math.abs(out[last - 2].y - out[last - 1].y) > EPS
      ) {
        out.splice(last - 1, 0, { x: out[last - 2].x, y: out[last - 1].y });
      }
    }
  };

  fixStart();
  fixEnd();
  // Концы снова на якорях.
  out[0] = { x: from.point.x, y: from.point.y };
  out[out.length - 1] = { x: to.point.x, y: to.point.y };
  return compress(out);
}

export interface EchelonBatchEdge {
  id: string;
  fromId: string;
  toId: string;
  from: EchPort;
  to: EchPort;
  via?: readonly Pt[];
}

/**
 * Пакетный роутинг: связи по очереди, занятые секции блокируются.
 * Подчинение (reports раньше) — передайте edges уже в нужном порядке.
 */
/**
 * Сдвинуть один сегмент ломаной перпендикулярно на свободный эшелон.
 * Возвращает новый путь или null, если все варианты заняты/режут карточки.
 */
function shiftSegment(
  points: readonly Pt[],
  i: number,
  cards: readonly EchCard[],
  others: readonly (readonly Pt[])[],
  minGap = 0,
  stepPx = ECHELON_GAP / 2,
): Pt[] | null {
  const a = points[i];
  const b = points[i + 1];
  if (i < 1 || i + 2 >= points.length) return null;
  const horizontal = Math.abs(a.y - b.y) < EPS;
  const dirs = [1, -1];
  const step = stepPx;
  // Для зазора нужен мелкий шаг в пределах 60 px: полосы между карточками
  // бывают по 16 px, крупным шагом там свободного уровня не найти.
  const maxSteps = minGap > 0 ? 30 : 24;
  for (let k = 1; k <= maxSteps; k += 1) {
    for (const sign of dirs) {
      const shift = sign * k * step;
      let cand: Pt[];
      if (horizontal) {
        cand = [
          ...points.slice(0, i),
          { x: a.x, y: a.y + shift },
          { x: b.x, y: b.y + shift },
          ...points.slice(i + 1),
        ];
      } else {
        cand = [
          ...points.slice(0, i),
          { x: a.x + shift, y: a.y },
          { x: b.x + shift, y: b.y },
          ...points.slice(i + 1),
        ];
      }
      cand = compress(cand);
      if (cand.some((p, j) => j > 0 && blocked(cand[j - 1], p, cards))) continue;
      if (findSelfLoops({ id: "cand", points: cand }).length) continue;
      const self = findPairOverlaps([{ id: "cand", points: cand }, ...others.map((o, j) => ({ id: "o" + j, points: o }))]);
      const own = self.filter((o) => o.a === "cand" || o.b === "cand");
      if (own.length > 0) continue;
      // Малый зазор — та же каша, что и наложение: линия 2 px от линии
      // читается как одна. Требуем minGap от соседей.
      if (minGap > 0) {
        const candPoly = { id: "cand", from: "", to: "", points: cand };
        const near = findCloseSegments(
          [candPoly, ...others.map((o, j) => ({ id: "o" + j, from: "", to: "", points: o }))],
          minGap,
        ).filter((p) => p.linkA === "cand" || p.linkB === "cand");
        if (near.length) continue;
      }
      return cand;
    }
  }
  return null;
}

/**
 * Финальная доводка пакета: если после A* или fallback остались коллинеарные
 * наложения, сдвигаем конфликтный сегмент более поздней связи на свободный
 * эшелон. Дешёво (срабатывает редко) и даёт гарантию «0 наложений».
 */
/**
 * Убрать «дрожание» после сдвигов: точки ближе 3 px и развороты на 180°.
 */
function tidy(points: readonly Pt[]): Pt[] {
  let pts = compress(points);
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 1; i < pts.length; i += 1) {
      const a = pts[i - 1];
      const b = pts[i];
      if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 3) {
        pts = [...pts.slice(0, i), ...pts.slice(i + 1)];
        changed = true;
        break;
      }
    }
    if (changed) continue;
    for (let i = 1; i < pts.length - 1; i += 1) {
      const a = pts[i - 1];
      const b = pts[i];
      const c = pts[i + 1];
      const d1x = Math.sign(b.x - a.x);
      const d1y = Math.sign(b.y - a.y);
      const d2x = Math.sign(c.x - b.x);
      const d2y = Math.sign(c.y - b.y);
      if (d1x === -d2x && d1y === -d2y && (d1x !== 0 || d1y !== 0)) {
        pts = [...pts.slice(0, i), ...pts.slice(i + 1)];
        changed = true;
        break;
      }
    }
  }
  return pts;
}

/** Число изгибов (смен направления) в ортогональном пути. */
function bendsOf(points: readonly Pt[]): number {
  let n = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const c = points[i + 1];
    if (Math.sign(b.x - a.x) !== Math.sign(c.x - b.x) || Math.sign(b.y - a.y) !== Math.sign(c.y - b.y)) n += 1;
  }
  return n;
}

/** Есть ли разворот на 180° (линия возвращается по себе). */
function hasUTurn(points: readonly Pt[]): boolean {
  for (let i = 1; i < points.length - 1; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const c = points[i + 1];
    const d1x = Math.sign(b.x - a.x);
    const d1y = Math.sign(b.y - a.y);
    const d2x = Math.sign(c.x - b.x);
    const d2y = Math.sign(c.y - b.y);
    if (d1x === -d2x && d1y === -d2y && (d1x !== 0 || d1y !== 0)) return true;
  }
  return false;
}

/** Пересекается ли кандидат с чужими путями: наложение или параллель ближе `gap`. */
function touchesOthers(
  cand: readonly Pt[],
  others: readonly (readonly Pt[])[],
  gap: number,
): boolean {
  for (const other of others) {
    for (let i = 1; i < cand.length; i += 1) {
      const a = cand[i - 1];
      const b = cand[i];
      const h = Math.abs(a.y - b.y) < EPS;
      if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 4) continue;
      const axis = h ? a.y : a.x;
      const lo = h ? Math.min(a.x, b.x) : Math.min(a.y, b.y);
      const hi = h ? Math.max(a.x, b.x) : Math.max(a.y, b.y);
      for (let j = 1; j < other.length; j += 1) {
        const c = other[j - 1];
        const d = other[j];
        const h2 = Math.abs(c.y - d.y) < EPS;
        if (h !== h2) continue;
        if (Math.abs(c.x - d.x) + Math.abs(c.y - d.y) < 4) continue;
        const axis2 = h2 ? c.y : c.x;
        const dist = Math.abs(axis - axis2);
        if (dist <= 1 || dist >= gap) continue;
        const lo2 = h2 ? Math.min(c.x, d.x) : Math.min(c.y, d.y);
        const hi2 = h2 ? Math.max(c.x, d.x) : Math.max(c.y, d.y);
        if (Math.min(hi, hi2) - Math.max(lo, lo2) >= 16) return true;
      }
    }
  }
  return false;
}

/** Сдвиг сегмента i на заданную величину с сохранением ортогональности. */
function shiftSegmentTo(
  points: readonly Pt[],
  i: number,
  shift: number,
  cards: readonly EchCard[],
  others: readonly (readonly Pt[])[],
): Pt[] | null {
  const a = points[i];
  const b = points[i + 1];
  if (i < 1 || i + 2 >= points.length) return null;
  const horizontal = Math.abs(a.y - b.y) < EPS;
  let cand: Pt[];
  if (horizontal) {
    cand = [
      ...points.slice(0, i),
      { x: a.x, y: a.y + shift },
      { x: b.x, y: b.y + shift },
      ...points.slice(i + 1),
    ];
  } else {
    cand = [
      ...points.slice(0, i),
      { x: a.x + shift, y: a.y },
      { x: b.x + shift, y: b.y },
      ...points.slice(i + 1),
    ];
  }
  cand = tidy(cand);
  if (bendsOf(cand) > bendsOf(points)) return null;
  if (hasUTurn(cand)) return null;
  if (cand.some((p, j) => j > 0 && blocked(cand[j - 1], p, cards))) return null;
  if (touchesOthers(cand, others, MIN_LINK_GAP)) return null;
  return cand;
}

/** Счёт «плохости» набора путей: наложения + самопересечения + близкие параллели. */
function badness(paths: Map<string, Pt[]>, order: readonly string[]): number {
  const links: LinkLike[] = [];
  for (const id of order) {
    const p = paths.get(id);
    if (p) links.push({ id, points: p });
  }
  let score = findStrictOverlaps(links, 12).reduce((s, p) => s + 2 + p.length / 50, 0);
  // Близкие параллели — вторичны: их цена ниже, иначе разнос отказывается
  // от полезных сдвигов, лишь бы не сгустить кашу.
  score += findCloseSegments(
    links.map((l) => ({ id: l.id, from: "", to: "", points: l.points })),
    MIN_LINK_GAP,
  ).length * 0.3;
  return score;
}

/**
 * Канальный разнос: сегменты, лёгшие на одну ось, раскладываются по уровням
 * с шагом MIN_LINK_GAP. Возвращает новые пути или null, если лучше не стало.
 */
function spreadAxisLanes(
  base: Map<string, Pt[]>,
  order: readonly string[],
  cards: readonly EchCard[],
  sources?: Map<string, { fromNode?: string; toNode?: string; pinned?: boolean }>,
): number {
  if (order.length > STRICT_OVERLAP_MAX_LINKS) return 0;
  const before = badness(base, order);
  const paths = new Map<string, Pt[]>(base);
  const step = MIN_LINK_GAP;
  type Seg = { id: string; i: number; h: boolean; axis: number; lo: number; hi: number };
  const groups = new Map<string, Seg[]>();
  for (const id of order) {
    const points = paths.get(id);
    if (!points || points.length < 4) continue;
    if (sources?.get(id)?.pinned) continue;
    for (let i = 1; i < points.length - 1; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      const h = Math.abs(a.y - b.y) < EPS;
      const axis = h ? a.y : a.x;
      const lo = h ? Math.min(a.x, b.x) : Math.min(a.y, b.y);
      const hi = h ? Math.max(a.x, b.x) : Math.max(a.y, b.y);
      // Пятачки у портов не разводим: они обязаны идти от своей грани.
      if (hi - lo < 40) continue;
      const key = (h ? "h" : "v") + Math.round(axis);
      const arr = groups.get(key) ?? [];
      arr.push({ id, i, h, axis, lo, hi });
      groups.set(key, arr);
    }
  }
  let moved = 0;
  for (const arr of groups.values()) {
    if (arr.length < 2) continue;
    arr.sort((a, b) => a.lo - b.lo || b.hi - b.lo - (a.hi - a.lo));
    const levels: { lo: number; hi: number }[][] = [];
    const levelOf = new Map<Seg, number>();
    for (const seg of arr) {
      let lvl = 0;
      while ((levels[lvl] ?? []).some((t) => Math.min(t.hi, seg.hi) - Math.max(t.lo, seg.lo) > 1.5)) lvl += 1;
      if (!levels[lvl]) levels[lvl] = [];
      levels[lvl].push({ lo: seg.lo, hi: seg.hi });
      levelOf.set(seg, lvl);
    }
    if (levels.length < 2) continue;
    for (const seg of arr) {
      const lvl = levelOf.get(seg) ?? 0;
      if (lvl === 0) continue;
      const points = paths.get(seg.id);
      if (!points) continue;
      const k = Math.ceil(lvl / 2);
      const baseShift = (lvl % 2 === 1 ? 1 : -1) * k * step;
      const others = order.filter((id) => id !== seg.id && paths.has(id)).map((id) => paths.get(id)!);
      const variants: number[] = [];
      for (let m = 0; m <= 8; m += 1) {
        for (const sign of m === 0 ? [1] : [1, -1]) {
          const v = baseShift + sign * m * step;
          if (!variants.includes(v)) variants.push(v);
        }
      }
      // Индекс сегмента мог устареть: tidy/сдвиги меняют число точек. Ищем
      // сегмент заново — та же ось и максимальное перекрытие с исходным.
      const live = findSameSegment(points, seg.h, seg.axis, seg.lo, seg.hi);
      if (live < 0) continue;
      for (const shift of variants) {
        const next = shiftSegmentTo(points, live, shift, cards, others);
        if (!next) continue;
        if (hasJitter(next)) continue;
        paths.set(seg.id, next);
        moved += 1;
        break;
      }
    }
  }
  if (!moved) return 0;
  const after = badness(paths, order);
  if (after >= before) return 0;
  for (const [id, points] of paths) base.set(id, points);
  return moved;
}

/** Индекс сегмента с той же осью (±2.5) и максимальным перекрытием интервала. */
function findSameSegment(
  points: readonly Pt[],
  h: boolean,
  axis: number,
  lo: number,
  hi: number,
): number {
  let best = -1;
  let bestOverlap = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if (Math.abs(a.y - b.y) < EPS !== h) continue;
    const ax = h ? (a.y + b.y) / 2 : (a.x + b.x) / 2;
    if (Math.abs(ax - axis) > 2.5) continue;
    const l = h ? Math.min(a.x, b.x) : Math.min(a.y, b.y);
    const r = h ? Math.max(a.x, b.x) : Math.max(a.y, b.y);
    const ov = Math.min(r, hi) - Math.max(l, lo);
    if (ov > bestOverlap) {
      bestOverlap = ov;
      best = i;
    }
  }
  return best;
}

/** Дрожание: соседние точки слишком близко и есть ход «пилой» 1–3 px. */
function hasJitter(points: readonly Pt[]): boolean {
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const d = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    if (d > 0 && d < 3.5) return true;
  }
  return false;
}

function fixResidualOverlaps(
  paths: Map<string, Pt[]>,
  order: readonly string[],
  cards: readonly EchCard[],
  sources?: Map<string, { fromNode?: string; toNode?: string; pinned?: boolean }>,
): number {
  let fixed = 0;
  const index = new Map(order.map((id, i) => [id, i]));
  for (let pass = 0; pass < 3; pass += 1) {
    const links: LinkLike[] = order
      .filter((id) => paths.has(id))
      .map((id) => ({
        id,
        points: paths.get(id)!,
        fromNode: sources?.get(id)?.fromNode,
        toNode: sources?.get(id)?.toNode,
      }));
    // Финальная доводка чистит любые наложения, не только «различимые»:
    // порог шума — для детектора в тестах, а не для исправления.
    // Строгий детектор обязателен: обычный слеп в припортовой зоне и на
    // коротких связях (замер influence-47: 10 наложений он не видел).
    const plain = findPairOverlaps(links);
    // Строгая доводка — для карт, где наложение видно глазом. На больших схемах
    // эшелоны делят полки сотнями связей, строгий детектор даёт тысячи пар
    // (замер 200 карточек: 3382) и выбивает перф-бюджет без пользы.
    const strict =
      links.length <= STRICT_OVERLAP_MAX_LINKS
        ? findStrictOverlaps(links).filter(
            (s) => !plain.some((p) => p.a === s.a && p.b === s.b && p.horizontal === s.horizontal),
          )
        : [];
    const pairs = [...plain, ...strict];
    if (!pairs.length) break;
    // Поздняя связь уступает: она уже видела занятые секции, но не смогла.
    let changed = false;
    for (const pair of pairs) {
      // Сначала уступает более поздняя связь; если у неё нет свободного места —
      // пробуем раннюю (она была первой, но её полку можно подвинуть).
      const late = (index.get(pair.a) ?? 0) >= (index.get(pair.b) ?? 0) ? pair.a : pair.b;
      const early = late === pair.a ? pair.b : pair.a;
      for (const victim of [late, early]) {
        const points = paths.get(victim);
        if (!points) continue;
        // Связь с контрольной точкой (via) не двигаем: уйдёт с обязательной опоры.
        if (sources?.get(victim)?.pinned) continue;
        const others = order
          .filter((id) => id !== victim && paths.has(id))
          .map((id) => paths.get(id)!);
        const segsA: number[] = [];
        for (let i = 1; i < points.length - 1; i += 1) {
          const a = points[i];
          const b = points[i + 1];
          const h = Math.abs(a.y - b.y) < EPS;
          const axis = h ? a.y : a.x;
          if (Math.abs(axis - pair.axis) < 2.5 && h === pair.horizontal) segsA.push(i);
        }
        for (const i of segsA) {
          const next = shiftSegment(points, i, cards, others);
          if (!next) continue;
          paths.set(victim, next);
          fixed += 1;
          changed = true;
          break;
        }
        if (changed) break;
      }
      if (changed) break;
    }
    if (!changed) break;
  }
  // Второй круг: малый зазор (2…MIN_LINK_GAP) между параллельными линиями —
  // визуально та же каша, что и наложение, только детектор её не видел
  // (STUB_SKIP + PORT_ZONE в overlap.ts). Двигаем сегмент более поздней связи.
  for (let pass = 0; pass < 3; pass += 1) {
    const closeLinks = order
      .filter((id) => paths.has(id))
      .map((id) => ({ id, from: "", to: "", points: paths.get(id)! }));
    const close = findCloseSegments(closeLinks, MIN_LINK_GAP);
    if (!close.length) break;
    const orderIndex = new Map(order.map((id, i) => [id, i]));
    let moved = false;
    for (const pair of close) {
      const late =
        (orderIndex.get(pair.linkA) ?? 0) >= (orderIndex.get(pair.linkB) ?? 0) ? pair.linkA : pair.linkB;
      const early = late === pair.linkA ? pair.linkB : pair.linkA;
      for (const victim of [late, early]) {
        const points = paths.get(victim);
        if (!points) continue;
        const others = order
          .filter((id) => id !== victim && paths.has(id))
          .map((id) => paths.get(id)!);
        const candidates: number[] = [];
        for (let i = 1; i < points.length - 1; i += 1) {
          const a = points[i];
          const b = points[i + 1];
          const h = Math.abs(a.y - b.y) < EPS;
          const axis = h ? a.y : a.x;
          if (h === pair.h && Math.abs(axis - pair.axis) <= MIN_LINK_GAP) candidates.push(i);
        }
        for (const i of candidates) {
          const next = shiftSegment(points, i, cards, others, MIN_LINK_GAP, 2);
          if (!next) continue;
          paths.set(victim, next);
          fixed += 1;
          moved = true;
          break;
        }
        if (moved) break;
      }
      if (moved) break;
    }
    if (!moved) break;
  }
  // Канальный разнос: полки, лёгшие на одну ось, раскладываются по уровням.
  // Принимается, только если счёт «плохости» строго улучшился (см. badness).
  {
    for (let pass = 0; pass < 3; pass += 1) {
      const moved = spreadAxisLanes(paths, order, cards, sources);
      if (!moved) break;
      fixed += moved;
    }
  }
  return fixed;
}

/**
 * Публичная доводка для пост-обработки (после разноса полок lanes):
 * сдвигает конфликтные сегменты на свободные эшелоны, пока наложений нет.
 */
export function fixLinkOverlaps(
  links: readonly LinkLike[],
  cards: readonly EchCard[],
): Map<string, Pt[]> {
  const paths = new Map<string, Pt[]>(links.map((l) => [l.id, [...l.points]]));
  const before = new Map(links.map((l) => [l.id, l.points]));
  fixResidualOverlaps(
    paths,
    links.map((l) => l.id),
    cards,
    new Map(links.map((l) => [l.id, { fromNode: l.fromNode, toNode: l.toNode, pinned: Boolean(l.via?.length) }])),
  );
  const changed = new Map<string, Pt[]>();
  for (const [id, next] of paths) {
    if (before.get(id) !== next) changed.set(id, next);
  }
  return changed;
}

export function routeEchelonBatch(
  edges: readonly EchelonBatchEdge[],
  cards: readonly EchCard[],
  gap = 12,
): Map<string, Pt[]> {
  const occupied = new OccupiedSegments();
  const out = new Map<string, Pt[]>();
  for (const edge of edges) {
    const points = routeEchelon({
      from: edge.from,
      to: edge.to,
      cards,
      via: edge.via,
      gap,
      fromId: edge.fromId,
      toId: edge.toId,
      occupied,
    });
    // Не занимаем короткие пятачки у якоря — иначе соседи не смогут выйти с той же грани.
    if (points.length >= 4) {
      occupied.addPath(points.slice(1, -1));
    } else {
      occupied.addPath(points);
    }
    out.set(edge.id, points);
  }
  fixResidualOverlaps(
    out,
    edges.map((e) => e.id),
    cards,
    new Map(edges.map((e) => [e.id, { fromNode: e.fromId, toNode: e.toId, pinned: Boolean(e.via?.length) }])),
  );
  fixCardCrossings(out, edges.map((e) => e.id), cards);
  return out;
}

/**
 * Страховка: сегмент пути не должен проходить сквозь чужую карточку.
 * Пятачки у концов (первые/последние два сегмента) не трогаем — они у своих карточек.
 * Сдвиг — на свободную ось эшелона (`shiftSegment`), до двух проходов.
 */
export function fixCardCrossings(
  paths: Map<string, Pt[]>,
  order: readonly string[],
  cards: readonly EchCard[],
): number {
  let fixed = 0;
  for (let pass = 0; pass < 2; pass += 1) {
    let touched = false;
    for (const id of order) {
      const points = paths.get(id);
      if (!points || points.length < 5) continue;
      let hit = -1;
      for (let i = 1; i < points.length - 2; i += 1) {
        if (blocked(points[i], points[i + 1], cards)) {
          hit = i;
          break;
        }
      }
      if (hit < 0) continue;
      const others: Pt[][] = [];
      for (const other of order) {
        if (other === id) continue;
        const pts = paths.get(other);
        if (pts) others.push(pts);
      }
      const next = shiftSegment(points, hit, cards, others);
      if (!next) continue;
      paths.set(id, next);
      fixed += 1;
      touched = true;
    }
    if (!touched) break;
  }
  return fixed;
}

/** Длина краевой секции (для тестов). */
export function edgeStubLength(points: readonly Pt[], end: "from" | "to"): number {
  if (points.length < 2) return 0;
  if (end === "from") {
    return Math.hypot(points[1].x - points[0].x, points[1].y - points[0].y);
  }
  const a = points[points.length - 2];
  const b = points[points.length - 1];
  return Math.hypot(b.x - a.x, b.y - a.y);
}

/** Секция ортогональна нормали грани (угол 90° к касательной = вдоль нормали). */
export function stubAlongNormal(
  points: readonly Pt[],
  port: EchPort,
  end: "from" | "to",
): boolean {
  if (points.length < 2) return false;
  const a = end === "from" ? points[0] : points[points.length - 1];
  const b = end === "from" ? points[1] : points[points.length - 2];
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  // Должны совпадать с нормалью (или быть нулевыми по касательной).
  const dot = ux * port.normal.x + uy * port.normal.y;
  return dot > 0.95;
}

/** Ближайшая точка на эшелоне к произвольной (для драга). */
export function snapToEchelons(
  p: Pt,
  cards: readonly EchCard[],
  gap = 12,
): Pt {
  const axes = buildEchelonAxes(cards, { gap, xs: [p.x], ys: [p.y] });
  const xi = nearestIndex(axes.xs, p.x);
  const yi = nearestIndex(axes.ys, p.y);
  // Предпочитаем сдвиг на ближайшую ось (не обязательно пересечение).
  const dx = Math.abs(axes.xs[xi] - p.x);
  const dy = Math.abs(axes.ys[yi] - p.y);
  if (dx <= dy) return { x: axes.xs[xi], y: p.y };
  return { x: p.x, y: axes.ys[yi] };
}

export function clampAlong(sideNormal: Pt, value: number, box: EchCard): number {
  if (Math.abs(sideNormal.x) > 0.5) {
    return clamp(value, box.y + 12, box.y + box.height - 12);
  }
  return clamp(value, box.x + 12, box.x + box.width - 12);
}
