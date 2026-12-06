/**
 * Логика перетаскивания связи: сначала якорь/грань, потом узел via.
 * Прямая не меняет тип; грань — только в секторе видимости второй стороны.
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
  /** Предпочтительная координата вдоль грани (для порядка even-slots). */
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
  // Доминирующая ось нормали + допуск ±45° по другой оси относительно размера.
  const along = n.x !== 0 ? dx * n.x : dy * n.y;
  if (along < 0) return false;
  const cross = n.x !== 0 ? Math.abs(dy) : Math.abs(dx);
  const half = n.x !== 0 ? box.height * 0.75 + 40 : box.width * 0.75 + 40;
  return cross <= half + along;
}

/**
 * Грань по направлению от центра карточки к указателю (4 конуса).
 * Иначе «ближайшая кромка» прыгает низ→верх через середину, минуя бок.
 */
export function nearestSide(box: Box, point: Pt, current?: Side): Side {
  const c = centerOf(box);
  const dx = point.x - c.x;
  const dy = point.y - c.y;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  // Гистерезис: чуть расширяем текущий конус, чтобы не дрожало на границе.
  const bias = 0.82;
  const bx = current === "left" || current === "right" ? absDx * bias : absDx;
  const by = current === "top" || current === "bottom" ? absDy * bias : absDy;
  if (bx * box.height >= by * box.width) {
    return dx >= 0 ? "right" : "left";
  }
  return dy >= 0 ? "bottom" : "top";
}

/** Проекция точки на usable-диапазон грани (для порядка якорей). */
export function alongOnSide(box: Box, side: Side, point: Pt): number {
  const { lo, hi } = edgeUsableRange(box, side);
  const raw = side === "top" || side === "bottom" ? point.x : point.y;
  return Math.min(hi, Math.max(lo, raw));
}

/** Грань, допустимая для прямой: peer должен быть в секторе видимости. */
export function allowedSidesForStraight(box: Box, peer: Box, peerSide: Side): Side[] {
  const range = edgeUsableRange(peer, peerSide);
  const along = (range.lo + range.hi) / 2;
  const peerPort = portAt(peer, peerSide, along);
  return SIDES.filter((side) => inVisibilitySector(box, side, peerPort.point));
}

export function pickSideForDrag(
  box: Box,
  peer: Box,
  peerSide: Side,
  pointer: Pt,
  straight: boolean,
  current: Side,
): Side {
  const nearest = nearestSide(box, pointer, current);
  if (!straight) return nearest;
  const allowed = allowedSidesForStraight(box, peer, peerSide);
  if (allowed.includes(nearest)) return nearest;
  // Оставляем текущую, если ближайшая вне сектора.
  if (allowed.includes(current)) return current;
  return allowed[0] ?? current;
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
 * Шаг драга: якорь/грани или существующий via.
 * Тянем только схваченный конец — второй не перескакивает сам.
 * Новые узлы автоматически не вставляем — только кнопкой «добавить узел».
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
    next.fromSide = pickSideForDrag(
      cards.from,
      cards.to,
      next.toSide,
      pointer,
      next.straight,
      next.fromSide,
    );
    next.fromAlong = alongOnSide(cards.from, next.fromSide, pointer);
    if (next.straight) {
      const allowed = allowedSidesForStraight(cards.to, cards.from, next.fromSide);
      if (!allowed.includes(next.toSide) && allowed.length) next.toSide = allowed[0];
    }
  } else {
    next.toSide = pickSideForDrag(
      cards.to,
      cards.from,
      next.fromSide,
      pointer,
      next.straight,
      next.toSide,
    );
    next.toAlong = alongOnSide(cards.to, next.toSide, pointer);
    if (next.straight) {
      const allowed = allowedSidesForStraight(cards.from, cards.to, next.toSide);
      if (!allowed.includes(next.fromSide) && allowed.length) next.fromSide = allowed[0];
    }
  }

  return next;
}
