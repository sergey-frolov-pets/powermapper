/**
 * Геометрия одной связи: три стиля линии и общий вход для холста/экспорта.
 *
 * - `straight` — отрезок от кромки до кромки (кратчайший, без обхода);
 * - `elbow`    — ортогональная ломаная с минимальным числом секций в обход карточек;
 * - `curve`    — плавная кривая (мягкая ортогональ / Безье / сплайн через via).
 *
 * Якоря по возможности приходят уже назначенными (`fromPort`/`toPort`) —
 * глобальный разнос по кромкам, жёстко вне углов. Без них — `borderPoint` /
 * перебор сторон, тоже с отступом от угла.
 */

import {
  bendCount,
  blocked,
  inflate,
  orthogonalPath,
  orthogonalThrough,
  type Pt,
  type Rect,
} from "./ortho";
import { polylineLen, smoothStepPoints } from "./smoothstep";

export type LinkShape = "straight" | "elbow" | "curve";

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Port {
  point: Pt;
  /** Единичная нормаль наружу: на неё выносим «пятачок» маршрута. */
  normal: Pt;
}

const EPS = 0.5;
/**
 * Отступ от угла: небольшой, чтобы n якорей реально занимали грань
 * (even slots i/(n+1) — как в orthogonal pipeline / GD'23), а не
 * скучивались в узкой середине из‑за inset≈⅓ стороны.
 */
const CORNER_INSET_MIN = 12;
const CORNER_INSET_RATIO = 0.1;

const SIDES = ["top", "right", "bottom", "left"] as const;
type Side = (typeof SIDES)[number];

export function linkShape(relation: { kind: string; line?: LinkShape }): LinkShape {
  if (relation.line) return relation.line;
  return relation.kind === "reports" ? "elbow" : "curve";
}

const round = (n: number): number => Math.round(n * 10) / 10;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Отступ от углов: не меньше 12 px, ~10% стороны, не больше ⅙. */
export function cornerInset(size: number): number {
  if (size <= 0) return 0;
  return Math.min(Math.max(CORNER_INSET_MIN, size * CORNER_INSET_RATIO), size / 6);
}

/**
 * Пересечение кромки с лучом из центра к цели.
 * Никогда не садится на угол: при почти диагональном луче выбираем доминирующую
 * сторону и ставим порт с отступом (как `portOn`).
 */
export function borderPoint(box: Box, toward: Pt): Pt {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const dx = toward.x - cx;
  const dy = toward.y - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };

  const hx = Math.abs(dx) < 1e-6 ? Number.POSITIVE_INFINITY : box.width / 2 / Math.abs(dx);
  const hy = Math.abs(dy) < 1e-6 ? Number.POSITIVE_INFINITY : box.height / 2 / Math.abs(dy);
  const near = Math.min(hx, hy) / Math.max(hx, hy);
  let side: Side;
  if (near > 0.85) {
    // Почти угол: берём сторону по доминирующей оси, не точку угла.
    side =
      Math.abs(dx) * box.height >= Math.abs(dy) * box.width
        ? dx >= 0
          ? "right"
          : "left"
        : dy >= 0
          ? "bottom"
          : "top";
  } else if (hx < hy) {
    side = dx >= 0 ? "right" : "left";
  } else {
    side = dy >= 0 ? "bottom" : "top";
  }
  return portOn(box, side, toward).point;
}

function portOn(box: Box, side: Side, toward: Pt): Port {
  const mx = cornerInset(box.width);
  const my = cornerInset(box.height);
  switch (side) {
    case "top":
      return {
        point: { x: clamp(toward.x, box.x + mx, box.x + box.width - mx), y: box.y },
        normal: { x: 0, y: -1 },
      };
    case "bottom":
      return {
        point: {
          x: clamp(toward.x, box.x + mx, box.x + box.width - mx),
          y: box.y + box.height,
        },
        normal: { x: 0, y: 1 },
      };
    case "left":
      return {
        point: { x: box.x, y: clamp(toward.y, box.y + my, box.y + box.height - my) },
        normal: { x: -1, y: 0 },
      };
    default:
      return {
        point: {
          x: box.x + box.width,
          y: clamp(toward.y, box.y + my, box.y + box.height - my),
        },
        normal: { x: 1, y: 0 },
      };
  }
}

function normalOf(side: Side): Pt {
  if (side === "top") return { x: 0, y: -1 };
  if (side === "bottom") return { x: 0, y: 1 };
  if (side === "left") return { x: -1, y: 0 };
  return { x: 1, y: 0 };
}

/** Две стороны, которые «смотрят» на цель: остальные почти всегда дают петлю. */
function facingSides(box: Box, toward: Pt): Side[] {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const dx = toward.x - cx;
  const dy = toward.y - cy;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  return SIDES.map((side) => {
    const n = normalOf(side);
    return { side, score: n.x * ux + n.y * uy };
  })
    .sort((a, b) => b.score - a.score)
    .slice(0, 2)
    .map((s) => s.side);
}

function insideStrict(p: Pt, r: Rect): boolean {
  return (
    p.x > r.x + 0.5 && p.x < r.x + r.width - 0.5 && p.y > r.y + 0.5 && p.y < r.y + r.height - 0.5
  );
}

function sameRect(a: Rect, b: Rect): boolean {
  return (
    Math.abs(a.x - b.x) < 0.6 &&
    Math.abs(a.y - b.y) < 0.6 &&
    Math.abs(a.width - b.width) < 0.6 &&
    Math.abs(a.height - b.height) < 0.6
  );
}

/**
 * «Пятачок» трассы за кромкой карточки. Если соседняя карточка ближе зазора,
 * укорачиваем его до её кромки: иначе старт окажется внутри чужого препятствия
 * и трассировка потеряет саму карточку из виду.
 */
function stubOf(
  port: Port,
  gap: number,
  obstacles: readonly Rect[],
  own: readonly Rect[],
): Pt {
  for (let t = gap; t >= 0; t -= 2) {
    const p = { x: port.point.x + port.normal.x * t, y: port.point.y + port.normal.y * t };
    const busy = obstacles.some(
      (r) => !own.some((o) => sameRect(o, r)) && insideStrict(p, r),
    );
    if (!busy) return p;
  }
  return port.point;
}

function polylineLength(points: readonly Pt[]): number {
  let total = 0;
  for (let i = 0; i < points.length - 1; i += 1) {
    total += Math.abs(points[i + 1].x - points[i].x) + Math.abs(points[i + 1].y - points[i].y);
  }
  return total;
}

/** Цена маршрута: сначала число изгибов, потом длина. */
function routeCost(points: readonly Pt[]): number {
  return bendCount(points) * 1e6 + polylineLength(points);
}

/** Склеивает участок «кромка → пятачок» с основной трассой и чистит дубли. */
function join(...parts: readonly (readonly Pt[])[]): Pt[] {
  const out: Pt[] = [];
  for (const part of parts) {
    for (const p of part) {
      const last = out[out.length - 1];
      if (last && Math.abs(last.x - p.x) < EPS && Math.abs(last.y - p.y) < EPS) continue;
      out.push({ x: p.x, y: p.y });
    }
  }
  // Коллинеарные — только если средняя строго между концами (разворот via не трогаем).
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

/** Опорные точки должны остаться в ломаной даже если легли на прямой участок. */
function ensurePoints(points: Pt[], required: readonly Pt[]): Pt[] {
  let out = points;
  for (const p of required) {
    if (out.some((q) => Math.abs(q.x - p.x) < 0.5 && Math.abs(q.y - p.y) < 0.5)) continue;
    for (let i = 0; i < out.length - 1; i += 1) {
      const a = out[i];
      const b = out[i + 1];
      const onX = Math.abs(a.x - b.x) < 0.5 && Math.abs(p.x - a.x) < 0.5;
      const onY = Math.abs(a.y - b.y) < 0.5 && Math.abs(p.y - a.y) < 0.5;
      const between = onX
        ? p.y > Math.min(a.y, b.y) - 0.5 && p.y < Math.max(a.y, b.y) + 0.5
        : onY
          ? p.x > Math.min(a.x, b.x) - 0.5 && p.x < Math.max(a.x, b.x) + 0.5
          : false;
      if (onX || onY) {
        if (!between) continue;
        out = [...out.slice(0, i + 1), { x: p.x, y: p.y }, ...out.slice(i + 1)];
        break;
      }
    }
  }
  return out;
}

export interface GeometryInput {
  from: Box;
  to: Box;
  shape: LinkShape;
  via: readonly Pt[];
  /** Препятствия с зазором, включая сами карточки концов. */
  obstacles: readonly Rect[];
  /** Те же препятствия с минимальным зазором: ручные изгибы стоят вплотную к карточке. */
  viaObstacles?: readonly Rect[];
  gap: number;
  /**
   * Смещение кривой вбок (±1, ±2…): несколько связей с близким хордом
   * не рисуются одной дугой.
   */
  lane?: number;
  /** Заранее назначенные якоря (глобальный разнос по кромкам). */
  fromPort?: Port;
  toPort?: Port;
}

export interface Geometry {
  points: Pt[];
  from: Pt;
  to: Pt;
  /** Готовый SVG-путь, если он сложнее «соединить точки» (скруглённые углы). */
  path?: string;
}

/** Радиус скругления углов ломаной — единый для холста и экспорта. */
export const LINK_CORNER = 14;

/**
 * Сегмент «ползёт» по кромке своей карточки — визуально якорь в углу.
 * Такие L без пятачка запрещаем.
 */
function runsAlongOwnEdge(a: Pt, b: Pt, box: Box): boolean {
  const onBottom =
    Math.abs(a.y - (box.y + box.height)) < 1.2 && Math.abs(b.y - (box.y + box.height)) < 1.2;
  const onTop = Math.abs(a.y - box.y) < 1.2 && Math.abs(b.y - box.y) < 1.2;
  const onLeft = Math.abs(a.x - box.x) < 1.2 && Math.abs(b.x - box.x) < 1.2;
  const onRight =
    Math.abs(a.x - (box.x + box.width)) < 1.2 && Math.abs(b.x - (box.x + box.width)) < 1.2;
  if (!(onBottom || onTop || onLeft || onRight)) return false;
  const span = onBottom || onTop ? Math.abs(a.x - b.x) : Math.abs(a.y - b.y);
  return span > 2;
}

/**
 * Быстрый путь без A*: прямая, либо ортогональ с пятачками.
 * Сначала выходим по нормали — иначе ломаная ползёт по кромке и «торчит из угла».
 */
function quickElbow(
  from: Box,
  to: Box,
  obstacles: readonly Rect[],
  gap: number,
  fromPort?: Port,
  toPort?: Port,
): { points: Pt[] } | null {
  const fromCenter = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const toCenter = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
  const p1 = fromPort?.point ?? borderPoint(from, toCenter);
  const p2 = toPort?.point ?? borderPoint(to, fromCenter);
  const own: Rect[] = [
    { x: from.x, y: from.y, width: from.width, height: from.height },
    { x: to.x, y: to.y, width: to.width, height: to.height },
  ];
  const ownInflated = [inflate(own[0], gap), inflate(own[1], gap)];
  const others = obstacles.filter(
    (r) =>
      !ownInflated.some(
        (o) =>
          Math.abs(o.x - r.x) < 0.6 &&
          Math.abs(o.y - r.y) < 0.6 &&
          Math.abs(o.width - r.width) < 0.6,
      ),
  );
  const hard = [...others, ...own];
  const clear = (a: Pt, b: Pt): boolean => !blocked(a, b, hard);

  /** Микросдвиг без явных портов схлопываем — иначе Z на 2–4 px. */
  const JOG = 14;
  let a = p1;
  let b = p2;
  const pinnedPorts = Boolean(fromPort && toPort);
  // Явные even-slots не двигаем: иначе якоря сползают в кучу к среднему.
  if (!pinnedPorts) {
    if (Math.abs(a.x - b.x) > 0.5 && Math.abs(a.x - b.x) < JOG && Math.abs(a.y - b.y) >= JOG) {
      const x = (a.x + b.x) / 2;
      a = { x, y: a.y };
      b = { x, y: b.y };
    } else if (Math.abs(a.y - b.y) > 0.5 && Math.abs(a.y - b.y) < JOG && Math.abs(a.x - b.x) >= JOG) {
      const y = (a.y + b.y) / 2;
      a = { x: a.x, y };
      b = { x: b.x, y };
    }
  }

  if ((Math.abs(a.x - b.x) < 0.5 || Math.abs(a.y - b.y) < 0.5) && clear(a, b)) {
    return { points: [a, b] };
  }

  const candidates: { points: Pt[]; cost: number }[] = [];
  const consider = (raw: Pt[]): void => {
    const clean = join(raw);
    if (clean.length < 2) return;
    for (let i = 0; i < clean.length - 1; i += 1) {
      if (!clear(clean[i], clean[i + 1])) return;
      if (runsAlongOwnEdge(clean[i], clean[i + 1], from)) return;
      if (runsAlongOwnEdge(clean[i], clean[i + 1], to)) return;
    }
    candidates.push({ points: clean, cost: routeCost(clean) });
  };

  // С портами — сначала compact smoothstep (мобильный UX), потом пятачки/far-U.
  if (fromPort && toPort) {
    const sideOf = (n: Pt): "top" | "bottom" | "left" | "right" => {
      if (n.y < -0.5) return "top";
      if (n.y > 0.5) return "bottom";
      if (n.x < -0.5) return "left";
      return "right";
    };
    const sameSide =
      Math.abs(fromPort.normal.x) === Math.abs(toPort.normal.x) &&
      Math.abs(fromPort.normal.y) === Math.abs(toPort.normal.y) &&
      Math.sign(fromPort.normal.x || fromPort.normal.y) ===
        Math.sign(toPort.normal.x || toPort.normal.y);

    // Compact U/Z как в React Flow: offset 20…42, без шины за всей картой.
    for (const off of [20, 28, 36, 48]) {
      const smooth = smoothStepPoints({
        source: a,
        target: b,
        sourceSide: sideOf(fromPort.normal),
        targetSide: sideOf(toPort.normal),
        offset: off,
      });
      consider(smooth);
    }

    const stubLens = sameSide
      ? [Math.max(gap, 24), 36, 48, 72]
      : [Math.max(gap, 18), 30, 42, 60, 90];
    const farBus = (na: Pt, nb: Pt, sa: Pt, sb: Pt): Pt | null => {
      if (Math.abs(na.x) > 0.5 && Math.abs(nb.x) > 0.5 && Math.sign(na.x) === Math.sign(nb.x)) {
        const dir = Math.sign(na.x);
        let bus = dir > 0 ? Math.max(sa.x, sb.x) : Math.min(sa.x, sb.x);
        for (const r of others) {
          const yLo = Math.min(sa.y, sb.y) - gap;
          const yHi = Math.max(sa.y, sb.y) + gap;
          if (r.y + r.height < yLo || r.y > yHi) continue;
          if (dir > 0) bus = Math.max(bus, r.x + r.width + gap);
          else bus = Math.min(bus, r.x - gap);
        }
        return { x: bus, y: (sa.y + sb.y) / 2 };
      }
      if (Math.abs(na.y) > 0.5 && Math.abs(nb.y) > 0.5 && Math.sign(na.y) === Math.sign(nb.y)) {
        const dir = Math.sign(na.y);
        let bus = dir > 0 ? Math.max(sa.y, sb.y) : Math.min(sa.y, sb.y);
        for (const r of others) {
          const xLo = Math.min(sa.x, sb.x) - gap;
          const xHi = Math.max(sa.x, sb.x) + gap;
          if (r.x + r.width < xLo || r.x > xHi) continue;
          if (dir > 0) bus = Math.max(bus, r.y + r.height + gap);
          else bus = Math.min(bus, r.y - gap);
        }
        return { x: (sa.x + sb.x) / 2, y: bus };
      }
      return null;
    };
    for (const stubLen of stubLens) {
      const stubA = {
        x: a.x + fromPort.normal.x * stubLen,
        y: a.y + fromPort.normal.y * stubLen,
      };
      const stubB = {
        x: b.x + toPort.normal.x * stubLen,
        y: b.y + toPort.normal.y * stubLen,
      };
      if (insideRect(stubA, ownInflated[0]) || insideRect(stubB, ownInflated[1])) continue;
      if (others.some((r) => insideRect(stubA, r) || insideRect(stubB, r))) continue;
      if (sameSide) {
        // Fallback far-U только если compact не прошёл clear().
        const bus = farBus(fromPort.normal, toPort.normal, stubA, stubB);
        if (bus) {
          if (Math.abs(fromPort.normal.y) > 0) {
            consider([a, stubA, { x: stubA.x, y: bus.y }, { x: stubB.x, y: bus.y }, stubB, b]);
          } else {
            consider([a, stubA, { x: bus.x, y: stubA.y }, { x: bus.x, y: stubB.y }, stubB, b]);
          }
        }
        continue;
      }
      if (Math.abs(a.x - b.x) < 0.5 || Math.abs(a.y - b.y) < 0.5) {
        consider([a, stubA, stubB, b]);
      }
      consider([a, stubA, { x: stubB.x, y: stubA.y }, stubB, b]);
      consider([a, stubA, { x: stubA.x, y: stubB.y }, stubB, b]);
    }
    if (candidates.length) {
      // При равных изгибах — короче (compact U лучше далёкого).
      candidates.sort(
        (c0, c1) =>
          c0.cost - c1.cost || polylineLen(c0.points) - polylineLen(c1.points),
      );
      return { points: candidates[0].points };
    }
  }

  // Без портов: L, но не по кромке своих карточек.
  for (const c of [
    { x: b.x, y: a.y },
    { x: a.x, y: b.y },
  ]) {
    if (insideRect(c, ownInflated[0]) || insideRect(c, ownInflated[1])) continue;
    consider([a, c, b]);
  }
  if (!candidates.length) return null;
  candidates.sort((c0, c1) => c0.cost - c1.cost);
  return { points: candidates[0].points };
}

function insideRect(p: Pt, r: Rect): boolean {
  return p.x > r.x + 0.5 && p.x < r.x + r.width - 0.5 && p.y > r.y + 0.5 && p.y < r.y + r.height - 0.5;
}

function finishElbow(points: Pt[], from: Pt, to: Pt): Geometry {
  const rounded = points.map((p) => ({ x: round(p.x), y: round(p.y) }));
  return {
    points: rounded,
    from: { x: round(from.x), y: round(from.y) },
    to: { x: round(to.x), y: round(to.y) },
    path: roundedPath(rounded, LINK_CORNER),
  };
}

/**
 * Простой L/Z/U через пятачки — когда A* дал змея.
 * Same-side: шина снаружи чужих карточек (far-U), не Z сквозь соседа.
 */
function sideFromNormal(n: Pt): "top" | "bottom" | "left" | "right" {
  if (n.y < -0.5) return "top";
  if (n.y > 0.5) return "bottom";
  if (n.x < -0.5) return "left";
  return "right";
}

function forcedStubElbow(
  fromPort: Port,
  toPort: Port,
  gap: number,
  obstacles: readonly Rect[] = [],
): Pt[] {
  const a = fromPort.point;
  const b = toPort.point;
  // Сначала compact smoothstep — короче far-U на мобильном.
  const compact = smoothStepPoints({
    source: a,
    target: b,
    sourceSide: sideFromNormal(fromPort.normal),
    targetSide: sideFromNormal(toPort.normal),
    offset: Math.max(gap, 24),
  });
  let hits = false;
  for (let i = 0; i < compact.length - 1; i += 1) {
    if (blocked(compact[i], compact[i + 1], obstacles)) {
      hits = true;
      break;
    }
  }
  if (!hits) return compact;

  const stubLen = Math.max(gap, 42);
  const stubA = {
    x: a.x + fromPort.normal.x * stubLen,
    y: a.y + fromPort.normal.y * stubLen,
  };
  const stubB = {
    x: b.x + toPort.normal.x * stubLen,
    y: b.y + toPort.normal.y * stubLen,
  };
  const na = fromPort.normal;
  const nb = toPort.normal;
  // Same-side → far-U за соседями. Если горизонталь на y порта режет карточку
  // (ops→вправо сквозь hr) — сначала уводим на свободный y.
  if (Math.abs(na.x) > 0.5 && Math.abs(nb.x) > 0.5 && Math.sign(na.x) === Math.sign(nb.x)) {
    const dir = Math.sign(na.x);
    let bus = dir > 0 ? Math.max(stubA.x, stubB.x) : Math.min(stubA.x, stubB.x);
    for (const r of obstacles) {
      const yLo = Math.min(a.y, b.y) - gap;
      const yHi = Math.max(a.y, b.y) + gap;
      if (r.y + r.height < yLo || r.y > yHi) continue;
      if (dir > 0) bus = Math.max(bus, r.x + r.width + gap);
      else bus = Math.min(bus, r.x - gap);
    }
    const hClear = (y: number, x0: number, x1: number): boolean =>
      !obstacles.some(
        (r) =>
          y > r.y + 0.5 &&
          y < r.y + r.height - 0.5 &&
          Math.min(x0, x1) < r.x + r.width - 0.5 &&
          Math.max(x0, x1) > r.x + 0.5,
      );
    const escapeY = (y: number, x0: number, x1: number): number => {
      if (hClear(y, x0, x1)) return y;
      let below = y;
      let above = y;
      for (const r of obstacles) {
        if (Math.min(x0, x1) >= r.x + r.width - 0.5 || Math.max(x0, x1) <= r.x + 0.5) continue;
        below = Math.max(below, r.y + r.height + gap);
        above = Math.min(above, r.y - gap);
      }
      // Ближе к середине хорды.
      const mid = (a.y + b.y) / 2;
      return Math.abs(below - mid) <= Math.abs(above - mid) ? below : above;
    };
    const yA = escapeY(a.y, a.x, bus);
    const yB = escapeY(b.y, b.x, bus);
    return join([a, { x: a.x, y: yA }, { x: bus, y: yA }, { x: bus, y: yB }, { x: b.x, y: yB }, b]);
  }
  if (Math.abs(na.y) > 0.5 && Math.abs(nb.y) > 0.5 && Math.sign(na.y) === Math.sign(nb.y)) {
    const dir = Math.sign(na.y);
    let bus = dir > 0 ? Math.max(stubA.y, stubB.y) : Math.min(stubA.y, stubB.y);
    for (const r of obstacles) {
      const xLo = Math.min(a.x, b.x) - gap;
      const xHi = Math.max(a.x, b.x) + gap;
      if (r.x + r.width < xLo || r.x > xHi) continue;
      if (dir > 0) bus = Math.max(bus, r.y + r.height + gap);
      else bus = Math.min(bus, r.y - gap);
    }
    return join([a, { x: a.x, y: bus }, { x: b.x, y: bus }, b]);
  }
  const z1 = join([a, stubA, { x: stubB.x, y: stubA.y }, stubB, b]);
  const z2 = join([a, stubA, { x: stubA.x, y: stubB.y }, stubB, b]);
  return routeCost(z1) <= routeCost(z2) ? z1 : z2;
}

function elbowGeometry(input: GeometryInput): Geometry {
  const via = input.via;
  if (!via.length) {
    const quick = quickElbow(
      input.from,
      input.to,
      input.obstacles,
      input.gap,
      input.fromPort,
      input.toPort,
    );
    // Far-U с пятачками даёт до 4 изгибов — это норма, не A*-змей.
    if (quick && bendCount(quick.points) <= 4) {
      return finishElbow(quick.points, quick.points[0], quick.points[quick.points.length - 1]);
    }
  }

  // Фиксированные якоря: обход препятствий от пятачков (A*), с via — через опоры.
  if (input.fromPort && input.toPort) {
    const portA = input.fromPort;
    const portB = input.toPort;
    const own = [inflate(input.from, input.gap), inflate(input.to, input.gap)];
    const stubA = stubOf(portA, input.gap, input.obstacles, own);
    const stubB = stubOf(portB, input.gap, input.obstacles, own);
    const core = orthogonalThrough(
      [stubA, ...via, stubB],
      via.length ? input.viaObstacles ?? input.obstacles : input.obstacles,
    );
    const joined = join([portA.point], [stubA], core.slice(1, -1), [stubB], [portB.point]);
    const points = via.length ? ensurePoints(joined, via) : joined;
    // Змей без via (≥4 изгиба) — far-U/L, но не прямая сквозь чужие карточки.
    if (!via.length && bendCount(points) >= 4) {
      const simple = forcedStubElbow(portA, portB, input.gap, input.obstacles);
      const ownInf = [inflate(input.from, input.gap), inflate(input.to, input.gap)];
      const foreign = input.obstacles.filter((r) => !ownInf.some((o) => sameRect(o, r)));
      let hitsOther = false;
      for (let i = 0; i < simple.length - 1; i += 1) {
        if (Math.hypot(simple[i + 1].x - simple[i].x, simple[i + 1].y - simple[i].y) < 0.5) {
          continue;
        }
        if (blocked(simple[i], simple[i + 1], foreign)) {
          hitsOther = true;
          break;
        }
      }
      // = изгибов: far-U всё равно лучше A*-шва.
      if (bendCount(simple) <= bendCount(points) && bendCount(simple) >= 1 && !hitsOther) {
        return finishElbow(simple, simple[0], simple[simple.length - 1]);
      }
    }
    return finishElbow(points, portA.point, portB.point);
  }

  const towardFrom = via.length ? via[0] : { x: input.to.x + input.to.width / 2, y: input.to.y + input.to.height / 2 };
  const towardTo = via.length
    ? via[via.length - 1]
    : { x: input.from.x + input.from.width / 2, y: input.from.y + input.from.height / 2 };
  const fromCenter = { x: input.from.x + input.from.width / 2, y: input.from.y + input.from.height / 2 };
  const toCenter = { x: input.to.x + input.to.width / 2, y: input.to.y + input.to.height / 2 };

  let best: { points: Pt[]; cost: number; start: Pt; end: Pt } | null = null;
  const sidesA = facingSides(input.from, via.length ? towardFrom : toCenter);
  const sidesB = facingSides(input.to, via.length ? towardTo : fromCenter);
  const pairs: [Side, Side][] = [
    [sidesA[0], sidesB[0]],
    [sidesA[0], sidesB[1] ?? sidesB[0]],
  ];
  if (sidesA[1] && sidesA[1] !== sidesA[0]) pairs.push([sidesA[1], sidesB[0]]);
  for (const [sideA, sideB] of pairs) {
    const portA = portOn(input.from, sideA, towardFrom);
    const portB = portOn(input.to, sideB, towardTo);
    const own = [inflate(input.from, input.gap), inflate(input.to, input.gap)];
    const stubA = stubOf(portA, input.gap, input.obstacles, own);
    const stubB = stubOf(portB, input.gap, input.obstacles, own);
    const core = orthogonalThrough(
      [stubA, ...via, stubB],
      via.length ? input.viaObstacles ?? input.obstacles : input.obstacles,
    );
    const joined = join([portA.point], [stubA], core.slice(1, -1), [stubB], [portB.point]);
    const points = via.length ? ensurePoints(joined, via) : joined;
    const cost = routeCost(points);
    if (!best || cost < best.cost) best = { points, cost, start: portA.point, end: portB.point };
    if (bendCount(points) <= 2) break;
  }
  const fallbackA = borderPoint(input.from, towardFrom);
  const fallbackB = borderPoint(input.to, towardTo);
  if (!best) {
    const core = orthogonalThrough(
      [fallbackA, ...via, fallbackB],
      via.length ? input.viaObstacles ?? input.obstacles : input.obstacles,
    );
    return finishElbow(core, fallbackA, fallbackB);
  }
  return finishElbow(best.points, best.start, best.end);
}

function straightGeometry(input: GeometryInput): Geometry {
  const via = input.via;
  const toCenter = { x: input.to.x + input.to.width / 2, y: input.to.y + input.to.height / 2 };
  const fromCenter = { x: input.from.x + input.from.width / 2, y: input.from.y + input.from.height / 2 };
  const start =
    input.fromPort?.point ?? borderPoint(input.from, via.length ? via[0] : toCenter);
  const end =
    input.toPort?.point ?? borderPoint(input.to, via.length ? via[via.length - 1] : fromCenter);
  const points = join([start], via, [end]).map((p) => ({ x: round(p.x), y: round(p.y) }));
  return { points, from: points[0], to: points[points.length - 1] };
}

/** Catmull-Rom → кубические Безье: сплайн проходит ровно через опорные точки. */
export function splinePath(points: readonly Pt[]): string {
  if (points.length === 0) return "";
  if (points.length === 1) return `M ${round(points[0].x)} ${round(points[0].y)}`;
  if (points.length === 2) {
    return `M ${round(points[0].x)} ${round(points[0].y)} L ${round(points[1].x)} ${round(points[1].y)}`;
  }
  const parts = [`M ${round(points[0].x)} ${round(points[0].y)}`];
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    parts.push(
      `C ${round(c1.x)} ${round(c1.y)}, ${round(c2.x)} ${round(c2.y)}, ${round(p2.x)} ${round(p2.y)}`,
    );
  }
  return parts.join(" ");
}

/** Сэмплы сплайна для попадания курсором и выделения рамкой. */
function splineSamples(points: readonly Pt[], perSegment = 8): Pt[] {
  if (points.length < 3) return points.map((p) => ({ ...p }));
  const out: Pt[] = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    for (let k = 0; k < perSegment; k += 1) {
      const t = k / perSegment;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const y =
        0.5 *
        (2 * p1.y +
          (-p0.y + p2.y) * t +
          (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
          (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
      out.push({ x, y });
    }
  }
  out.push({ ...points[points.length - 1] });
  return out;
}

/** Пересекает ли сэмплированная кривая внутренность препятствий (кромки не в счёт). */
function curveHits(
  points: readonly Pt[],
  obstacles: readonly Rect[],
): boolean {
  for (let i = 0; i < points.length - 1; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    for (const r of obstacles) {
      const steps = 3;
      for (let k = 0; k <= steps; k += 1) {
        const t = k / steps;
        const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
        if (
          p.x > r.x + 1 &&
          p.x < r.x + r.width - 1 &&
          p.y > r.y + 1 &&
          p.y < r.y + r.height - 1
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

function bezierSamples(start: Pt, c1: Pt, c2: Pt, end: Pt, steps = 24): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const u = 1 - t;
    out.push({
      x: u * u * u * start.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * end.x,
      y: u * u * u * start.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * end.y,
    });
  }
  return out;
}

/**
 * Мягкая ортогональ для кривой — только L/Z (≤2 изгиба).
 * Зигзаги с 3+ изломами для influence запрещены: они лезут в полки
 * подчинения и «скачут» при драге.
 */
function softOrthoCurve(input: GeometryInput, start: Pt, end: Pt): Geometry | null {
  const quick = quickElbow(
    input.from,
    input.to,
    input.obstacles,
    input.gap,
    input.fromPort,
    input.toPort,
  );
  const poly = quick ? quick.points : orthogonalPath(start, end, input.obstacles);
  if (poly.length < 2) return null;
  // L/Z/один обход (≤3) допустим как запас; «змей» с горбом — нет.
  if (bendCount(poly) > 3) return null;
  return {
    points: poly.map((p) => ({ x: round(p.x), y: round(p.y) })),
    from: { x: round(poly[0].x), y: round(poly[0].y) },
    to: { x: round(poly[poly.length - 1].x), y: round(poly[poly.length - 1].y) },
    path: roundedPath(poly, LINK_CORNER),
  };
}

/** Запасной Безье: лучше плавная дуга через карточку, чем ломаный змей. */
function fallbackBezier(start: Pt, end: Pt, lane: number): Geometry {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const amp = (Math.max(28, Math.min(72, len * 0.28)) + Math.abs(lane) * 10) * (lane === 0 ? 1 : Math.sign(lane) || 1);
  const c1 = { x: start.x + dx * 0.25 + nx * amp, y: start.y + dy * 0.25 + ny * amp };
  const c2 = { x: start.x + dx * 0.75 + nx * amp, y: start.y + dy * 0.75 + ny * amp };
  return { points: bezierSamples(start, c1, c2, end), from: start, to: end };
}

function curveGeometry(input: GeometryInput): Geometry {
  const via = input.via;
  const toCenter = { x: input.to.x + input.to.width / 2, y: input.to.y + input.to.height / 2 };
  const fromCenter = { x: input.from.x + input.from.width / 2, y: input.from.y + input.from.height / 2 };
  let start = input.fromPort?.point ?? borderPoint(input.from, via.length ? via[0] : toCenter);
  let end = input.toPort?.point ?? borderPoint(input.to, via.length ? via[via.length - 1] : fromCenter);

  if (via.length) {
    const points = join([start], via, [end]);
    return { points: splineSamples(points), from: points[0], to: points[points.length - 1] };
  }

  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  const lane = input.lane ?? 0;
  const ownObstacles = (list: readonly Rect[]): Rect[] =>
    list.filter((r) => {
      const sameFrom =
        Math.abs(r.x - input.from.x) < 0.6 &&
        Math.abs(r.y - input.from.y) < 0.6 &&
        Math.abs(r.width - input.from.width) < 0.6;
      const sameTo =
        Math.abs(r.x - input.to.x) < 0.6 &&
        Math.abs(r.y - input.to.y) < 0.6 &&
        Math.abs(r.width - input.to.width) < 0.6;
      return !sameFrom && !sameTo;
    });
  // Иерархический зазор (бюджет/релиз): дуга вбок, даже если even-slots развёл x.
  // Obstacles раздуты gap'ом и покрывают порты — curveHits на короткой дуге бесполезен.
  // Раньше softOrtho делал Z-полку — отсюда «ломаные» кривые на скринах.
  const mostlyVertical = Math.abs(dy) >= Math.abs(dx) * 0.75;
  if (mostlyVertical && len >= 24 && len <= 160) {
    const bow = Math.max(22, Math.min(48, len * 0.4)) + Math.abs(lane) * 10;
    const side = lane === 0 ? 1 : Math.sign(lane) || 1;
    const c1 = { x: start.x + side * bow, y: start.y + dy * 0.28 };
    const c2 = { x: end.x + side * bow, y: end.y - dy * 0.28 };
    return { points: bezierSamples(start, c1, c2, end), from: start, to: end };
  }
  // Длинная вертикаль: дуга с проверкой чужих карточек (свои obstacle-клоны отфильтруем).
  if (mostlyVertical && len > 160) {
    const baseBow = Math.max(28, Math.min(64, len * 0.28)) + Math.abs(lane) * 10;
    const prefer = lane === 0 ? 1 : Math.sign(lane) || 1;
    const sides = prefer >= 0 ? [1, -1] : [-1, 1];
    const gapObstacles = ownObstacles(input.obstacles).filter((r) => {
      // Отбрасываем раздутые клоны from/to (gap раздувает x/y).
      const nearFrom =
        r.x <= input.from.x + 2 &&
        r.y <= input.from.y + 2 &&
        r.x + r.width >= input.from.x + input.from.width - 2 &&
        r.y + r.height >= input.from.y + input.from.height - 2;
      const nearTo =
        r.x <= input.to.x + 2 &&
        r.y <= input.to.y + 2 &&
        r.x + r.width >= input.to.x + input.to.width - 2 &&
        r.y + r.height >= input.to.y + input.to.height - 2;
      return !nearFrom && !nearTo;
    });
    let lastBow: Pt[] | null = null;
    for (const side of sides) {
      for (const scale of [1, 1.6, 2.4, 3.4]) {
        const bow = baseBow * scale;
        const c1 = { x: start.x + side * bow, y: start.y + dy * 0.28 };
        const c2 = { x: end.x + side * bow, y: end.y - dy * 0.28 };
        const samples = bezierSamples(start, c1, c2, end);
        lastBow = samples;
        if (!curveHits(samples, gapObstacles)) {
          return { points: samples, from: start, to: end };
        }
      }
    }
    const soft = softOrthoCurve(input, start, end);
    if (soft) return soft;
    if (lastBow) return { points: lastBow, from: start, to: end };
  }

  // Карточки на одной строке: дуга снизу, иначе получилась бы петля.
  const sameRow = Math.abs(dy) < 40;
  if (len < 90 && sameRow) {
    const below =
      Math.max(input.from.y + input.from.height, input.to.y + input.to.height) + 26 + Math.abs(lane) * 12;
    // Даже короткая дуга — не с углов: берём назначенные порты или середину низа.
    start = input.fromPort?.point ?? {
      x: input.from.x + input.from.width / 2,
      y: input.from.y + input.from.height,
    };
    end = input.toPort?.point ?? {
      x: input.to.x + input.to.width / 2,
      y: input.to.y + input.to.height,
    };
    const samples: Pt[] = [];
    for (let i = 0; i <= 16; i += 1) {
      const t = i / 16;
      const u = 1 - t;
      samples.push({
        x: u * u * u * start.x + 3 * u * u * t * start.x + 3 * u * t * t * end.x + t * t * t * end.x,
        y: u * u * u * start.y + 3 * u * u * t * below + 3 * u * t * t * below + t * t * t * end.y,
      });
    }
    return { points: samples, from: start, to: end };
  }

  // Боковые порты влияния — плавная дуга наружу, не ортогональ через чужие полки.
  const sidePorts =
    input.fromPort &&
    input.toPort &&
    Math.abs(input.fromPort.normal.x) + Math.abs(input.toPort.normal.x) > 0.5;
  if (sidePorts && input.fromPort && input.toPort) {
    const bow = Math.max(48, Math.min(140, len * 0.35)) + Math.abs(lane) * 14;
    const outward = Math.sign(input.fromPort.normal.x || input.toPort.normal.x || 1);
    const c1 = {
      x: start.x + input.fromPort.normal.x * bow,
      y: start.y + (end.y - start.y) * 0.25 + outward * Math.min(24, Math.abs(lane) * 8),
    };
    const c2 = {
      x: end.x + input.toPort.normal.x * bow,
      y: end.y - (end.y - start.y) * 0.25 + outward * Math.min(24, Math.abs(lane) * 8),
    };
    const sideObstacles = input.obstacles.filter((r) => {
      const same =
        Math.abs(r.x - input.from.x) < 0.6 &&
        Math.abs(r.y - input.from.y) < 0.6 &&
        Math.abs(r.width - input.from.width) < 0.6;
      const sameTo =
        Math.abs(r.x - input.to.x) < 0.6 &&
        Math.abs(r.y - input.to.y) < 0.6 &&
        Math.abs(r.width - input.to.width) < 0.6;
      return !same && !sameTo;
    });
    let lastSamples: Pt[] | null = null;
    for (const scale of [1, 1.4, 1.9, 2.5, 3.2]) {
      const amp = bow * scale;
      const a1 = {
        x: start.x + input.fromPort.normal.x * amp,
        y: c1.y,
      };
      const a2 = {
        x: end.x + input.toPort.normal.x * amp,
        y: c2.y,
      };
      const samples = bezierSamples(start, a1, a2, end);
      lastSamples = samples;
      if (!curveHits(samples, sideObstacles)) {
        return { points: samples, from: start, to: end };
      }
    }
    // Чистого места нет — всё равно дуга, не softOrtho-змей.
    if (lastSamples) return { points: lastSamples, from: start, to: end };
  }

  // Плавная дуга: пробуем обе стороны и несколько амплитуд, чтобы не лечь на карточку.
  const nx = -dy / len;
  const ny = dx / len;
  const base = Math.max(18, Math.min(64, len * 0.22)) + Math.abs(lane) * 10;
  const prefer = lane === 0 ? 1 : Math.sign(lane) || 1;
  const all = input.viaObstacles ?? input.obstacles;
  const pad = base * 3.6 + 24;
  const lo = { x: Math.min(start.x, end.x) - pad, y: Math.min(start.y, end.y) - pad };
  const hi = { x: Math.max(start.x, end.x) + pad, y: Math.max(start.y, end.y) + pad };
  const sideObstacles = all.filter(
    (r) =>
      !insideRect(start, r) &&
      !insideRect(end, r) &&
      r.x < hi.x &&
      r.x + r.width > lo.x &&
      r.y < hi.y &&
      r.y + r.height > lo.y,
  );
  const sides = prefer >= 0 ? [1, -1] : [-1, 1];
  let lastBezier: Pt[] | null = null;
  for (const side of sides) {
    for (const scale of [1, 1.8, 2.6, 3.4]) {
      const amp = base * scale * side;
      const c1 = { x: start.x + dx * 0.25 + nx * amp, y: start.y + dy * 0.25 + ny * amp };
      const c2 = { x: start.x + dx * 0.75 + nx * amp, y: start.y + dy * 0.75 + ny * amp };
      const samples = bezierSamples(start, c1, c2, end);
      lastBezier = samples;
      if (!curveHits(samples, sideObstacles)) return { points: samples, from: start, to: end };
    }
  }
  // Только простой L/Z; иначе — Безье. Ломаный обход для curve запрещён.
  const soft = softOrthoCurve(input, start, end);
  if (soft) return soft;
  if (lastBezier) return { points: lastBezier, from: start, to: end };
  return fallbackBezier(start, end, lane);
}

/** Скругление углов ломаной: кривая без «сплайновых» выбросов за карточку. */
export function roundedPath(points: readonly Pt[], radius: number): string {
  if (points.length < 3) {
    return points.map((p, i) => `${i === 0 ? "M" : "L"} ${round(p.x)} ${round(p.y)}`).join(" ");
  }
  const parts = [`M ${round(points[0].x)} ${round(points[0].y)}`];
  for (let i = 1; i < points.length - 1; i += 1) {
    const prev = points[i - 1];
    const cur = points[i];
    const next = points[i + 1];
    const inLen = Math.abs(cur.x - prev.x) + Math.abs(cur.y - prev.y);
    const outLen = Math.abs(next.x - cur.x) + Math.abs(next.y - cur.y);
    const r = Math.min(radius, inLen / 2, outLen / 2);
    if (r < 0.5) {
      parts.push(`L ${round(cur.x)} ${round(cur.y)}`);
      continue;
    }
    const dirIn = { x: Math.sign(cur.x - prev.x), y: Math.sign(cur.y - prev.y) };
    const dirOut = { x: Math.sign(next.x - cur.x), y: Math.sign(next.y - cur.y) };
    const a = { x: cur.x - dirIn.x * r, y: cur.y - dirIn.y * r };
    const b = { x: cur.x + dirOut.x * r, y: cur.y + dirOut.y * r };
    parts.push(`L ${round(a.x)} ${round(a.y)}`);
    parts.push(`Q ${round(cur.x)} ${round(cur.y)}, ${round(b.x)} ${round(b.y)}`);
  }
  const last = points[points.length - 1];
  parts.push(`L ${round(last.x)} ${round(last.y)}`);
  return parts.join(" ");
}

export function linkGeometry(input: GeometryInput): Geometry {
  if (input.shape === "straight") return straightGeometry(input);
  if (input.shape === "curve") return curveGeometry(input);
  return elbowGeometry(input);
}

/** SVG-путь по точкам геометрии: ломаная — сегменты, кривая — сглаженные Безье. */
export function geometryPath(geometry: Geometry, shape: LinkShape): string {
  const pts = geometry.points;
  if (pts.length === 0) return "";
  if (geometry.path) return geometry.path;
  if (shape === "elbow" && pts.length > 2) return roundedPath(pts, LINK_CORNER);
  if (shape === "curve" && pts.length > 2) return splinePath(pts);
  return pts
    .map((p, i) => `${i === 0 ? "M" : "L"} ${round(p.x)} ${round(p.y)}`)
    .join(" ");
}
