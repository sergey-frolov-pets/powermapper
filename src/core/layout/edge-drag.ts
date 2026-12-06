/**
 * Логика перетаскивания связи: сначала якорь/грань, потом узел via.
 * Якорь едет непрерывно по периметру карточки; грань меняется на углу,
 * если сектор видимости (для прямой) это позволяет.
 */

import type { Box } from "./link";
import { edgeUsableRange, portAt, type Side } from "./ports";

export type Pt = { x: number; y: number };

export interface EdgeDragCards {
  from: Box & { id: string };
  to: Box & { id: string };
}

export type EdgeDragPhase = "anchor" | "via";

export interface EdgeDragModel {
  phase: EdgeDragPhase;
  /** Какой конец ближе к хвату — его якорь двигаем в фазе anchor. */
  end: "from" | "to";
  fromSide: Side;
  toSide: Side;
  /** Абсолютная координата вдоль грани (непрерывный драг). */
  fromAlong?: number;
  toAlong?: number;
  via: Pt[];
  viaIndex: number;
  /** Явная прямая: via не добавляем, тип не меняем. */
  straight: boolean;
}

const SIDES: Side[] = ["top", "right", "bottom", "left"];

function centerOf(box: Box): Pt {
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

export { evenEdgeSlots, edgeUsableRange } from "./ports";

function outwardNormal(side: Side): Pt {
  if (side === "top") return { x: 0, y: -1 };
  if (side === "bottom") return { x: 0, y: 1 };
  if (side === "left") return { x: -1, y: 0 };
  return { x: 1, y: 0 };
}

/**
 * Сектор видимости грани: точка «видна», если лежит в полуплоскости
 * наружу от грани (по нормали) с небольшим боковым допуском.
 */
export function inVisibilitySector(box: Box, side: Side, point: Pt): boolean {
  const c = centerOf(box);
  const n = outwardNormal(side);
  const dx = point.x - c.x;
  const dy = point.y - c.y;
  const along = n.x !== 0 ? dx * n.x : dy * n.y;
  if (along < 0) return false;
  const cross = n.x !== 0 ? Math.abs(dy) : Math.abs(dx);
  const half = n.x !== 0 ? box.height * 0.75 + 40 : box.width * 0.75 + 40;
  return cross <= half + along;
}

/**
 * Ближайшая точка на периметре прямоугольника → грань и координата вдоль неё.
 * Обход снаружи даёт непрерывный переход низ→бок→верх без прыжка через карточку.
 */
export function projectToPerimeter(
  box: Box,
  point: Pt,
): { side: Side; along: number; point: Pt } {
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

  // Снаружи: прямые зоны и углы.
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

  // Угловые квадранты: ближе к какой стороне угла.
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
  // point.x > r && point.y > b
  const dRight = Math.hypot(point.x - r, point.y - clamp(point.y, t, b));
  const dBottom = Math.hypot(point.x - clamp(point.x, l, r), point.y - b);
  return dRight <= dBottom
    ? { side: "right", along: b, point: { x: r, y: b } }
    : { side: "bottom", along: r, point: { x: r, y: b } };
}

/** Конус от центра (тесты / совместимость); драг использует projectToPerimeter. */
export function nearestSide(box: Box, point: Pt, current?: Side): Side {
  const c = centerOf(box);
  const dx = point.x - c.x;
  const dy = point.y - c.y;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  const bias = 0.82;
  const bx = current === "left" || current === "right" ? absDx * bias : absDx;
  const by = current === "top" || current === "bottom" ? absDy * bias : absDy;
  if (bx * box.height >= by * box.width) {
    return dx >= 0 ? "right" : "left";
  }
  return dy >= 0 ? "bottom" : "top";
}

/** Проекция на usable-диапазон грани. */
export function alongOnSide(box: Box, side: Side, point: Pt): number {
  const { lo, hi } = edgeUsableRange(box, side);
  const raw = side === "top" || side === "bottom" ? point.x : point.y;
  return clamp(raw, lo, hi);
}

/** Грань, допустимая для прямой: peer должен быть в секторе видимости. */
export function allowedSidesForStraight(box: Box, peer: Box, peerSide: Side): Side[] {
  const range = edgeUsableRange(peer, peerSide);
  const along = (range.lo + range.hi) / 2;
  const peerPort = portAt(peer, peerSide, along);
  return SIDES.filter((side) => inVisibilitySector(box, side, peerPort.point));
}

/**
 * Выбрать грань и along по указателю: периметр + правила видимости для прямой.
 */
export function pickAnchorOnPerimeter(
  box: Box,
  peer: Box,
  peerSide: Side,
  pointer: Pt,
  straight: boolean,
  current: Side,
): { side: Side; along: number } {
  const hit = projectToPerimeter(box, pointer);
  let side = hit.side;
  if (straight) {
    const allowed = allowedSidesForStraight(box, peer, peerSide);
    if (!allowed.includes(side)) {
      side = allowed.includes(current) ? current : (allowed[0] ?? current);
    }
  }
  const { lo, hi } = edgeUsableRange(box, side);
  // Если остались на текущей грани — along из указателя; при смене грани
  // берём проекцию на новую (у угла — у края usable).
  const raw =
    side === hit.side
      ? hit.along
      : side === "top" || side === "bottom"
        ? pointer.x
        : pointer.y;
  return { side, along: clamp(raw, lo, hi) };
}

export function pickSideForDrag(
  box: Box,
  peer: Box,
  peerSide: Side,
  pointer: Pt,
  straight: boolean,
  current: Side,
): Side {
  return pickAnchorOnPerimeter(box, peer, peerSide, pointer, straight, current).side;
}

/**
 * Старт драга: фаза якоря, via ещё не вставляем (кроме уже существующих узлов).
 */
export function startEdgeDrag(input: {
  pointer: Pt;
  from: Pt;
  to: Pt;
  via: readonly Pt[];
  fromSide: Side;
  toSide: Side;
  fromAlong?: number;
  toAlong?: number;
  straight: boolean;
  /** Если задан — тянем существующий via. */
  existingViaIndex?: number;
}): EdgeDragModel {
  if (input.existingViaIndex !== undefined) {
    return {
      phase: "via",
      end: "from",
      fromSide: input.fromSide,
      toSide: input.toSide,
      fromAlong: input.fromAlong,
      toAlong: input.toAlong,
      via: input.via.map((p) => ({ ...p })),
      viaIndex: input.existingViaIndex,
      straight: input.straight,
    };
  }
  const dFrom = Math.hypot(input.pointer.x - input.from.x, input.pointer.y - input.from.y);
  const dTo = Math.hypot(input.pointer.x - input.to.x, input.pointer.y - input.to.y);
  return {
    phase: "anchor",
    end: dFrom <= dTo ? "from" : "to",
    fromSide: input.fromSide,
    toSide: input.toSide,
    fromAlong: input.fromAlong,
    toAlong: input.toAlong,
    via: input.via.map((p) => ({ ...p })),
    viaIndex: 0,
    straight: input.straight,
  };
}

/**
 * Шаг драга: якорь непрерывно по периметру или существующий via.
 * Тянем только схваченный конец. Новые via — только кнопкой.
 */
export function stepEdgeDrag(
  model: EdgeDragModel,
  cards: EdgeDragCards,
  pointer: Pt,
): EdgeDragModel {
  const next: EdgeDragModel = {
    ...model,
    via: model.via.map((p) => ({ ...p })),
  };

  if (next.phase === "via") {
    next.via[next.viaIndex] = { x: Math.round(pointer.x), y: Math.round(pointer.y) };
    return next;
  }

  if (next.end === "from") {
    const hit = pickAnchorOnPerimeter(
      cards.from,
      cards.to,
      next.toSide,
      pointer,
      next.straight,
      next.fromSide,
    );
    next.fromSide = hit.side;
    next.fromAlong = hit.along;
    if (next.straight) {
      const allowed = allowedSidesForStraight(cards.to, cards.from, next.fromSide);
      if (!allowed.includes(next.toSide) && allowed.length) next.toSide = allowed[0];
    }
  } else {
    const hit = pickAnchorOnPerimeter(
      cards.to,
      cards.from,
      next.fromSide,
      pointer,
      next.straight,
      next.toSide,
    );
    next.toSide = hit.side;
    next.toAlong = hit.along;
    if (next.straight) {
      const allowed = allowedSidesForStraight(cards.from, cards.to, next.toSide);
      if (!allowed.includes(next.fromSide) && allowed.length) next.fromSide = allowed[0];
    }
  }

  return next;
}
