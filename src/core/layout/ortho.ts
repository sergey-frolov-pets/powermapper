/**
 * Ортогональная трассировка связи в обход карточек и подписей.
 *
 * Задача: соединить две точки ломаной строго по осям так, чтобы сегменты
 * не заходили внутрь препятствий, а изгибов было как можно меньше.
 *
 * Как устроено:
 * 1. Координатная сетка строится по кромкам препятствий (уже расширенных
 *    зазором) плюс координаты концов. Для прямоугольных препятствий этого
 *    достаточно: кратчайший ортогональный путь всегда ложится на такую сетку.
 * 2. A* идёт по узлам сетки; цена шага — длина, плюс штраф BEND_PENALTY за
 *    смену направления. Штраф на порядки больше любой длины, поэтому первым
 *    делом минимизируется число изгибов (секций), и только потом — длина.
 * 3. Ломаная чистится от повторов и схлопнутых коллинеарных точек.
 */

export interface Pt {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const EPS = 0.5;
/** Штраф за изгиб: любая смена направления дороже, чем «лишние» 1000 px пути. */
const BEND_PENALTY = 1e6;

export function inflate(r: Rect, gap: number): Rect {
  return { x: r.x - gap, y: r.y - gap, width: r.width + gap * 2, height: r.height + gap * 2 };
}

function insideStrict(p: Pt, r: Rect): boolean {
  return (
    p.x > r.x + EPS && p.x < r.x + r.width - EPS && p.y > r.y + EPS && p.y < r.y + r.height - EPS
  );
}

/** Пересекает ли осевой отрезок внутренность препятствия (касание кромки — нет). */
export function blocked(a: Pt, b: Pt, obstacles: readonly Rect[]): boolean {
  const horizontal = Math.abs(a.y - b.y) < EPS;
  const x1 = Math.min(a.x, b.x);
  const x2 = Math.max(a.x, b.x);
  const y1 = Math.min(a.y, b.y);
  const y2 = Math.max(a.y, b.y);
  for (const r of obstacles) {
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

/** Первый индекс, где значение строго больше v. */
function firstIndexGreater(values: number[], v: number): number {
  let lo = 0;
  let hi = values.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (values[mid] <= v) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Последний индекс, где значение строго меньше v. */
function lastIndexLess(values: number[], v: number): number {
  let lo = 0;
  let hi = values.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (values[mid] < v) lo = mid + 1;
    else hi = mid;
  }
  return lo - 1;
}

function uniqueSorted(values: number[]): number[] {
  const sorted = [...values].sort((a, b) => a - b);
  const out: number[] = [];
  for (const v of sorted) {
    if (out.length === 0 || Math.abs(v - out[out.length - 1]) > EPS) out.push(v);
  }
  return out;
}

function indexOf(values: number[], v: number): number {
  let lo = 0;
  let hi = values.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const d = values[mid] - v;
    if (Math.abs(d) <= EPS) return mid;
    if (d < 0) lo = mid + 1;
    else hi = mid - 1;
  }
  throw new Error("координата не попала в сетку");
}

/** Мини-куча по приоритету: без зависимостей, состояние — параллельные массивы. */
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

function compress(points: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (last && Math.abs(last.x - p.x) < EPS && Math.abs(last.y - p.y) < EPS) continue;
    out.push({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
  }
  // Схлопываем коллинеарные, но не точку разворота (via): B лишняя, только если
  // лежит строго между A и C на одной оси.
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

/** Сколько изгибов у ломаной (секции минус один). */
export function bendCount(points: readonly Pt[]): number {
  return Math.max(0, points.length - 2);
}

function fallbackL(start: Pt, end: Pt): Pt[] {
  if (Math.abs(start.x - end.x) < EPS || Math.abs(start.y - end.y) < EPS) {
    return compress([start, end]);
  }
  const horizontalFirst = Math.abs(end.x - start.x) >= Math.abs(end.y - start.y);
  return compress([
    start,
    horizontalFirst ? { x: end.x, y: start.y } : { x: start.x, y: end.y },
    end,
  ]);
}

/**
 * Ортогональная ломаная start → end в обход препятствий.
 * Минимум изгибов, затем минимум длины. Если пути нет — простой «локоть».
 */
export function orthogonalPath(
  start: Pt,
  end: Pt,
  obstacles: readonly Rect[],
): Pt[] {
  if (Math.abs(start.x - end.x) < EPS && Math.abs(start.y - end.y) < EPS) return [start, end];
  if (
    (Math.abs(start.x - end.x) < EPS || Math.abs(start.y - end.y) < EPS) &&
    !blocked(start, end, obstacles)
  ) {
    return compress([start, end]);
  }

  const all = obstacles.filter((r) => !insideStrict(start, r) && !insideStrict(end, r));
  // Сетку строим только по препятствиям рядом с коридором: на карте в 200
  // карточек полный граф — это 400×400 узлов на каждую связь.
  const margin = 220;
  const lo = { x: Math.min(start.x, end.x) - margin, y: Math.min(start.y, end.y) - margin };
  const hi = { x: Math.max(start.x, end.x) + margin, y: Math.max(start.y, end.y) + margin };
  const near = all.filter(
    (r) => r.x < hi.x && r.x + r.width > lo.x && r.y < hi.y && r.y + r.height > lo.y,
  );
  return routed(start, end, near.length ? near : all, () => fallbackL(start, end));
}

function routed(
  start: Pt,
  end: Pt,
  usable: readonly Rect[],
  fallback: () => Pt[],
): Pt[] {
  const xs = uniqueSorted([
    start.x,
    end.x,
    ...usable.flatMap((r) => [r.x, r.x + r.width]),
  ]);
  const ys = uniqueSorted([
    start.y,
    end.y,
    ...usable.flatMap((r) => [r.y, r.y + r.height]),
  ]);
  const sx = indexOf(xs, start.x);
  const sy = indexOf(ys, start.y);
  const ex = indexOf(xs, end.x);
  const ey = indexOf(ys, end.y);
  const W = xs.length;
  const H = ys.length;

  // Маски занятости: проверка «можно ли шагнуть» становится O(1) вместо
  // перебора всех препятствий на каждом ребре сетки. Ребро занято, если его
  // открытый интервал пересекает внутренность препятствия: сегмент «от кромки
  // до кромки» тоже проходит через карточку.
  const hBlock = new Uint8Array(Math.max(0, W - 1) * H);
  const vBlock = new Uint8Array(W * Math.max(0, H - 1));
  for (const r of usable) {
    const left = r.x + EPS;
    const right = r.x + r.width - EPS;
    const top = r.y + EPS;
    const bottom = r.y + r.height - EPS;
    // Горизонтальные рёбра: y внутри, интервал по x перекрывает (left, right).
    for (let yi = firstIndexGreater(ys, top); yi <= lastIndexLess(ys, bottom); yi += 1) {
      for (let xi = 0; xi < W - 1; xi += 1) {
        if (xs[xi] < right && xs[xi + 1] > left) hBlock[yi * (W - 1) + xi] = 1;
      }
    }
    // Вертикальные рёбра: x внутри, интервал по y перекрывает (top, bottom).
    for (let xi = firstIndexGreater(xs, left); xi <= lastIndexLess(xs, right); xi += 1) {
      for (let yi = 0; yi < H - 1; yi += 1) {
        if (ys[yi] < bottom && ys[yi + 1] > top) vBlock[xi * (H - 1) + yi] = 1;
      }
    }
  }

  const node = (xi: number, yi: number, dir: number): number => (yi * W + xi) * 3 + dir;
  const total = W * H * 3;
  const dist = new Float64Array(total).fill(Number.POSITIVE_INFINITY);
  const prev = new Int32Array(total).fill(-1);
  const done = new Uint8Array(total);
  const heap = new Heap();

  const startDir = 0; // 0 — направление ещё не задано, 1 — горизонт, 2 — вертикаль
  dist[node(sx, sy, startDir)] = 0;
  heap.push(0, node(sx, sy, startDir));

  const goalDirs = [0, 1, 2].map((d) => node(ex, ey, d));

  while (heap.size) {
    const top = heap.pop()!;
    const id = top.val;
    if (done[id]) continue;
    done[id] = 1;
    if (goalDirs.includes(id)) break;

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
      const a: Pt = { x: xs[xi], y: ys[yi] };
      const b: Pt = { x: xs[step.xi], y: ys[step.yi] };
      const hit =
        step.dir === 1
          ? hBlock[yi * (W - 1) + Math.min(xi, step.xi)] === 1
          : vBlock[xi * (H - 1) + Math.min(yi, step.yi)] === 1;
      if (hit) continue;
      const len = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
      const bend = dir !== 0 && dir !== step.dir ? BEND_PENALTY : 0;
      const cost = dist[id] + len + bend;
      const nid = node(step.xi, step.yi, step.dir);
      if (cost + EPS < dist[nid]) {
        dist[nid] = cost;
        prev[nid] = id;
        heap.push(cost, nid);
      }
    }
  }

  let best = -1;
  for (const id of goalDirs) {
    if (dist[id] < Number.POSITIVE_INFINITY && (best < 0 || dist[id] < dist[best])) best = id;
  }
  if (best < 0) return fallback();

  const chain: Pt[] = [];
  let cur = best;
  while (cur >= 0) {
    const dir = cur % 3;
    const cell = (cur - dir) / 3;
    const xi = cell % W;
    const yi = (cell - xi) / W;
    chain.push({ x: xs[xi], y: ys[yi] });
    cur = prev[cur];
  }
  chain.reverse();
  return compress(chain);
}

/** Ломаная через обязательные точки: каждый участок трассируется отдельно. */
export function orthogonalThrough(
  points: readonly Pt[],
  obstacles: readonly Rect[],
): Pt[] {
  if (points.length < 2) return points.slice();
  const out: Pt[] = [points[0]];
  for (let i = 0; i < points.length - 1; i += 1) {
    const leg = orthogonalPath(points[i], points[i + 1], obstacles);
    for (const p of leg.slice(1)) out.push(p);
  }
  return compress(out);
}
