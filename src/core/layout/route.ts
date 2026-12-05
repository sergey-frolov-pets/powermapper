/**
 * Геометрия связи с ручными изгибами (waypoints).
 *
 * Приём как в draw.io и React Flow («Editable Edge»): у связи есть массив
 * опорных точек; перетаскивание линии вставляет точку, перетаскивание точки
 * двигает её, двойной клик — убирает. Пока изгибов нет, связь рисуется
 * авто-роутингом (локоть подчинения или кривая влияния).
 */

export interface Pt {
  x: number;
  y: number;
}

const EPS = 0.5;

const round = (n: number): number => Math.round(n * 10) / 10;

/**
 * Ортогональная ломаная через опорные точки: между соседними точками
 * вставляется угол по доминирующей оси. Так изгиб выглядит как в редакторах
 * диаграмм: длинный участок идёт прямо, короткий — поперёк.
 */
export function orthogonalRoute(points: Pt[]): Pt[] {
  const clean: Pt[] = [];
  for (const p of points) {
    const last = clean[clean.length - 1];
    if (last && Math.abs(last.x - p.x) < EPS && Math.abs(last.y - p.y) < EPS) continue;
    clean.push({ x: p.x, y: p.y });
  }
  if (clean.length < 2) return clean;

  const out: Pt[] = [clean[0]];
  for (let i = 1; i < clean.length; i += 1) {
    const a = out[out.length - 1];
    const b = clean[i];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    if (Math.abs(dx) > EPS && Math.abs(dy) > EPS) {
      out.push(Math.abs(dx) >= Math.abs(dy) ? { x: b.x, y: a.y } : { x: a.x, y: b.y });
    }
    const last = out[out.length - 1];
    if (Math.abs(last.x - b.x) > EPS || Math.abs(last.y - b.y) > EPS) out.push(b);
  }
  return out;
}

/** SVG-путь по ломаной. */
export function polylinePath(points: Pt[]): string {
  if (points.length === 0) return "";
  return points
    .map((p, i) => `${i === 0 ? "M" : "L"} ${round(p.x)} ${round(p.y)}`)
    .join(" ");
}

/** Точка посередине ломаной по длине дуги — там же ставим подпись связи. */
export function polylineMidpoint(points: Pt[]): Pt {
  if (points.length === 0) return { x: 0, y: 0 };
  if (points.length === 1) return points[0];
  const segs: number[] = [];
  let total = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    const len = Math.hypot(points[i + 1].x - points[i].x, points[i + 1].y - points[i].y);
    segs.push(len);
    total += len;
  }
  if (total === 0) return points[0];
  let left = total / 2;
  for (let i = 0; i < segs.length; i += 1) {
    if (left <= segs[i]) {
      const t = segs[i] === 0 ? 0 : left / segs[i];
      return {
        x: points[i].x + (points[i + 1].x - points[i].x) * t,
        y: points[i].y + (points[i + 1].y - points[i].y) * t,
      };
    }
    left -= segs[i];
  }
  return points[points.length - 1];
}

/**
 * Проекция точки на ломаную: где на пути схватили линию и между какими
 * сегментами вставлять новый изгиб.
 */
export function projectOnPolyline(points: Pt[], p: Pt): { point: Pt; index: number } {
  if (points.length === 0) return { point: p, index: 0 };
  if (points.length === 1) return { point: points[0], index: 0 };
  let best: { d: number; point: Pt; index: number } = { d: Number.POSITIVE_INFINITY, point: points[0], index: 0 };
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
    const q = { x: a.x + dx * t, y: a.y + dy * t };
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d < best.d) best = { d, point: q, index: i };
  }
  return best;
}

/** Убрать изгиб по индексу, не оставляя пустых массивов. */
export function removeWaypoint(via: Pt[], index: number): Pt[] {
  const next = via.filter((_, i) => i !== index);
  return next.length ? next : [];
}
