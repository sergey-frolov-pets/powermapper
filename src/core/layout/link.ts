/**
 * Геометрия одной связи: прямая или ортогональная ломаная (один тип трассы).
 *
 * - `straight` — отрезок от кромки до кромки (без обхода);
 * - `elbow`    — ломаная по эшелонам между карточками (мин. секций, 90° к грани);
 * - `curve`    — устаревший алиас: рисуется как ломаная (совместимость line=curve).
 *
 * Якоря по возможности приходят уже назначенными (`fromPort`/`toPort`) —
 * глобальный разнос по кромкам, жёстко вне углов. Без них — `borderPoint` /
 * перебор сторон, тоже с отступом от угла.
 */

import {
  type Pt,
  type Rect,
} from "./ortho";
import {
  MIN_EDGE_STUB,
  routeEchelon,
  type EchCard,
  type OccupiedSegments,
} from "./echelons";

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
const CORNER_INSET_MIN = 16;
const CORNER_INSET_RATIO = 0.1;

const SIDES = ["top", "right", "bottom", "left"] as const;
type Side = (typeof SIDES)[number];

export function linkShape(relation: { kind: string; line?: LinkShape }): LinkShape {
  if (relation.line === "straight") return "straight";
  // curve в схеме — только совместимость; трасса одна — ломаная.
  if (relation.line === "curve") return "elbow";
  if (relation.line === "elbow") return "elbow";
  return "elbow";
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


/** Цена маршрута: сначала число изгибов, потом длина. */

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
   * не рисуются одной дугой. (legacy; ломаные эшелоны не используют)
   */
  lane?: number;
  /** Заранее назначенные якоря (глобальный разнос по кромкам). */
  fromPort?: Port;
  toPort?: Port;
  /** Карточки для эшелонов (без inflate). */
  cards?: readonly EchCard[];
  fromId?: string;
  toId?: string;
  /** Общие занятые секции при пакетном роутинге. */
  occupied?: OccupiedSegments | null;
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
function sideFromNormal(n: Pt): Side {
  if (n.y < -0.5) return "top";
  if (n.y > 0.5) return "bottom";
  if (n.x < -0.5) return "left";
  return "right";
}

function flipSide(side: Side): Side {
  if (side === "top") return "bottom";
  if (side === "bottom") return "top";
  if (side === "left") return "right";
  return "left";
}

/** Противоположные грани спиной к цели — обход снаружи (через низ к верху). */
function portsFaceAway(from: Box, to: Box, fromSide: Side, toSide: Side): boolean {
  const fc = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  const tc = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
  if (fromSide === "bottom" && toSide === "top") return fc.y >= tc.y - 0.5;
  if (fromSide === "top" && toSide === "bottom") return fc.y <= tc.y + 0.5;
  if (fromSide === "right" && toSide === "left") return fc.x >= tc.x - 0.5;
  if (fromSide === "left" && toSide === "right") return fc.x <= tc.x + 0.5;
  return false;
}

/**
 * Порты «спиной» к цели (низ нижнего → верх верхнего) зеркалим на встречные.
 * Иначе smoothstep/A* рисуют обход вокруг карты.
 */
function facingPorts(
  from: Box,
  to: Box,
  fromPort: Port | undefined,
  toPort: Port | undefined,
): { fromPort?: Port; toPort?: Port } {
  if (!fromPort || !toPort) return { fromPort, toPort };
  const fromSide = sideFromNormal(fromPort.normal);
  const toSide = sideFromNormal(toPort.normal);
  if (!portsFaceAway(from, to, fromSide, toSide)) return { fromPort, toPort };
  const towardTo = { x: to.x + to.width / 2, y: to.y + to.height / 2 };
  const towardFrom = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
  return {
    fromPort: portOn(from, flipSide(fromSide), towardTo),
    toPort: portOn(to, flipSide(toSide), towardFrom),
  };
}


function elbowGeometry(input: GeometryInput): Geometry {
  const via = input.via;
  const ports = facingPorts(input.from, input.to, input.fromPort, input.toPort);
  let fromPort = ports.fromPort;
  let toPort = ports.toPort;

  if (!fromPort || !toPort) {
    const towardFrom = via.length
      ? via[0]
      : { x: input.to.x + input.to.width / 2, y: input.to.y + input.to.height / 2 };
    const towardTo = via.length
      ? via[via.length - 1]
      : { x: input.from.x + input.from.width / 2, y: input.from.y + input.from.height / 2 };
    const sidesA = facingSides(input.from, towardFrom);
    const sidesB = facingSides(input.to, towardTo);
    fromPort = fromPort ?? portOn(input.from, sidesA[0], towardFrom);
    toPort = toPort ?? portOn(input.to, sidesB[0], towardTo);
  }

  const cards: EchCard[] =
    input.cards && input.cards.length
      ? [...input.cards]
      : [
          { id: input.fromId ?? "__from", ...input.from },
          { id: input.toId ?? "__to", ...input.to },
          ...input.obstacles.map((r, i) => ({
            id: `__obs${i}`,
            x: r.x + input.gap,
            y: r.y + input.gap,
            width: Math.max(1, r.width - input.gap * 2),
            height: Math.max(1, r.height - input.gap * 2),
          })),
        ];

  const points = routeEchelon({
    from: fromPort,
    to: toPort,
    cards,
    via,
    gap: input.gap,
    stubLen: Math.max(MIN_EDGE_STUB, input.gap),
    fromId: input.fromId ?? cards[0]?.id,
    toId: input.toId ?? cards[1]?.id,
    occupied: input.occupied ?? null,
  });
  const ensured = via.length ? ensurePoints(points, via) : points;
  return finishElbow(ensured, fromPort.point, toPort.point);
}

/**
 * Дешёвый скелет ломаной без A*: L/Z через пятачки от портов.
 * Нужен, когда связь всё равно уйдёт в пакетный эшелонный проход —
 * он пересчитает точки с учётом занятых секций, а промежуточная геометрия
 * (якоря, подпись, стрелки) уже готова без двойного A*.
 */
export function elbowSkeleton(input: GeometryInput): Geometry {
  const ports = facingPorts(input.from, input.to, input.fromPort, input.toPort);
  const fallbackFrom = () =>
    portOn(input.from, "bottom", { x: input.to.x + input.to.width / 2, y: input.to.y + input.to.height / 2 });
  const fallbackTo = () =>
    portOn(input.to, "top", { x: input.from.x + input.from.width / 2, y: input.from.y + input.from.height / 2 });
  const fromPort = ports.fromPort ?? input.fromPort ?? fallbackFrom();
  const toPort = ports.toPort ?? input.toPort ?? fallbackTo();
  const len = Math.max(MIN_EDGE_STUB, input.gap);
  const stub = (port: Port): Pt => ({
    x: port.point.x + port.normal.x * len,
    y: port.point.y + port.normal.y * len,
  });
  const a = stub(fromPort);
  const b = stub(toPort);
  const via = input.via;
  const mid: Pt[] = via.length
    ? [...via]
    : Math.abs(a.y - b.y) < EPS
      ? []
      : Math.abs(a.x - b.x) < EPS
        ? []
        : [{ x: b.x, y: a.y }];
  const points = join([fromPort.point, a, ...mid, b, toPort.point]);
  return finishElbow(points, fromPort.point, toPort.point);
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

/**
 * Угол между уходом пути от якоря и кромкой карточки (0…180°).
 * 90° — перпендикуляр; допустимо 45…135° (конус ±45° от нормали).
 */
export function approachAngleDeg(leaveDir: Pt, normal: Pt): number {
  const len = Math.hypot(leaveDir.x, leaveDir.y) || 1;
  const cos = (leaveDir.x * normal.x + leaveDir.y * normal.y) / len;
  const clamped = Math.min(1, Math.max(-1, cos));
  // Угол с нормалью → угол с кромкой (нормаль ⊥ кромке).
  return 90 - (Math.acos(clamped) * 180) / Math.PI;
}

/** Касательная у якоря в конусе ±45° от нормали (угол с кромкой 45…135°). */
export function approachWithinCone(leaveDir: Pt, normal: Pt, maxDeg = 45): boolean {
  const len = Math.hypot(leaveDir.x, leaveDir.y) || 1;
  const cos = (leaveDir.x * normal.x + leaveDir.y * normal.y) / len;
  return cos >= Math.cos((maxDeg * Math.PI) / 180) - 1e-6;
}

/** Нормаль наружу по ближайшей кромке (если порт без normal). */
export function normalAtBorder(box: Box, p: Pt): Pt {
  const distTop = Math.abs(p.y - box.y);
  const distBottom = Math.abs(p.y - (box.y + box.height));
  const distLeft = Math.abs(p.x - box.x);
  const distRight = Math.abs(p.x - (box.x + box.width));
  const best = Math.min(distTop, distBottom, distLeft, distRight);
  if (best === distTop) return { x: 0, y: -1 };
  if (best === distBottom) return { x: 0, y: 1 };
  if (best === distLeft) return { x: -1, y: 0 };
  return { x: 1, y: 0 };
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
  // curve → та же ломаная по эшелонам (единый тип трассы).
  return elbowGeometry(input);
}

/** SVG-путь по точкам геометрии: ломаная со скруглением углов. */
export function geometryPath(geometry: Geometry, shape: LinkShape): string {
  const pts = geometry.points;
  if (pts.length === 0) return "";
  if (geometry.path) return geometry.path;
  if ((shape === "elbow" || shape === "curve") && pts.length > 2) {
    return roundedPath(pts, LINK_CORNER);
  }
  return pts
    .map((p, i) => `${i === 0 ? "M" : "L"} ${round(p.x)} ${round(p.y)}`)
    .join(" ");
}
