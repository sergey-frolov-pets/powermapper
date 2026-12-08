/**
 * Индекс отрезков всех связей для проверки «лежит ли кандидат на чужую линию».
 * Плоский массив вместо двойного обхода routes×points: на 60+ карточках
 * проверка иначе съедает бюджет рендера.
 */

export interface StraightPt2 {
  x: number;
  y: number;
}

export interface SegRef {
  routeId: string;
  horizontal: boolean;
  /** y для горизонтального, x для вертикального. */
  coord: number;
  lo: number;
  hi: number;
}

const EPS = 0.6;

export function routeSegs(routeId: string, points: readonly StraightPt2[]): SegRef[] {
  const out: SegRef[] = [];
  for (let i = 0; i + 1 < points.length; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    if (Math.abs(a.y - b.y) < EPS) {
      out.push({
        routeId,
        horizontal: true,
        coord: a.y,
        lo: Math.min(a.x, b.x),
        hi: Math.max(a.x, b.x),
      });
    } else if (Math.abs(a.x - b.x) < EPS) {
      out.push({
        routeId,
        horizontal: false,
        coord: a.x,
        lo: Math.min(a.y, b.y),
        hi: Math.max(a.y, b.y),
      });
    }
  }
  return out;
}

export class SegmentIndex {
  private segs: SegRef[] = [];

  constructor(private readonly routes: readonly { id: string; points: readonly StraightPt2[] }[]) {
    for (const r of this.routes) this.segs.push(...routeSegs(r.id, r.points));
  }

  /** Заменить отрезки одной связи после её правки. */
  replace(routeId: string, points: readonly StraightPt2[]): void {
    this.segs = this.segs.filter((s) => s.routeId !== routeId);
    this.segs.push(...routeSegs(routeId, points));
  }

  /** Есть ли чужая параллельная линия вплотную к p–q. */
  clash(routeId: string, p: StraightPt2, q: StraightPt2, gap: number, overlap: number): boolean {
    const horizontal = Math.abs(p.y - q.y) < EPS;
    const vertical = Math.abs(p.x - q.x) < EPS;
    if (!horizontal && !vertical) return false;
    const coord = horizontal ? p.y : p.x;
    const lo = horizontal ? Math.min(p.x, q.x) : Math.min(p.y, q.y);
    const hi = horizontal ? Math.max(p.x, q.x) : Math.max(p.y, q.y);
    for (const s of this.segs) {
      if (s.routeId === routeId) continue;
      if (s.horizontal !== horizontal) continue;
      if (Math.abs(s.coord - coord) >= gap) continue;
      if (Math.min(hi, s.hi) - Math.max(lo, s.lo) > overlap) return true;
    }
    return false;
  }
}
