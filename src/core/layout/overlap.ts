/**
 * Детектор наложений связей: коллинеарные отрезки разных связей и самопересечения
 * одной связи. Используется регрессионными тестами и dev-проверками.
 *
 * Допущения:
 * - связи ортогональны (H/V), кривые Безье сэмплируются в ломаную до вызова;
 * - концевые пятачки у якорей не проверяются (общий порт у карточки — норма);
 * - пересечение под 90° — не наложение, а нормальная развязка.
 */

export interface Pt {
  x: number;
  y: number;
}

export interface LinkLike {
  id: string;
  points: readonly Pt[];
  /** Карточки-концы: нужны, чтобы отличить орг-шину от наложения. */
  fromNode?: string;
  toNode?: string;
  /** Обязательные точки: такой путь нельзя двигать пост-фиксами. */
  via?: readonly Pt[];
}

/** Допуск по нормали: связи ближе этого — «лежат друг на друге». */
export const COLLINEAR_TOL = 2.5;
/** Минимальное коллинеарное перекрытие, которое считаем ошибкой. */
export const OVERLAP_MIN = 2;
/** Концевые пятачки (px от якоря) в проверке не участвуют. */
export const STUB_SKIP = 20;
/**
 * Наложение у самого якоря не считаем ошибкой: несколько связей выходят из
 * одной грани и физически не могут разойтись в первые пиксели пятачка.
 * Ошибка — когда общий участок уходит дальше этой зоны.
 */
export const PORT_ZONE = 28;
/**
 * Наложение короче этого — визуальный шум: в плотной сетке у двух связей
 * может не быть свободного коридора, и они слипаются на пару десятков пикселей.
 * Ошибкой считаем только различимое наложение (≈3 толщины линии); короткая ступенька обхода в плотной сетке — шум.
 */
export const NOISE_MIN = 24;

const EPS = 0.6;

export interface Seg {
  a: Pt;
  b: Pt;
  id: string;
  idx: number;
  h: boolean;
  /** Расстояние вдоль пути от якоря до начала сегмента. */
  startDist: number;
  /** Расстояние вдоль пути от конца сегмента до якоря. */
  endDist: number;
}

export interface PairOverlap {
  a: string;
  b: string;
  /** Длина общего коллинеарного участка. */
  length: number;
  horizontal: boolean;
  /** Координата общей оси: y для горизонталей, x для вертикалей. */
  axis: number;
  /** Начало перекрытия вдоль оси. */
  from: number;
}

export interface SelfLoop {
  link: string;
  i: number;
  j: number;
  kind: "overlap" | "cross";
  length: number;
}

/** Отрезки «тела» связи без концевых пятачков. */
export function bodySegments(points: readonly Pt[], id = ""): Seg[] {
  const segs: Seg[] = [];
  if (!points || points.length < 2) return segs;
  const lens: number[] = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const len = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
    lens.push(len);
    total += len;
  }
  let walked = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const len = lens[i];
    const start = walked;
    walked += len;
    if (len < 1) continue;
    if (start < STUB_SKIP) continue;
    if (walked > total - STUB_SKIP) continue;
    segs.push({
      a,
      b,
      id,
      idx: i,
      h: Math.abs(a.y - b.y) < EPS,
      startDist: start,
      endDist: total - walked,
    });
  }
  return segs;
}

/** Длина коллинеарного перекрытия двух отрезков (0 — не наложение). */
export function collinearOverlap(s1: Seg, s2: Seg): number {
  if (s1.h !== s2.h) return 0;
  if (s1.h) {
    if (Math.abs(s1.a.y - s2.a.y) > COLLINEAR_TOL) return 0;
    const lo = Math.max(Math.min(s1.a.x, s1.b.x), Math.min(s2.a.x, s2.b.x));
    const hi = Math.min(Math.max(s1.a.x, s1.b.x), Math.max(s2.a.x, s2.b.x));
    return Math.max(0, hi - lo);
  }
  if (Math.abs(s1.a.x - s2.a.x) > COLLINEAR_TOL) return 0;
  const lo = Math.max(Math.min(s1.a.y, s1.b.y), Math.min(s2.a.y, s2.b.y));
  const hi = Math.min(Math.max(s1.a.y, s1.b.y), Math.max(s2.a.y, s2.b.y));
  return Math.max(0, hi - lo);
}

/** Пересекаются ли H и V отрезки во внутренних точках (не в общем конце). */
export function perpendicularCross(s1: Seg, s2: Seg): boolean {
  if (s1.h === s2.h) return false;
  const h = s1.h ? s1 : s2;
  const v = s1.h ? s2 : s1;
  const y = h.a.y;
  const x = v.a.x;
  return (
    x > Math.min(h.a.x, h.b.x) + 2 &&
    x < Math.max(h.a.x, h.b.x) - 2 &&
    y > Math.min(v.a.y, v.b.y) + 2 &&
    y < Math.max(v.a.y, v.b.y) - 2
  );
}

/** Наложения между разными связями. */
export function findPairOverlaps(links: readonly LinkLike[]): PairOverlap[] {
  const all: Seg[] = [];
  for (const link of links) all.push(...bodySegments(link.points, link.id));
  const out: PairOverlap[] = [];
  for (let i = 0; i < all.length; i += 1) {
    for (let j = i + 1; j < all.length; j += 1) {
      const s1 = all[i];
      const s2 = all[j];
      if (s1.id === s2.id) continue;
      const length = collinearOverlap(s1, s2);
      if (length <= OVERLAP_MIN) continue;
      const axis = s1.h ? s1.a.y : s1.a.x;
      const from = s1.h
        ? Math.max(Math.min(s1.a.x, s1.b.x), Math.min(s2.a.x, s2.b.x))
        : Math.max(Math.min(s1.a.y, s1.b.y), Math.min(s2.a.y, s2.b.y));
      const fromPortA = Math.min(s1.startDist, s1.endDist) < PORT_ZONE;
      const fromPortB = Math.min(s2.startDist, s2.endDist) < PORT_ZONE;
      if (fromPortA && fromPortB) continue;
      out.push({ a: s1.id, b: s2.id, length, horizontal: s1.h, axis, from });
    }
  }
  return out;
}

/**
 * Строгий детектор: любые коллинеарные H/V перекрытия двух разных связей,
 * включая припортовые и короткие сегменты. Обычный findPairOverlaps их
 * намеренно пропускает (STUB_SKIP/PORT_ZONE), из-за чего наложения у портов
 * не чинились финальной доводкой (замер influence-47: 10 таких наложений).
 * minLen по умолчанию 6 px: перекрытия короче на экране не различимы.
 */
export function findStrictOverlaps(links: readonly LinkLike[], minLen = 6): PairOverlap[] {
  const all: Seg[] = [];
  const ends = new Map<string, { start: Pt; end: Pt }>();
  const src = new Map<string, { from?: string; to?: string }>();
  for (const link of links) {
    const pts = link.points;
    if (!pts.length) continue;
    ends.set(link.id, { start: pts[0], end: pts[pts.length - 1] });
    src.set(link.id, { from: link.fromNode, to: link.toNode });
    for (let i = 1; i < pts.length; i += 1) {
      const a = pts[i - 1];
      const b = pts[i];
      const h = Math.abs(a.y - b.y) < 0.01;
      const v = Math.abs(a.x - b.x) < 0.01;
      if (!h && !v) continue;
      all.push({ a, b, id: link.id, idx: i - 1, h, startDist: 0, endDist: 0 });
    }
  }
  const same = (p: Pt, q: Pt) => Math.abs(p.x - q.x) < 0.5 && Math.abs(p.y - q.y) < 0.5;
  // Общая концевая точка — это орг-шина из одного порта (ствол дерева), а не
  // наложение: две связи обязаны делить начало. Такие пары не считаем.
  const sharedEnd = (a: string, b: string): boolean => {
    const ea = ends.get(a);
    const eb = ends.get(b);
    if (!ea || !eb) return false;
    return same(ea.start, eb.start) || same(ea.end, eb.end) || same(ea.start, eb.end) || same(ea.end, eb.start);
  };
  const out: PairOverlap[] = [];
  const seen = new Set<string>();
  // Шина из общего порта: перекрытие начинается (или заканчивается) в пределах
  // PORT_BUS от концов обеих связей — так орг-дерево делит ствол от одной
  // карточки. Это не наложение: линии обязаны совпасть у выхода из порта.
  // Шина — только при известных карточках-концах и общем источнике/цели.
  const PORT_BUS = 20;
  const nearEdge = (along: number, lo: number, hi: number): boolean =>
    (along >= lo - PORT_BUS && along <= lo + PORT_BUS) ||
    (along >= hi - PORT_BUS && along <= hi + PORT_BUS);
  const check = (s1: Seg, s2: Seg): void => {
    if (s1.id === s2.id || s1.h !== s2.h) return;
    const length = collinearOverlap(s1, s2);
    if (length <= minLen) return;
    if (sharedEnd(s1.id, s2.id)) return;
    const axis = s1.h ? s1.a.y : s1.a.x;
    const lo = Math.max(
      s1.h ? Math.min(s1.a.x, s1.b.x) : Math.min(s1.a.y, s1.b.y),
      s2.h ? Math.min(s2.a.x, s2.b.x) : Math.min(s2.a.y, s2.b.y),
    );
    const hi = lo + length;
    const e1 = ends.get(s1.id);
    const e2 = ends.get(s2.id);
    const sa = src.get(s1.id);
    const sb = src.get(s2.id);
    const sameNode =
      !!sa && !!sb && ((!!sa.from && sa.from === sb.from) || (!!sa.to && sa.to === sb.to));
    const busSide = (e: { start: Pt; end: Pt } | undefined, fromStart: boolean): boolean => {
      if (!e) return false;
      const p = fromStart ? e.start : e.end;
      // Точка должна лежать на самой линии (по перпендикуляру), иначе любая
      // связь, кончающаяся рядом по другой оси, глушила бы наложение.
      const perpendicular = s1.h ? Math.abs(p.y - axis) : Math.abs(p.x - axis);
      if (perpendicular > COLLINEAR_TOL) return false;
      return nearEdge(s1.h ? p.x : p.y, lo, hi);
    };
    if (sameNode) {
      if ((busSide(e1, true) && busSide(e2, true)) || (busSide(e1, false) && busSide(e2, false))) {
        return;
      }
      if ((busSide(e1, true) && busSide(e2, false)) || (busSide(e1, false) && busSide(e2, true))) {
        return;
      }
    }
    const key = `${s1.id}|${s2.id}|${s1.h ? "h" : "v"}|${Math.round(axis)}`;
    if (seen.has(key)) return;
    seen.add(key);
    const from = s1.h
      ? Math.max(Math.min(s1.a.x, s1.b.x), Math.min(s2.a.x, s2.b.x))
      : Math.max(Math.min(s1.a.y, s1.b.y), Math.min(s2.a.y, s2.b.y));
    out.push({ a: s1.id, b: s2.id, length, horizontal: s1.h, axis, from });
  };
  // Бакеты по оси (шаг 2.5 = COLLINEAR_TOL): без полного O(n^2) на 400 связях.
  const buckets = new Map<number, Seg[]>();
  for (const s of all) {
    const k = (s.h ? 1 : 0) * 1e9 + Math.round((s.h ? s.a.y : s.a.x) / COLLINEAR_TOL);
    const arr = buckets.get(k);
    if (arr) arr.push(s);
    else buckets.set(k, [s]);
  }
  for (const [k, group] of buckets) {
    const near = [...group, ...(buckets.get(k + 1) ?? [])];
    for (let i = 0; i < group.length; i += 1) {
      for (let j = i + 1; j < near.length; j += 1) check(group[i], near[j]);
    }
  }
  return out;
}

/** Самопересечения одной связи: коллинеарный повтор или петля H×V. */
export function findSelfLoops(link: LinkLike): SelfLoop[] {
  const segs = bodySegments(link.points, link.id);
  const out: SelfLoop[] = [];
  for (let i = 0; i < segs.length; i += 1) {
    for (let j = i + 1; j < segs.length; j += 1) {
      if (Math.abs(segs[i].idx - segs[j].idx) <= 1) continue;
      const length = collinearOverlap(segs[i], segs[j]);
      const portZone =
        Math.min(segs[i].startDist, segs[i].endDist) < PORT_ZONE ||
        Math.min(segs[j].startDist, segs[j].endDist) < PORT_ZONE;
      if (length > OVERLAP_MIN && !portZone) {
        out.push({ link: link.id, i: segs[i].idx, j: segs[j].idx, kind: "overlap", length });
      } else if (perpendicularCross(segs[i], segs[j])) {
        out.push({ link: link.id, i: segs[i].idx, j: segs[j].idx, kind: "cross", length: 0 });
      }
    }
  }
  return out;
}

export interface CardLike {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CardCrossing {
  link: string;
  card: string;
}

/**
 * Связь × карточка: внутренний сегмент связи проходит сквозь карточку.
 * Концевые пятачки (первые/последние два сегмента) не проверяются — они у своих
 * карточек по построению. Порог 2 px гасит касание по грани.
 */
export function findCardCrossings(
  links: readonly LinkLike[],
  cards: readonly CardLike[],
): CardCrossing[] {
  const out: CardCrossing[] = [];
  for (const link of links) {
    if (!link.points || link.points.length < 4) continue;
    for (const c of cards) {
      let hit = false;
      for (let i = 1; i < link.points.length - 2 && !hit; i += 1) {
        const a = link.points[i];
        const b = link.points[i + 1];
        const x1 = Math.min(a.x, b.x);
        const x2 = Math.max(a.x, b.x);
        const y1 = Math.min(a.y, b.y);
        const y2 = Math.max(a.y, b.y);
        if (x2 > c.x + 2 && x1 < c.x + c.width - 2 && y2 > c.y + 2 && y1 < c.y + c.height - 2) {
          hit = true;
        }
      }
      if (hit) out.push({ link: link.id, card: c.id });
    }
  }
  return out;
}

export interface OverlapReport {
  pairs: PairOverlap[];
  self: SelfLoop[];
}

export function checkLinks(links: readonly LinkLike[]): OverlapReport {
  const self: SelfLoop[] = [];
  for (const link of links) self.push(...findSelfLoops(link));
  return { pairs: findPairOverlaps(links), self };
}

/** Значимые нарушения: наложения длиннее шумового порога + все самопересечения. */
export function significant(report: OverlapReport): { pairs: PairOverlap[]; self: SelfLoop[] } {
  return { pairs: report.pairs.filter((p) => p.length > NOISE_MIN), self: report.self };
}

export function summarize(report: OverlapReport): string {
  const worst = report.pairs.reduce((m, p) => Math.max(m, p.length), 0);
  return `наложения=${report.pairs.length} (макс ${worst.toFixed(1)} px), самопересечения=${report.self.length}`;
}
