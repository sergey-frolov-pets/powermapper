/**
 * Минимальный ортогональный маршрут связи (требование 08.12).
 *
 * Правило: связь рисуется с НАИМЕНЬШИМ числом секций, которого достаточно,
 * чтобы соединить выбранные грани, — 1 (прямая), 2 (L), 3 (Z) или 4 (U).
 * Пятачок у грани сохраняется: линия всегда уходит наружу по нормали грани
 * и входит в цель навстречу её нормали, иначе стрелка смотрит в стену.
 *
 * Маршрут пробуется ПЕРВЫМ; эшелонный A* остаётся только на случаи, когда
 * минимальная трасса упирается в чужую карточку или ложится на чужую линию.
 *
 * Модуль без зависимостей: его импортируют и ports (выбор грани), и echelons
 * (маршрутизация), иначе получился бы цикл модулей.
 */

export interface MiniPt {
  x: number;
  y: number;
}

export interface MiniBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MiniCard extends MiniBox {
  id: string;
}

export interface MiniPort {
  point: MiniPt;
  normal: MiniPt;
}

export type Side = "top" | "bottom" | "left" | "right";

/** Минимальная длина краевой секции (стрелка должна уместиться). */
export const MIN_ROUTE_STUB = 14;
/** Зазор до чужих карточек по умолчанию. */
export const MIN_ROUTE_CLEARANCE = 6;
/** Шаг второй/третьей шины, если первая занята. */
const BUS_STEP = 28;

const EPS = 0.5;
/** Допуск сравнения знаков/длин. */
const EMS = 0.01;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function sideOfNormal(n: MiniPt): Side {
  if (n.y < -0.5) return "top";
  if (n.y > 0.5) return "bottom";
  if (n.x < -0.5) return "left";
  return "right";
}

/**
 * Ближайшая грань к точке и координата вдоль неё.
 * Снаружи — проекция на ближайшую кромку (в том числе угловые квадранты),
 * внутри карточки — ближайшая стена. Это и есть правило «грань под указателем»:
 * куда мышью притащили, та грань и берётся.
 */
export function projectToPerimeter(
  box: MiniBox,
  point: MiniPt,
): { side: Side; along: number; point: MiniPt } {
  const l = box.x;
  const r = box.x + box.width;
  const t = box.y;
  const b = box.y + box.height;
  const cx = clamp(point.x, l, r);
  const cy = clamp(point.y, t, b);
  const inside = point.x >= l && point.x <= r && point.y >= t && point.y <= b;

  if (inside) {
    const dt = cy - t;
    const db = b - cy;
    const dl = cx - l;
    const dr = r - cx;
    const best = Math.min(dt, db, dl, dr);
    if (best === dt) return { side: "top", along: cx, point: { x: cx, y: t } };
    if (best === db) return { side: "bottom", along: cx, point: { x: cx, y: b } };
    if (best === dl) return { side: "left", along: cy, point: { x: l, y: cy } };
    return { side: "right", along: cy, point: { x: r, y: cy } };
  }

  if (point.x < l && point.y >= t && point.y <= b) {
    return { side: "left", along: cy, point: { x: l, y: cy } };
  }
  if (point.x > r && point.y >= t && point.y <= b) {
    return { side: "right", along: cy, point: { x: r, y: cy } };
  }
  if (point.y < t && point.x >= l && point.x <= r) {
    return { side: "top", along: cx, point: { x: cx, y: t } };
  }
  if (point.y > b && point.x >= l && point.x <= r) {
    return { side: "bottom", along: cx, point: { x: cx, y: b } };
  }

  if (point.x < l && point.y < t) {
    const dLeft = Math.hypot(point.x - l, point.y - clamp(point.y, t, b));
    const dTop = Math.hypot(point.x - clamp(point.x, l, r), point.y - t);
    return dLeft <= dTop
      ? { side: "left", along: t, point: { x: l, y: t } }
      : { side: "top", along: l, point: { x: l, y: t } };
  }
  if (point.x > r && point.y < t) {
    const dRight = Math.hypot(point.x - r, point.y - clamp(point.y, t, b));
    const dTop = Math.hypot(point.x - clamp(point.x, l, r), point.y - t);
    return dRight <= dTop
      ? { side: "right", along: t, point: { x: r, y: t } }
      : { side: "top", along: r, point: { x: r, y: t } };
  }
  if (point.x < l && point.y > b) {
    const dLeft = Math.hypot(point.x - l, point.y - clamp(point.y, t, b));
    const dBottom = Math.hypot(point.x - clamp(point.x, l, r), point.y - b);
    return dLeft <= dBottom
      ? { side: "left", along: b, point: { x: l, y: b } }
      : { side: "bottom", along: l, point: { x: l, y: b } };
  }
  const dRight = Math.hypot(point.x - r, point.y - clamp(point.y, t, b));
  const dBottom = Math.hypot(point.x - clamp(point.x, l, r), point.y - b);
  return dRight <= dBottom
    ? { side: "right", along: b, point: { x: r, y: b } }
    : { side: "bottom", along: r, point: { x: r, y: b } };
}

/** Учёт уже занятых секций (совместим с OccupiedSegments из echelons). */
export interface MiniOccupied {
  freeH(y: number, xA: number, xB: number): boolean;
  freeV(x: number, yA: number, yB: number): boolean;
}

export interface MinimalRouteInput {
  from: MiniPort;
  to: MiniPort;
  /** Длина пятачка у грани; короче — не годится (не влезет стрелка). */
  stub?: number;
  cards: readonly MiniCard[];
  fromId?: string;
  toId?: string;
  clearance?: number;
  occupied?: MiniOccupied | null;
}

interface Ctx {
  from: MiniPort;
  to: MiniPort;
  stub: number;
  cards: readonly MiniCard[];
  fromId?: string;
  toId?: string;
  clearance: number;
  occupied?: MiniOccupied | null;
}

function samePt(a: MiniPt, b: MiniPt): boolean {
  return Math.abs(a.x - b.x) < EPS && Math.abs(a.y - b.y) < EPS;
}

/** Убрать повторы и коллинеарные середины. */
function simplify(points: readonly MiniPt[]): MiniPt[] {
  const out: MiniPt[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (last && samePt(last, p)) continue;
    out.push({ x: p.x, y: p.y });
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
      out.splice(i, 1);
      changed = true;
      break;
    }
  }
  return out;
}

function pathLength(points: readonly MiniPt[]): number {
  let sum = 0;
  for (let i = 1; i < points.length; i += 1) {
    sum += Math.abs(points[i].x - points[i - 1].x) + Math.abs(points[i].y - points[i - 1].y);
  }
  return sum;
}

/** Число изгибов ломаной. */
export function bendsOf(points: readonly MiniPt[]): number {
  let n = 0;
  for (let i = 1; i < points.length - 1; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const c = points[i + 1];
    const d1x = Math.sign(b.x - a.x);
    const d1y = Math.sign(b.y - a.y);
    const d2x = Math.sign(c.x - b.x);
    const d2y = Math.sign(c.y - b.y);
    if (d1x !== d2x || d1y !== d2y) n += 1;
  }
  return n;
}

function overlapsCard(a: MiniPt, b: MiniPt, card: MiniBox, pad: number): boolean {
  const x0 = card.x - pad;
  const x1 = card.x + card.width + pad;
  const y0 = card.y - pad;
  const y1 = card.y + card.height + pad;
  if (Math.abs(a.y - b.y) < EPS) {
    if (a.y <= y0 + EPS || a.y >= y1 - EPS) return false;
    const lo = Math.min(a.x, b.x);
    const hi = Math.max(a.x, b.x);
    return hi > x0 + EPS && lo < x1 - EPS;
  }
  if (Math.abs(a.x - b.x) < EPS) {
    if (a.x <= x0 + EPS || a.x >= x1 - EPS) return false;
    const lo = Math.min(a.y, b.y);
    const hi = Math.max(a.y, b.y);
    return hi > y0 + EPS && lo < y1 - EPS;
  }
  return true;
}

/** Пятачок и финальный вход идут ровно по нормалям и не короче stub. */
function endsOk(points: readonly MiniPt[], ctx: Ctx): boolean {
  if (points.length < 2) return false;
  const first = points[0];
  const second = points[1];
  const prev = points[points.length - 2];
  const last = points[points.length - 1];
  const dx0 = second.x - first.x;
  const dy0 = second.y - first.y;
  const len0 = Math.abs(dx0) + Math.abs(dy0);
  if (len0 < ctx.stub - EPS) return false;
  if (Math.abs(dx0) > EPS && Math.abs(dy0) > EPS) return false;
  const dir0 = { x: Math.sign(dx0), y: Math.sign(dy0) };
  if (Math.abs(ctx.from.normal.x) > EPS && dir0.x !== Math.sign(ctx.from.normal.x)) return false;
  if (Math.abs(ctx.from.normal.y) > EPS && dir0.y !== Math.sign(ctx.from.normal.y)) return false;

  const dx1 = last.x - prev.x;
  const dy1 = last.y - prev.y;
  const len1 = Math.abs(dx1) + Math.abs(dy1);
  if (len1 < ctx.stub - EPS) return false;
  if (Math.abs(dx1) > EPS && Math.abs(dy1) > EPS) return false;
  const dir1 = { x: Math.sign(dx1), y: Math.sign(dy1) };
  // Вход навстречу нормали: движемся внутрь грани.
  if (Math.abs(ctx.to.normal.x) > EPS && dir1.x !== -Math.sign(ctx.to.normal.x)) return false;
  if (Math.abs(ctx.to.normal.y) > EPS && dir1.y !== -Math.sign(ctx.to.normal.y)) return false;
  return true;
}

function clear(points: readonly MiniPt[], ctx: Ctx): boolean {
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if (!samePt(a, b) && Math.abs(a.x - b.x) > EPS && Math.abs(a.y - b.y) > EPS) return false;
    const isFirst = i === 0;
    const isLast = i === points.length - 2;
    for (const card of ctx.cards) {
      const own =
        (isFirst && card.id === ctx.fromId) || (isLast && card.id === ctx.toId);
      if (own) continue;
      if (overlapsCard(a, b, card, ctx.clearance)) return false;
    }
    if (ctx.occupied) {
      if (Math.abs(a.y - b.y) < EPS) {
        if (!ctx.occupied.freeH(a.y, a.x, b.x)) return false;
      } else if (!ctx.occupied.freeV(a.x, a.y, b.y)) {
        return false;
      }
    }
  }
  return true;
}

/** Кандидаты путей: от «прямой» к «обходу», все — с пятачками по нормалям. */
function candidates(from: MiniPort, to: MiniPort, stub: number): MiniPt[][] {
  const f = from.point;
  const t = to.point;
  const fs = sideOfNormal(from.normal);
  const ts = sideOfNormal(to.normal);
  const fVertical = fs === "top" || fs === "bottom";
  const tVertical = ts === "top" || ts === "bottom";
  const sy = Math.sign(from.normal.y);
  const sx = Math.sign(from.normal.x);
  const out: MiniPt[][] = [];
  const add = (pts: MiniPt[]): void => {
    out.push(pts);
  };

  if (fVertical && tVertical) {
    const forward = (t.y - f.y) * sy;
    const meet = (t.y - f.y) * -Math.sign(to.normal.y);
    if (Math.abs(f.x - t.x) < EPS && forward > EMS && meet > EMS) {
      add([f, t]); // 0 изгибов
    }
    if (Math.sign(to.normal.y) === -sy && forward > EMS) {
      // встречные грани, смещение по ширине → Z
      const mids = [
        (f.y + t.y) / 2,
        f.y + sy * (stub + BUS_STEP),
        t.y - sy * (stub + BUS_STEP),
      ];
      for (const m of mids) {
        if ((m - f.y) * sy < stub) continue;
        if ((t.y - m) * -Math.sign(to.normal.y) < stub) continue;
        add([f, { x: f.x, y: m }, { x: t.x, y: m }, t]);
      }
    } else if (Math.sign(to.normal.y) === sy) {
      // односторонние грани → U по внешней шине
      const base = sy > 0 ? Math.max(f.y, t.y) : Math.min(f.y, t.y);
      for (let k = 0; k <= 2; k += 1) {
        const bus = base + sy * (stub + k * BUS_STEP);
        add([f, { x: f.x, y: bus }, { x: t.x, y: bus }, t]);
      }
    }
    return out;
  }

  if (!fVertical && !tVertical) {
    const forward = (t.x - f.x) * sx;
    const meet = (t.x - f.x) * -Math.sign(to.normal.x);
    if (Math.abs(f.y - t.y) < EPS && forward > EMS && meet > EMS) {
      add([f, t]);
    }
    if (Math.sign(to.normal.x) === -sx && forward > EMS) {
      const mids = [
        (f.x + t.x) / 2,
        f.x + sx * (stub + BUS_STEP),
        t.x - sx * (stub + BUS_STEP),
      ];
      for (const m of mids) {
        if ((m - f.x) * sx < stub) continue;
        if ((t.x - m) * -Math.sign(to.normal.x) < stub) continue;
        add([f, { x: m, y: f.y }, { x: m, y: t.y }, t]);
      }
    } else if (Math.sign(to.normal.x) === sx) {
      const base = sx > 0 ? Math.max(f.x, t.x) : Math.min(f.x, t.x);
      for (let k = 0; k <= 2; k += 1) {
        const bus = base + sx * (stub + k * BUS_STEP);
        add([f, { x: bus, y: f.y }, { x: bus, y: t.y }, t]);
      }
    }
    return out;
  }

  // Смешанные грани: первая секция вертикальна, последняя горизонтальна (или наоборот).
  if (fVertical) {
    // L: угол (f.x, t.y) — вниз/вверх, затем вбок в цель.
    add([f, { x: f.x, y: t.y }, t]);
    // 3 изгиба, если L не проходит по знаку: через промежуточную шину.
    const y1s = [f.y + sy * stub, (f.y + t.y) / 2];
    for (const y1 of y1s) {
      if (Math.abs(y1 - f.y) < stub - EMS) continue;
      for (const sideK of [0, 1, -1]) {
        const x1 = t.x + Math.sign(to.normal.x) * (stub + sideK * BUS_STEP);
        if (Math.abs(x1 - f.x) < EMS) continue;
        add([f, { x: f.x, y: y1 }, { x: x1, y: y1 }, { x: x1, y: t.y }, t]);
      }
    }
    return out;
  }

  // Первая секция горизонтальна, последняя вертикальна.
  add([f, { x: t.x, y: f.y }, t]);
  const x1s = [f.x + sx * stub, (f.x + t.x) / 2];
  for (const x1 of x1s) {
    if (Math.abs(x1 - f.x) < stub - EMS) continue;
    for (const sideK of [0, 1, -1]) {
      const y1 = t.y + Math.sign(to.normal.y) * (stub + sideK * BUS_STEP);
      if (Math.abs(y1 - f.y) < EMS) continue;
      add([f, { x: x1, y: f.y }, { x: x1, y: y1 }, { x: t.x, y: y1 }, t]);
    }
  }
  return out;
}

/**
 * Минимальная ортогональная трасса между двумя якорями.
 * `null` — когда минимальный путь упирается в карточку или занятую линию:
 * тогда вызывающий использует эшелонный A*.
 */
export function minimalRoute(input: MinimalRouteInput): MiniPt[] | null {
  const ctx: Ctx = {
    from: input.from,
    to: input.to,
    stub: Math.max(input.stub ?? MIN_ROUTE_STUB, MIN_ROUTE_STUB),
    cards: input.cards,
    fromId: input.fromId,
    toId: input.toId,
    clearance: input.clearance ?? MIN_ROUTE_CLEARANCE,
    occupied: input.occupied ?? null,
  };
  let best: MiniPt[] | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  for (const raw of candidates(input.from, input.to, ctx.stub)) {
    const pts = simplify(raw);
    if (pts.length < 2) continue;
    if (!samePt(pts[0], input.from.point) || !samePt(pts[pts.length - 1], input.to.point)) continue;
    if (!endsOk(pts, ctx)) continue;
    if (!clear(pts, ctx)) continue;
    const score = bendsOf(pts) * 100000 + pathLength(pts);
    if (score < bestScore) {
      bestScore = score;
      best = pts;
    }
  }
  return best;
}

/** Прижать координату к диапазону (для выбора along на грани). */
export function clampAlong(value: number, lo: number, hi: number): number {
  return clamp(value, lo, hi);
}
