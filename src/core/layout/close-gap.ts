/**
 * Метрика «каши»: параллельные сегменты РАЗНЫХ связей, идущие слишком близко.
 *
 * Дополняет overlap.ts, который ловит только коллинеарные наложения
 * (`COLLINEAR_TOL = 2.5`) и намеренно слеп в припортовой зоне
 * (`STUB_SKIP = 20`, `PORT_ZONE = 28`). Из-за этого две линии с зазором
 * 3–8 px на длине 150 px проходят все проверки, но на экране выглядят кашей.
 *
 * Здесь сегменты берутся БЕЗ отрезания концевых пятачков: именно у карточки
 * близость и возникает. Исключается только то, что близостью не является:
 * общий конец (соединение в узле) и короткие ступеньки.
 */

import type { Pt } from "./overlap";

export interface LinkPoly {
  id: string;
  from: string;
  to: string;
  points: readonly Pt[];
}

export interface RawSeg {
  link: string;
  from: string;
  to: string;
  /** true — горизонталь (ось y), false — вертикаль (ось x). */
  h: boolean;
  /** Координата общей оси. */
  axis: number;
  /** Границы вдоль оси (a < b). */
  a: number;
  b: number;
}

export interface GapPair {
  linkA: string;
  linkB: string;
  /** true — обе горизонтальны, false — обе вертикальны. */
  h: boolean;
  /** Расстояние по нормали между осями, px. */
  gap: number;
  /** Длина общего участка вдоль оси, px. */
  length: number;
  /** Ось пары: y для горизонталей, x для вертикалей. */
  axis: number;
}

/** Допуск «сегмент прямой»: больше — кривая, её близость не считаем. */
const FLAT_TOL = 0.75;
/** Короче — ступенька или огрызок, а не линия. */
const MIN_SEG = 4;
/** Короче — случайный заход, а не «две линии рядом». */
const MIN_OVERLAP = 16;
/** Ближе — это уже соединение в узле, а не параллельная линия. */
const NODE_EPS = 1;

/** Минимальный читаемый зазор между линиями на карте, px. */
export const MIN_LINK_GAP = 12;

export function rawSegments(link: LinkPoly): RawSeg[] {
  const out: RawSeg[] = [];
  const pts = link.points;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (Math.abs(dx) < FLAT_TOL && Math.abs(dy) < FLAT_TOL) continue;
    if (Math.abs(dy) < FLAT_TOL && Math.abs(dx) >= MIN_SEG) {
      out.push({
        link: link.id,
        from: link.from,
        to: link.to,
        h: true,
        axis: (a.y + b.y) / 2,
        a: Math.min(a.x, b.x),
        b: Math.max(a.x, b.x),
      });
    } else if (Math.abs(dx) < FLAT_TOL && Math.abs(dy) >= MIN_SEG) {
      out.push({
        link: link.id,
        from: link.from,
        to: link.to,
        h: false,
        axis: (a.x + b.x) / 2,
        a: Math.min(a.y, b.y),
        b: Math.max(a.y, b.y),
      });
    }
  }
  return out;
}

/**
 * Пары сегментов разных связей, идущих параллельно ближе `minGap`.
 * Сегменты с общим концом (выход из одного узла) не считаются: там близость
 * законна — линии расходятся из одной точки.
 */
export function findCloseSegments(links: readonly LinkPoly[], minGap = 10): GapPair[] {
  const segs = links.flatMap(rawSegments);
  const out: GapPair[] = [];
  for (let i = 0; i < segs.length; i += 1) {
    for (let j = i + 1; j < segs.length; j += 1) {
      const s1 = segs[i];
      const s2 = segs[j];
      if (s1.link === s2.link) continue;
      if (s1.h !== s2.h) continue;
      const gap = Math.abs(s1.axis - s2.axis);
      if (gap <= NODE_EPS || gap > minGap) continue;
      const lo = Math.max(s1.a, s2.a);
      const hi = Math.min(s1.b, s2.b);
      const length = hi - lo;
      if (length < MIN_OVERLAP) continue;
      out.push({ linkA: s1.link, linkB: s2.link, h: s1.h, gap, length, axis: (s1.axis + s2.axis) / 2 });
    }
  }
  return out;
}

/** Худшая пара по длине — «где именно каша». */
export function worstGap(pairs: readonly GapPair[]): GapPair | null {
  let worst: GapPair | null = null;
  for (const p of pairs) if (!worst || p.length > worst.length) worst = p;
  return worst;
}

export function summarizeGaps(pairs: readonly GapPair[]): string {
  if (!pairs.length) return "близких параллелей=0";
  const worst = worstGap(pairs);
  const min = pairs.reduce((m, p) => Math.min(m, p.gap), Infinity);
  return `близких параллелей=${pairs.length} (мин зазор ${min.toFixed(1)} px, худшая ${worst?.length.toFixed(0)} px)`;
}
